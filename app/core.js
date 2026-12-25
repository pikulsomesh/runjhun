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

/** Notes struck almost together make one chord. */
export function chords(notes, together = 80) {
  const out = []
  for (const [ms, pitch] of [...notes].sort((a, b) => a[0] - b[0])) {
    if (!out.length || ms - out.at(-1)[0][0] > together) out.push([])
    out.at(-1).push([ms, pitch])
  }
  return out
}
/** Chords are put in order of height, so that each reads the same every time. */
const inOrder = (notes) => chords(notes).flatMap((chord) => chord.sort((a, b) => a[1] - b[1]))

/** Compares what was played with the saved tune. Each right note keeps both times, for `rhythm`. */
export function compare(tune, played) {
  const want = inOrder(tune), got = inOrder(played), same = (i, j) => want[i][1] === got[j][1]
  const w = want.length, g = got.length, SWAP = 1.5
  const cost = Array.from({ length: w + 1 }, (_, i) => Array.from({ length: g + 1 }, (_, j) => (i ? (j ? 0 : i) : j)))
  for (let i = 1; i <= w; i++) for (let j = 1; j <= g; j++) {
    cost[i][j] = Math.min(cost[i - 1][j - 1] + (same(i - 1, j - 1) ? 0 : SWAP), cost[i - 1][j] + 1, cost[i][j - 1] + 1)
  }
  let marks = []
  for (let i = w, j = g; i || j;) {
    if (i && j && cost[i][j] === cost[i - 1][j - 1] + (same(i - 1, j - 1) ? 0 : SWAP)) {
      i--; j--
      marks.push(same(i, j) ? { is: 'right', want: want[i][1], at: want[i][0], when: got[j][0] } : { is: 'wrong', want: want[i][1], at: want[i][0], got: got[j][1] })
    } else if (i && cost[i][j] === cost[i - 1][j] + 1) { i--; marks.push({ is: 'missed', want: want[i][1], at: want[i][0] }) }
    else { j--; marks.push({ is: 'extra', got: got[j][1], when: got[j][0] }) }
  }
  marks.reverse()
  // Hands that land a moment apart swap neighbours. The note was still played, so it is right.
  marks.forEach((mark, i) => {
    if (mark.is !== 'missed') return
    for (let j = Math.max(0, i - 3); j <= Math.min(marks.length - 1, i + 3); j++) {
      if (marks[j].is === 'extra' && marks[j].got === mark.want) { marks[j].is = 'moved'; mark.is = 'right'; mark.when = marks[j].when; return }
    }
  })
  marks = marks.filter(({ is }) => is !== 'moved')
  const right = marks.filter(({ is }) => is === 'right').length
  return { marks, right, total: w, clean: right === w && marks.length === w }
}

const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 }

/**
 * Judges the time between notes, whatever the speed. Marks each right note that came too soon or too late.
 * Returns undefined when too little was right to tell.
 */
export function rhythm(marks) {
  const spots = []
  for (const mark of marks) if (mark.is === 'right' && !(spots.length && mark.at - spots.at(-1).at <= 80)) spots.push(mark)
  if (spots.length < 5) return
  const gaps = spots.slice(1).map((mark, i) => ({ mark, want: mark.at - spots[i].at, got: mark.when - spots[i].when }))
  const speed = middle(gaps.map(({ want, got }) => got / want))
  let off = 0
  for (const { mark, want, got } of gaps) {
    const should = want * speed
    if (Math.abs(got - should) < 90) continue
    if (got < should * 0.72) mark.time = 'soon'
    else if (got > should * 1.4) mark.time = 'late'
    if (mark.time) off++
  }
  const half = gaps.length >> 1, pace = (part) => part.reduce((s, x) => s + x.got, 0) / part.reduce((s, x) => s + x.want, 0)
  const change = pace(gaps.slice(half)) / pace(gaps.slice(0, half))
  return { off, drift: off ? '' : change < 0.86 ? 'faster' : change > 1.16 ? 'slower' : '' }
}

/** Moves each note to the nearest half beat, for a tune that was taught with the click on. */
export const onBeat = (notes, beat) => notes.map(([ms, pitch]) => [Math.round(Math.round(ms / (beat / 2)) * (beat / 2)), pitch])

/** The part around the first mistake, as chords, or undefined when there is none. */
export function hardPart(tune, marks) {
  const all = chords(tune), where = (ms) => all.findIndex((chord) => chord.some(([at]) => at === ms))
  const bad = marks.flatMap((mark, i) => {
    if (mark.is === 'right' && !mark.time) return []
    const at = mark.at ?? marks.slice(i).find((m) => m.at !== undefined)?.at
    return [at === undefined ? all.length - 1 : where(at)]
  })
  if (!bad.length) return
  let last = bad[0]
  for (const i of bad) if (i - last <= 3) last = Math.max(last, i)
  return all.slice(Math.max(0, bad[0] - 2), last + 3)
}

