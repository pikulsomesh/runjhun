// Everything that decides something, with no browser in it, so that it can be tested by itself.
export const STEPS = [
  ['Watch', 'Watch the lesson with the book open.'],
  ['Hands alone', 'Play each hand by itself, slowly.'],
  ['Together', 'Put the hands together, slower than feels needed.'],
  ['Straight through', 'Play it at a steady beat without stopping.'],
]
const WAITS = [1, 3, 7, 14, 30]

/** The day as a number, by the clock on the wall. */
export const today = (now = new Date()) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000)

export const empty = () => ({ v: 1, lessons: {}, tunes: {} })

const put = (state, kind, id, value, at) => ({ ...state, [kind]: { ...state[kind], [id]: { ...value, at } } })
/** Later than whatever was there, also when two devices' clocks disagree. */
const stamp = (old, now) => Math.max(now, (old?.at ?? 0) + 1)

export const isLearned = (state, id) => (state.lessons[id]?.step ?? 0) >= STEPS.length

/** Only where a lesson stands is kept: not when it was practised, nor how often. */
export function setStep(state, id, step, day = today(), now = Date.now()) {
  const value = step >= STEPS.length ? { step: STEPS.length, box: 0, due: day + WAITS[0] } : { step }
  return put(state, 'lessons', id, value, stamp(state.lessons[id], now))
}

export function review(state, id, how, day = today(), now = Date.now()) {
  const old = state.lessons[id]
  const box = how === 'easy' ? Math.min(old.box + 1, WAITS.length - 1) : how === 'shaky' ? old.box : 0
  return put(state, 'lessons', id, { step: STEPS.length, box, due: day + WAITS[box] }, stamp(old, now))
}

export const dueLessons = (state, lessons, day = today()) => lessons.filter(({ id }) => isLearned(state, id) && state.lessons[id].due <= day)
export const nextLesson = (state, lessons) => lessons.find(({ id }) => !isLearned(state, id))

export const saveTune = (state, id, tune, now = Date.now()) => put(state, 'tunes', id, tune, stamp(state.tunes[id], now))
/** A small mark stays, so that another device does not bring the tune back. */
export const removeTune = (state, id, now = Date.now()) => put(state, 'tunes', id, { gone: true }, stamp(state.tunes[id], now))
export const tunesOf = (state, lesson) =>
  Object.entries(state.tunes).filter(([, t]) => !t.gone && t.lesson === lesson).map(([id, t]) => ({ id, ...t }))

/** Item by item, the newest wins. The order of the two devices makes no difference. */
export function merge(a, b) {
  const kind = (x, y) => {
    const out = { ...x }
    for (const [id, item] of Object.entries(y)) {
      const mine = out[id]
      if (!mine || item.at > mine.at || (item.at === mine.at && JSON.stringify(item) > JSON.stringify(mine))) out[id] = item
    }
    return out
  }
  return { v: 1, lessons: kind(a.lessons, b.lessons), tunes: kind(a.tunes, b.tunes) }
}

/** Accepts only what this app would have written. Throws for anything else. */
export function read(text) {
  const data = JSON.parse(text)
  const map = (x) => x && typeof x === 'object' && !Array.isArray(x)
  if (data?.v !== 1 || !map(data.lessons) || !map(data.tunes)) throw new Error('Not a Runjhun file')
  const num = Number.isFinite
  const out = empty()
  for (const [id, l] of Object.entries(data.lessons)) {
    if (!map(l) || !num(l.at) || !num(l.step)) continue
    const full = l.step >= STEPS.length
    if (full && !(num(l.box) && num(l.due))) continue
    out.lessons[id] = full
      ? { step: STEPS.length, box: Math.min(Math.max(0, Math.trunc(l.box)), WAITS.length - 1), due: l.due, at: l.at }
      : { step: Math.max(0, Math.trunc(l.step)), at: l.at }
  }
  for (const [id, t] of Object.entries(data.tunes)) {
    if (!map(t) || !num(t.at)) continue
    if (t.gone) out.tunes[id] = { gone: true, at: t.at }
    else if (typeof t.name === 'string' && typeof t.lesson === 'string' && Array.isArray(t.notes) &&
      t.notes.every((n) => Array.isArray(n) && num(n[0]) && n[1] >= 0 && n[1] <= 127)) {
      out.tunes[id] = { name: t.name.slice(0, 80), lesson: t.lesson, notes: t.notes.map(([ms, pitch]) => [ms, pitch]), at: t.at }
    }
  }
  return out
}

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
/** Middle C is C4. */
export const noteName = (pitch) => NAMES[pitch % 12] + (Math.floor(pitch / 12) - 1)

