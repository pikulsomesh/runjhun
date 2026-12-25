// Short exercises away from the book. Nothing about them is saved.
import { deck, noteName, pitchOf, pulse, reached, SIZES, toHear, toRead } from './core.js'
import { lessons } from './lessons.js'
import { metronome, tempo } from './click.js'
import { hear, onNote, stopClick } from './midi.js'
import { staff } from './staff.js'
import { button, el, keyboard, keys, sources } from './ui.js'

export const EXERCISES = [
  ['read', 'Read notes', 'See a note and find its key.'],
  ['ear', 'Hear distances', 'Hear two notes and name how far apart they are.'],
  ['beat', 'Keep the beat', 'Use the click, and see how steady you are.'],
]
const back = () => el('p', {}, el('a', { href: '#/practice' }, 'All practice'))

export const practiceHome = () => [el('h1', {}, 'Practice'), el('p', {}, 'A few minutes of these before a lesson is plenty.'),
  el('ul.list.plainlist', {}, EXERCISES.map(([id, name, what]) => el('li', {}, el('a', { href: `#/practice/${id}` }, el('span', {}, name, el('small', {}, what))))))]

function read(app) {
  const at = reached(app.state, lessons)
  let whole = false, cards, card, tries, right, seen, timer, keysShown
  const paper = el('div.paper'), says = el('p.live', { role: 'status' }), score = el('p.muted'), place = el('div')
  const choice = [[false, 'My lessons'], [true, 'Whole staff']].map(([w, text]) => button(text, () => { whole = w; start() }))
  const deal = () => {
    card = cards.next()
    tries = 0
    paper.replaceChildren(staff(card))
    says.textContent = 'Which key is this?'
    const pool = toRead(whole ? 41 : at, SIZES[keys()]).filter((c) => c.clef === card.clef).map(pitchOf)
    keysShown = keyboard({ around: pool, tap: answer })
    place.replaceChildren(keysShown)
  }
  const answer = (pitch) => {
    if (timer) return
    const want = pitchOf(card)
    keysShown.strike(pitch)
    if (pitch === want) {
      if (!tries) right++
      seen++
      says.textContent = `Yes, ${noteName(want)}`
      paper.classList.add('yes')
      score.textContent = `${right} of ${seen} right the first time`
      timer = setTimeout(() => { timer = undefined; paper.classList.remove('yes'); deal() }, 900)
      return
    }
    if (!tries++) cards.miss(card)
    says.textContent = pitch % 12 === want % 12 ? 'Right letter, but in another octave' : `That was ${noteName(pitch)}. Try again`
    if (tries > 1) keysShown.want([want])
  }
  const start = () => {
    clearTimeout(timer)
    timer = undefined
    paper.classList.remove('yes')
    cards = deck(toRead(whole ? 41 : at, SIZES[keys()]))
    right = seen = 0
    score.textContent = ''
    choice.forEach((b, i) => b.setAttribute('aria-pressed', String(Boolean(i) === whole)))
    deal()
  }
  const from = sources('Tap a key, or play it on your keyboard.')
  app.leaving(from.stop, onNote((_, pitch) => answer(pitch)), () => clearTimeout(timer))
  start()
  return [back(), el('h1', {}, 'Read notes'), el('div.split', {}, el('div', {}, paper, says, score), el('div', {}, place, from, el('div.row.choice', {}, choice),
    el('p.muted', {}, `“My lessons” uses the notes up to lesson ${at}. A note that you miss comes back soon.`)))]
}

const NAMES = { 2: '2nd', 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 7: '7th', 8: 'Octave' }
function ear(app) {
  const known = toHear(reached(app.state, lessons)), cards = deck(known)
  let far, from, tries = 0, right = 0, seen = 0, stop, answered = false
  const says = el('p.live', { role: 'status' }), score = el('p.muted'), shown = el('div')
  const pair = () => [from, from + far - 1].map((step) => pitchOf({ step }))
  const sound = (strike) => { stop?.(); const [a, b] = pair(); stop = hear([[0, a], [800, b]], () => { stop = undefined }, { strike }) }
  const next = () => {
    far = cards.next()
    from = 28 + Math.floor(Math.random() * 5)
    tries = 0
    answered = false
    says.textContent = 'How far apart are they?'
    shown.replaceChildren()
    go.textContent = 'Hear it again'
    options.forEach((b) => { b.disabled = false })
    sound()
  }
  const options = known.map((n) => button(NAMES[n], () => {
    if (answered) return
    if (n !== far) {
      if (!tries++) cards.miss(far)
      says.textContent = `It is ${n < far ? 'wider' : 'closer'} than a ${NAMES[n].toLowerCase()}`
      return sound()
    }
    answered = true
    seen++
    if (!tries) right++
    says.textContent = `Yes, ${far === 8 ? 'an octave' : `a ${NAMES[far]}`}: ${pair().map(noteName).join(' and ')}`
    score.textContent = `${right} of ${seen} right the first time`
    const mine = keyboard({ around: pair() })
    shown.replaceChildren(mine, el('div.row', {}, button('Next', next, '.main')))
    options.forEach((b) => { b.disabled = true })
    sound((pitch) => mine.strike(pitch, 700))
  }))
  options.forEach((b) => { b.disabled = true })
  const go = button('Start', () => (far ? sound() : next()), '.main')
  says.textContent = 'You will hear two notes'
  app.leaving(() => stop?.())
  return [back(), el('h1', {}, 'Hear distances'), el('p', {}, 'Neighboring keys are a 2nd apart. Skip one key for a 3rd.'), el('div.row', {}, go), says,
    el('div.row', {}, options), shown, score, el('p.muted', {}, 'Wider distances join in as you reach them in the book.')]
}

function beat(app) {
  let taps = []
  const says = el('p.live', { role: 'status' }, 'Play one key on each click'), more = el('p.muted', {}, 'The first answer comes after nine.')
  const clear = () => { taps = []; says.textContent = 'Play one key on each click'; more.textContent = 'The first answer comes after nine.' }
  const tap = (ms) => {
    if (ms - taps.at(-1) < 80) return
    if (ms - taps.at(-1) > 4000) taps = []
    taps = [...taps, ms].slice(-17)
    const now = pulse(taps, 60000 / tempo())
    if (!now) { more.textContent = `${taps.length} of 9`; return }
    says.textContent = now.pace === 'on the beat' ? (now.even ? 'Steady, and on the beat' : 'On the beat, but uneven') : now.pace === 'rushing' ? 'You are rushing' : 'You are dragging'
    more.textContent = 'Judged on your last 16 beats.'
  }
  const from = sources('Tap the pad, or play any key on your keyboard.')
  app.leaving(from.stop, stopClick, onNote(tap))
  return [back(), el('h1', {}, 'Keep the beat'), el('div.split', {}, el('div', {}, metronome(clear), says, more),
    el('div', {}, el('button.pad', { type: 'button', onpointerdown: (e) => tap(e.timeStamp), onclick: (e) => { if (!e.detail) tap(e.timeStamp) } }, 'Tap here'), from))]
}

export const practicePage = (id, app) => ({ read, ear, beat })[id]?.(app) ?? practiceHome()
