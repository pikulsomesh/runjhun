// The pieces that you taught the app, on the page of their lesson: hear, guide, check.
import { check, chords, fit, hardPart, noteName, onBeat, removeTune, rhythm, saveTune, SIZES, tunesOf } from './core.js'
import { metronome, tempo } from './click.js'
import { clicking, connected, hear, micOn, onChange, onNote, stopClick } from './midi.js'
import { button, el, grow, keyboard, keys, sources } from './ui.js'

export function tunes(lesson, app) {
  const box = el('div')
  let stops = []
  const clear = () => { stops.forEach((stop) => stop()); stops = [] }
  const ready = () => connected().length > 0 || micOn()
  /** Replaces what is shown. Whatever the last view was doing ends here. */
  const view = (busy, ...nodes) => { app.busy = busy; box.replaceChildren(...nodes.flat().filter(Boolean)) }

  const draw = (message = '') => {
    clear()
    let mine = keyboard()
    stops.push(onNote((_, pitch) => { if (grow(pitch)) { const wider = keyboard(); mine.replaceWith(wider); mine = wider } mine.strike(pitch) }))
    const from = sources('Connect with a USB data cable, or let the app listen.')
    stops.push(from.stop)
    const name = el('input', { type: 'text', id: 'tune-name', maxlength: '80', placeholder: 'Name of the piece' })
    view(false, mine, el('p.muted', {}, `Your ${keys()} keys. The marked one is middle C. `, el('a', { href: '#/settings' }, 'Change size')),
      message && el('p', { role: 'status' }, message), from,
      tunesOf(app.state, lesson.id).map((tune) => el('div.tune', {}, el('strong', {}, tune.name), el('div.row', {},
        ready() && button('Check me', () => listen(tune), '.main'),
        button('Guide me', () => guide(tune, chords(fit(tune.notes, SIZES[keys()]))), ready() ? '' : '.main'),
        button('Hear it', () => play(tune)),
        button('Remove', () => { if (confirm(`Remove “${tune.name}”?`)) { app.save(removeTune(app.state, tune.id)); draw() } }, '.plain')))),
      ready() && el('div.tune', {}, el('label', { for: 'tune-name' }, 'Teach the app a piece: play it once, slowly and correctly.'), name,
        el('div.row', {}, button('Start teaching', () => { const title = name.value.trim(); if (title) listen(undefined, title); else name.focus() }))))
  }

  const play = (tune, speed = 1) => {
    clear()
    const notes = fit(tune.notes, SIZES[keys()]), mine = keyboard({ around: notes.map(([, p]) => p) })
    let stop
    const again = (s) => () => play(tune, s)
    view(true, el('strong', {}, tune.name), mine, el('div.row.choice', {}, [[0.5, 'Half speed'], [0.75, 'Slower'], [1, 'As taught']].map(([s, text]) =>
      el('button', { type: 'button', 'aria-pressed': String(s === speed), onclick: again(s) }, text))),
    el('div.row', {}, button('Again', again(speed)), button('Close', () => draw())))
    stop = hear(notes, () => { stop = undefined }, { speed, strike: (pitch) => mine.strike(pitch, 300) })
    stops.push(() => stop?.())
  }

  /** Shows the next key and waits for it. A hard part goes round until it is right three times. */
  const guide = (tune, parts, loop = false) => {
    clear()
    const pitches = parts.flat().map(([, p]) => p), mine = keyboard({ around: pitches, tap: (pitch) => struck(pitch) })
    const says = el('p.live', { role: 'status' }), more = el('p.muted')
    let at = 0, left, wrong = false, rounds = 0
    const ask = () => {
      left = [...new Set(parts[at].map(([, p]) => p))]
      mine.want(left)
      says.textContent = left.map(noteName).join(' + ')
      more.textContent = `${at + 1} of ${parts.length}${loop ? `, right ${rounds} of 3 times` : ''}`
    }
    const struck = (pitch) => {
      mine.strike(pitch)
      if (!left.includes(pitch)) {
        wrong = true
        more.textContent = left.some((p) => p % 12 === pitch % 12) ? 'Right letter, but in another octave.' : `That was ${noteName(pitch)}. Look for the marked key.`
        return
      }
      // The microphone hears one note at a time, so one note of a chord is enough there.
      left = micOn() && !connected().length ? [] : left.filter((p) => p !== pitch)
      mine.want(left)
      if (left.length) return
      if (++at < parts.length) return ask()
      if (!wrong) rounds++
      if (loop && rounds < 3) { at = 0; wrong = false; return ask() }
      clear()
      view(true, el('strong', {}, tune.name), el('p.live', { role: 'status' }, loop ? 'Right three times' : wrong ? 'You reached the end' : 'Every key right'),
        el('div.row', {}, ready() && button('Check me', () => listen(tune), '.main'), button('Again', () => guide(tune, parts, loop)), button('Close', () => draw())))
    }
    const from = sources('Tap the keys here, or connect your keyboard.')
    stops.push(onNote((_, pitch) => struck(pitch)), from.stop)
    view(true, el('strong', {}, loop ? `${tune.name}: the hard part` : tune.name), mine, says, more, from, el('div.row', {}, button('Close', () => draw())))
    ask()
  }

  /** Listens until Done. What was played is forgotten once it has been compared. */
  const listen = (tune, title) => {
    clear()
    let notes = [], mine = keyboard()
    const live = el('p.live', { 'aria-hidden': 'true' }, 'Play when you are ready')
    stops.push(stopClick, onNote((ms, pitch) => {
      notes.push([ms, pitch])
      if (grow(pitch)) { const wider = keyboard(); mine.replaceWith(wider); mine = wider }
      mine.strike(pitch)
      live.textContent = notes.slice(-6).map((n) => noteName(n[1])).join('  ')
      done.disabled = false
    }))
    const done = button('Done', () => {
      const onClick = clicking(), start = notes[0][0]
      clear()
      if (tune) return result(tune, check(tune.notes, notes, SIZES[keys()]))
      const taught = notes.map(([ms, pitch]) => [Math.round(ms - start), pitch])
      app.save(saveTune(app.state, crypto.randomUUID(), { name: title, lesson: lesson.id, notes: onClick ? onBeat(taught, 60000 / tempo()) : taught }))
      draw(`Saved “${title}” with ${notes.length} notes${onClick ? ', set to the beat' : ''}.`)
    }, '.main')
    done.disabled = true
    view(true, el('strong', {}, tune?.name ?? title), mine, live, el('div.row', {}, done, button('Cancel', () => draw())),
      el('p.muted', {}, tune ? 'A click can help you to keep time.' : 'With the click on, the app also learns the exact rhythm.'), metronome())
    done.focus()
  }

  const result = (tune, { marks, right, total, clean, octaves }) => {
    const time = rhythm(marks), hard = hardPart(fit(tune.notes, SIZES[keys()]), marks)
    const words = {
      right: (m) => [noteName(m.want) + (m.time ? (m.time === 'soon' ? ' too soon' : ' too late') : ''), m.time ? '.off' : ''], missed: (m) => [`${noteName(m.want)} missed`, '.off'],
      wrong: (m) => [`${noteName(m.got)} instead of ${noteName(m.want)}`, '.off'], extra: (m) => [`extra ${noteName(m.got)}`, '.off'],
    }
    const beat = !time ? 'There were too few right notes to judge the rhythm.'
      : time.off ? `The rhythm slipped in ${time.off === 1 ? 'one place' : `${time.off} places`}.`
        : time.drift ? `The rhythm was right, but you got ${time.drift} as you went.` : 'The rhythm was steady.'
    view(true, el('strong', {}, tune.name),
      el('p.live', { role: 'status' }, clean ? 'Every note right' : `${right} of ${total} notes right`), el('p', {}, beat),
      octaves !== 0 && el('p', {}, `You played it ${Math.abs(octaves) === 1 ? 'one octave' : 'two octaves'} ${octaves > 0 ? 'higher' : 'lower'} than it was taught. That is counted as right.`),
      el('ol.marks', {}, marks.map((mark) => { const [text, kind] = words[mark.is](mark); return el('li' + kind, {}, text) })),
      el('p.muted', {}, 'Rhythm is compared with how you taught the piece. Any speed is fine.'),
      el('div.row', {}, hard && button('Practice the hard part', () => guide(tune, hard, true), '.main'), button('Again', () => listen(tune), hard ? '' : '.main'), button('Close', () => draw())))
  }

  app.leaving(clear, onChange(() => { if (!app.busy) draw() }))
  draw()
  return box
}