/** The lowest and highest key of each common size, as MIDI numbers. Middle C is 60 on all of them. */
export const SIZES = { 37: [48, 84], 49: [36, 84], 61: [36, 96], 73: [28, 100], 76: [28, 103], 88: [21, 108] }

/** The smallest size, no smaller than now, that has this key. */
export const sizeFor = (pitch, size) => Number(Object.keys(SIZES).find((s) => s >= size && SIZES[s][0] <= pitch && pitch <= SIZES[s][1]) ?? size)

/** Moves notes that this keyboard does not have to the nearest octave that it has. */
export function fit(notes, [low, high]) {
  const seen = new Set()
  return notes.map(([ms, pitch]) => {
    while (pitch < low) pitch += 12
    while (pitch > high) pitch -= 12
    return [ms, pitch]
  }).filter(([ms, pitch]) => !seen.has(`${ms} ${pitch}`) && seen.add(`${ms} ${pitch}`))
}

/** As compare, for any keyboard: a tune played whole octaves away also counts, and `octaves` says how far. */
export function check(tune, played, range = SIZES[88]) {
  const want = fit(tune, range), here = { ...compare(want, played), octaves: 0 }
  if (here.right * 2 > here.total) return here
  const moved = [1, -1, 2, -2]
    .map((octaves) => ({ ...compare(want, played.map(([ms, pitch]) => [ms, pitch - 12 * octaves])), octaves }))
    .sort((a, b) => b.right - a.right)[0]
  return moved.right * 2 > moved.total ? moved : here
}

/** Notes struck almost together are put in order of height, so that a chord reads the same each time. */
function inOrder(notes, together = 80) {
  const out = []
  let chord = [], start = 0
  const close = () => out.push(...chord.sort((a, b) => a - b))
  for (const [ms, pitch] of [...notes].sort((a, b) => a[0] - b[0])) {
    if (chord.length && ms - start > together) { close(); chord = [] }
    if (!chord.length) start = ms
    chord.push(pitch)
  }
  close()
  return out
}

/** Compares what was played with the saved tune. Speed and rhythm are not judged. */
export function compare(tune, played) {
  const want = inOrder(tune), got = inOrder(played)
  const w = want.length, g = got.length, SWAP = 1.5
  const cost = Array.from({ length: w + 1 }, (_, i) => Array.from({ length: g + 1 }, (_, j) => (i ? (j ? 0 : i) : j)))
  for (let i = 1; i <= w; i++) for (let j = 1; j <= g; j++) {
    cost[i][j] = Math.min(cost[i - 1][j - 1] + (want[i - 1] === got[j - 1] ? 0 : SWAP), cost[i - 1][j] + 1, cost[i][j - 1] + 1)
  }
  let marks = []
  for (let i = w, j = g; i || j;) {
    if (i && j && cost[i][j] === cost[i - 1][j - 1] + (want[i - 1] === got[j - 1] ? 0 : SWAP)) {
      marks.push(want[i - 1] === got[j - 1] ? { is: 'right', want: want[i - 1] } : { is: 'wrong', want: want[i - 1], got: got[j - 1] })
      i--; j--
    } else if (i && cost[i][j] === cost[i - 1][j] + 1) marks.push({ is: 'missed', want: want[--i] })
    else marks.push({ is: 'extra', got: got[--j] })
  }
  marks.reverse()
  // Hands that land a moment apart swap neighbours. The note was still played, so it is right.
  marks.forEach((mark, i) => {
    if (mark.is !== 'missed') return
    for (let j = Math.max(0, i - 3); j <= Math.min(marks.length - 1, i + 3); j++) {
      if (marks[j].is === 'extra' && marks[j].got === mark.want) { marks[j].is = 'moved'; mark.is = 'right'; return }
    }
  })
  marks = marks.filter(({ is }) => is !== 'moved')
  const right = marks.filter(({ is }) => is === 'right').length
  return { marks, right, total: w, clean: right === w && marks.length === w }
}
