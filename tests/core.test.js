import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { check, chords, compare, deck, hardPart, onBeat, pitchIn, pitchOf, pulse, reached, rhythm, striker, toHear, toRead, dueLessons, empty, isLearned, merge, nextLesson, read, removeTune, review, saveTune, setStep, SIZES, sizeFor, tunesOf } from '../app/core.js'
import { lessons } from '../app/lessons.js'

const line = (...pitches) => pitches.map((p, i) => [i * 500, p])

test('41 lessons in book order, each with its own video', () => {
  assert.equal(lessons.length, 41)
  assert.equal(new Set(lessons.map((l) => l.id)).size, 41)
  assert.ok(lessons.every((l) => /^[\w-]{11}$/.test(l.id)))
  const ends = lessons.map((l) => parseInt(l.pages))
  assert.ok(ends.every((p, i) => !i || p >= ends[i - 1]))
})
test('a lesson is learned after four steps, then comes back after 1, 3, 7 days', () => {
  let s = empty()
  for (let i = 1; i <= 4; i++) s = setStep(s, lessons[0].id, i, 100, i)
  assert.ok(isLearned(s, lessons[0].id))
  assert.equal(nextLesson(s, lessons).number, 2)
  assert.equal(dueLessons(s, lessons, 100).length, 0)
  assert.equal(dueLessons(s, lessons, 101).length, 1)
  s = review(s, lessons[0].id, 'easy', 101); assert.equal(s.lessons[lessons[0].id].due, 104)
  s = review(s, lessons[0].id, 'easy', 104); assert.equal(s.lessons[lessons[0].id].due, 111)
  s = review(s, lessons[0].id, 'shaky', 111); assert.equal(s.lessons[lessons[0].id].due, 118)
  s = review(s, lessons[0].id, 'missed', 118); assert.equal(s.lessons[lessons[0].id].due, 119)
})
test('no history is kept: practising a lot does not make the saved data longer', () => {
  let s = empty()
  for (let i = 1; i <= 4; i++) s = setStep(s, 'x', i, 100, 1700000000000)
  const size = JSON.stringify(review(s, 'x', 'easy', 100, 1700000000000)).length
  for (let i = 0; i < 500; i++) s = review(s, 'x', 'easy', 100, 1700000000000)
  assert.equal(JSON.stringify(s).length, size)
})
test('two devices combine the same way in any order, and a removed tune stays removed', () => {
  let a = setStep(empty(), 'x', 2, 1, 10), b = setStep(empty(), 'x', 3, 1, 20)
  a = saveTune(a, 't', { name: 'T', lesson: 'x', notes: line(60) }, 10)
  b = removeTune(merge(a, b), 't', 5) // This device's clock is behind.
  assert.deepEqual(merge(a, b), merge(b, a))
  assert.equal(merge(a, b).lessons.x.step, 3)
  assert.equal(tunesOf(merge(a, b), 'x').length, 0)
})
test('reading refuses other files and drops broken parts', () => {
  assert.throws(() => read('{}')); assert.throws(() => read('null')); assert.throws(() => read('nope'))
  const s = saveTune(setStep(empty(), 'x', 4, 1, 1), 't', { name: 'T', lesson: 'x', notes: line(60, 62) }, 1)
  assert.deepEqual(read(JSON.stringify(s)), s)
  assert.deepEqual(read('{"v":1,"lessons":{"x":{"step":4,"at":1},"y":5},"tunes":{"t":{"at":1,"name":"a","lesson":"x","notes":[[0,900]]}}}'), empty())
})
test('the note check', () => {
  const tune = line(60, 62, 64, 65, 67)
  assert.ok(compare(tune, tune).clean)
  assert.ok(compare(tune, tune.map(([ms, p]) => [ms * 3 + 900, p])).clean, 'slower is fine')
  const kinds = (r) => r.marks.filter((m) => m.is !== 'right').map((m) => m.is)
  assert.deepEqual(kinds(compare(tune, line(60, 62, 63, 65, 67))), ['wrong'])
  assert.deepEqual(kinds(compare(tune, line(60, 62, 65, 67))), ['missed'])
  assert.deepEqual(kinds(compare(tune, line(60, 62, 62, 64, 65, 67))), ['extra'])
  assert.equal(compare(tune, line(60, 62, 62, 64, 65, 67)).clean, false)
  const chords = [[0, 48], [5, 52], [9, 55], [500, 60], [505, 47]]
  assert.ok(compare(chords, [[0, 55], [20, 48], [60, 52], [500, 47], [540, 60]]).clean, 'a chord in any order')
  assert.ok(compare(chords, [[0, 48], [5, 52], [9, 55], [500, 60], [650, 47]]).clean, 'hands a moment apart')
  assert.equal(compare(tune, []).right, 0)
})
test('every file that the app saves for offline use exists', () => {
  const list = [...readFileSync('app/sw.js', 'utf8').match(/FILES = \[(.*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  assert.ok(list.every((f) => existsSync(`app/${f}`)))
  for (const f of readdirSync('app').filter((f) => f.endsWith('.js') && !['sw.js', 'sync.js'].includes(f))) assert.ok(list.includes(f), f)
})
test('any size of keyboard', () => {
  for (const [keys, [low, high]] of Object.entries(SIZES)) assert.equal(high - low + 1, Number(keys))
  const low = line(28, 31, 60, 64, 103) // Taught on 88 keys.
  assert.ok(check(low, line(40, 43, 60, 64, 91), SIZES[61]).clean, 'missing keys move by octaves')
  assert.equal(check(low, line(40, 43, 60, 64, 91), SIZES[88]).clean, false, '88 keys have them all')
  const tune = line(60, 62, 64, 65, 67)
  assert.deepEqual([check(tune, line(48, 50, 52, 53, 55)).clean, check(tune, line(48, 50, 52, 53, 55)).octaves], [true, -1])
  assert.equal(check(tune, line(60, 62, 63, 65, 67)).octaves, 0)
  assert.equal(check(tune, line(61, 63, 65, 66, 68)).clean, false, 'a half step off is not an octave')
  assert.equal(sizeFor(60, 61), 61); assert.equal(sizeFor(30, 61), 73); assert.equal(sizeFor(21, 61), 88); assert.equal(sizeFor(5, 61), 61)
})
test('rhythm: any steady speed is fine, a hurried or a held note is not', () => {
  const tune = [0, 500, 1000, 1500, 2500, 3000, 3500, 4500].map((ms, i) => [ms, 60 + i])
  const marks = (played) => compare(tune, played).marks
  assert.deepEqual(rhythm(marks(tune.map(([ms, p], i) => [ms * 1.7 + (i % 2) * 40, p]))), { off: 0, drift: '' })
  const soon = marks(tune.map(([ms, p], i) => [i >= 4 ? ms - 500 : ms, p]))
  assert.equal(rhythm(soon).off, 1); assert.equal(soon[4].time, 'soon')
  const late = marks(tune.map(([ms, p], i) => [i >= 2 ? ms + 700 : ms, p]))
  assert.equal(rhythm(late).off, 1); assert.equal(late[2].time, 'late')
  let at = 0
  const faster = Array.from({ length: 16 }, (_, i) => [i * 500, 60 + (i % 5)])
  assert.equal(rhythm(compare(faster, faster.map(([, p], i) => [(at += 500 - i * 14), p])).marks).drift, 'faster')
  assert.equal(rhythm(compare(line(60, 62), line(60, 62)).marks), undefined)
})
test('the beat, the hard part and steady taps', () => {
  assert.deepEqual(onBeat([[0, 60], [30, 64], [1040, 62], [1480, 64]], 1000), [[0, 60], [0, 64], [1000, 62], [1500, 64]])
  const tune = line(60, 62, 64, 65, 67, 69, 71, 72)
  assert.equal(hardPart(tune, compare(tune, tune).marks), undefined)
  assert.deepEqual(hardPart(tune, compare(tune, line(60, 62, 64, 66, 67, 69, 71, 72)).marks).flat().map(([, p]) => p), [62, 64, 65, 67, 69])
  assert.deepEqual(hardPart(tune, compare(tune, line(60, 62, 64, 65, 67, 69, 71, 72, 74)).marks).flat().map(([, p]) => p), [69, 71, 72])
  assert.equal(chords([[0, 60], [20, 64], [500, 62]]).length, 2)
  const taps = (gap, wobble = 0) => Array.from({ length: 12 }, (_, i) => i * gap + (i % 2) * wobble)
  assert.deepEqual(pulse(taps(1000), 1000), { pace: 'on the beat', even: true })
  assert.equal(pulse(taps(900), 1000).pace, 'rushing'); assert.equal(pulse(taps(1100), 1000).pace, 'dragging')
  assert.equal(pulse(taps(1000, 150), 1000).even, false); assert.equal(pulse([0, 1000], 1000), undefined)
})
test('what there is to read and hear grows with the lessons', () => {
  assert.deepEqual(toRead(1).map(pitchOf), [60, 62, 64, 65, 67])
  assert.deepEqual(toRead(5).slice(5).map(pitchOf), [48, 50, 52, 53, 55])
  assert.ok(toRead(17).map(pitchOf).includes(66)); assert.ok(toRead(29).map(pitchOf).includes(70))
  assert.ok(toRead(41, SIZES[37]).every((n) => pitchOf(n) >= 48))
  assert.deepEqual([toHear(1), toHear(9), toHear(41).at(-1)], [[2, 3], [2, 3, 4, 5], 8])
  assert.equal(reached(empty(), lessons), 1); assert.equal(reached(setStep(empty(), lessons[8].id, 1), lessons), 9)
  const cards = deck([1, 2, 3, 4]), first = cards.next()
  cards.miss(first)
  const more = [cards.next(), cards.next(), cards.next()]
  assert.ok(more.includes(first) && more[0] !== first)
})
test('the microphone hears single notes, struck again or changed', () => {
  const rate = 24000
  const tone = (pitch, loud = 0.2) => Float32Array.from({ length: 2048 }, (_, i) => [1, 0.5, 0.3].reduce((s, a, h) => s + loud * a * Math.sin((2 * Math.PI * 440 * 2 ** ((pitch - 69) / 12) * (h + 1) * i) / rate + h), 0))
  for (let p = 36; p <= 88; p++) assert.equal(pitchIn(tone(p), rate), p)
  assert.equal(pitchIn(new Float32Array(2048), rate), undefined)
  const hear = striker(), got = []
  let ms = 0
  const feed = (pitch, times, loud) => { for (let i = 0; i < times; i++) { const n = hear((ms += 25), pitch, loud * 0.97 ** i); if (n) got.push(n[1]) } }
  feed(60, 20, 1); feed(60, 20, 1); feed(62, 20, 1); feed(70, 2, 1); feed(62, 5, 0.3)
  assert.deepEqual(got, [60, 60, 62])
})