/** How steady a row of taps is against a beat of so many milliseconds. Undefined until there are enough. */
export function pulse(times, beat) {
  if (times.length < 9) return
  const each = times.slice(1).map((t, i) => { const gap = (t - times[i]) / beat; return gap / Math.max(1, Math.round(gap)) })
  const speed = middle(each), spread = each.reduce((s, x) => s + Math.abs(x - speed), 0) / each.length
  return { pace: speed < 0.96 ? 'rushing' : speed > 1.04 ? 'dragging' : 'on the beat', even: spread < 0.07 }
}

const WHITE = [0, 2, 4, 5, 7, 9, 11]
/** The key for a written note. `step` counts white keys from C0. */
export const pitchOf = ({ step, accidental = 0 }) => 12 * (Math.floor(step / 7) + 1) + WHITE[step % 7] + accidental

const run = (clef, from, to) => Array.from({ length: to - from + 1 }, (_, i) => ({ clef, step: from + i, accidental: 0 }))
/** What there is to read by each lesson of the course. */
const READING = [
  [1, run('treble', 28, 32)], [5, run('bass', 21, 25)], [16, [...run('treble', 33, 36), ...run('bass', 18, 20)]],
  [17, [{ clef: 'treble', step: 31, accidental: 1 }, { clef: 'bass', step: 24, accidental: 1 }]], [20, run('bass', 26, 28)],
  [29, [{ clef: 'treble', step: 34, accidental: -1 }, { clef: 'bass', step: 27, accidental: -1 }]],
  [31, [...run('treble', 37, 40), ...run('bass', 16, 17)]],
]
export const toRead = (lesson, [low, high] = SIZES[88]) =>
  READING.filter(([from]) => from <= lesson).flatMap(([, notes]) => notes).filter((note) => pitchOf(note) >= low && pitchOf(note) <= high)

/** The distances to know by each lesson: 2 is a 2nd, 8 is an octave. */
export const toHear = (lesson) => [2, 3, 4, 5, 6, 7, 8].filter((n) => n <= (lesson < 9 ? 3 : lesson < 25 ? 5 : lesson < 28 ? 6 : 8))

/** The furthest lesson that has been started. */
export const reached = (state, lessons) => Math.max(1, ...lessons.filter(({ id }) => state.lessons[id]?.step).map(({ number }) => number))

/** Deals cards at random, never the same twice in a row. A missed one comes back two cards later. */
export function deck(cards, random = Math.random) {
  const again = []
  let last, dealt = 0
  return {
    next() {
      dealt++
      if (again.length && again[0].from <= dealt && (again[0].card !== last || cards.length === 1)) return (last = again.shift().card)
      const others = cards.filter((card) => card !== last)
      return (last = (others.length ? others : cards)[Math.floor(random() * (others.length || cards.length))])
    },
    miss(card) { if (!again.some((a) => a.card === card)) again.push({ card, from: dealt + 3 }) },
  }
}

/** Finds the note in a short piece of sound, or undefined. One note at a time (the McLeod pitch method). */
export function pitchIn(sound, rate) {
  const n = sound.length, longest = Math.min(n >> 1, Math.ceil(rate / 62)), score = new Float32Array(longest + 1)
  let power = 0
  for (const x of sound) power += x * x
  if (Math.sqrt(power / n) < 0.006) return
  for (let lag = 1; lag <= longest; lag++) {
    let match = 0, energy = 0
    for (let i = 0; i < n - lag; i++) { match += sound[i] * sound[i + lag]; energy += sound[i] ** 2 + sound[i + lag] ** 2 }
    score[lag] = (2 * match) / energy
  }
  const peaks = []
  let lag = 1
  while (lag < longest && score[lag] > 0) lag++
  for (let best = 0; lag < longest; lag++) {
    if (score[lag] > 0 && score[lag] > (score[best] || 0)) best = lag
    if (best && score[lag] <= 0) { peaks.push(best); best = 0 }
    if (lag === longest - 1 && best && best < lag) peaks.push(best)
  }
  const top = Math.max(...peaks.map((p) => score[p]))
  if (!(top > 0.8)) return
  const p = peaks.find((x) => score[x] >= top * 0.93), [a, b, c] = [score[p - 1], score[p], score[p + 1]]
  const pitch = 69 + 12 * Math.log2(rate / (p + (a - c) / (2 * (a - 2 * b + c))) / 440)
  return pitch > 34 && pitch < 98 ? Math.round(pitch) : undefined
}

/** Turns a stream of heard pitches into struck notes. Returns [ms, pitch] when a new one has begun. */
export function striker() {
  let current, candidate, since = 0, count = 0, silent = 0, low = Infinity, struck = -1000
  return (ms, pitch, loud) => {
    if (pitch === undefined) { if (++silent > 4) { current = undefined; count = 0 } return }
    silent = 0
    if (pitch === current) {
      count = 0
      if (loud > low * 1.7 && ms - struck > 150) { low = loud; struck = ms; return [ms, pitch] }
      low = Math.min(low, loud)
      return
    }
    if (pitch !== candidate || !count) { candidate = pitch; since = ms; count = 1; return }
    if (++count < 3) return
    current = pitch; low = loud; struck = ms; count = 0
    return [since, pitch]
  }
}
