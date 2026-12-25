import { check, dueLessons, empty, isLearned, merge, nextLesson, noteName, read, removeTune, review, saveTune, setStep, SIZES, sizeFor, STEPS, today, tunesOf } from './core.js'
import { firebaseConfig } from './config.js'
import { lessons } from './lessons.js'
import { canListen, connect, connected, hear, onChange, onNote } from './midi.js'

const KEY = 'runjhun', main = document.getElementById('main')
let state = empty(), saves = true
try { state = read(localStorage.getItem(KEY) ?? '{"v":1,"lessons":{},"tunes":{}}') } catch { /* starts empty */ }
function save(next) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { saves = false }
}
// Another tab of the app on this device.
addEventListener('storage', (event) => {
  if (event.key !== KEY) return
  try { state = event.newValue ? read(event.newValue) : empty(); if (!busy) show() } catch { /* keeps what is here */ }
})

// The colours belong to the device, so they are not part of what syncs.
const THEME = 'runjhun-theme', night = matchMedia('(prefers-color-scheme: dark)'), themeButton = document.getElementById('theme')
const theme = () => document.documentElement.dataset.theme || 'auto'
const isDark = () => theme() === 'dark' || (theme() === 'auto' && night.matches)
function setTheme(choice) {
  document.documentElement.dataset.theme = choice
  try { localStorage.setItem(THEME, choice) } catch { /* holds until the app is closed */ }
  drawTheme()
}
function drawTheme() {
  themeButton.classList.toggle('to-dark', !isDark())
  themeButton.setAttribute('aria-label', isDark() ? 'Use light mode' : 'Use dark mode')
  themeButton.title = themeButton.getAttribute('aria-label')
  document.querySelector('meta[name=theme-color]').content = isDark() ? '#14171a' : '#f3f4f1'
  for (const b of main.querySelectorAll('[data-choice]')) b.setAttribute('aria-pressed', String(b.dataset.choice === theme()))
}
themeButton.addEventListener('click', () => setTheme(isDark() ? 'light' : 'dark'))
night.addEventListener('change', drawTheme)

// The size of the keyboard in front of this device. It does not sync, because each device may have another.
const SIZE = 'runjhun-keys'
let size = 61
try { size = SIZES[localStorage.getItem(SIZE)] ? Number(localStorage.getItem(SIZE)) : 61 } catch { /* stays 61 */ }
function setSize(keys) {
  size = Number(keys)
  try { localStorage.setItem(SIZE, String(size)) } catch { /* holds until the app is closed */ }
}

/** Builds an element. Text is always set as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.')
  const node = document.createElement(name)
  if (classes.length) node.className = classes.join(' ')
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value)
    else if (key in node && typeof value !== 'string') node[key] = value
    else node.setAttribute(key, value)
  }
  node.append(...children.flat().filter((child) => child != null && child !== false))
  return node
}
const button = (text, onclick, kind = '') => el('button' + kind, { type: 'button', onclick }, text)
let cleanup = [], busy = false
const paint = (...nodes) => {
  main.replaceChildren(...nodes.flat().filter(Boolean),
    ...(saves ? [] : [el('p', { role: 'alert' }, 'This browser is not letting the app save. Leave private browsing, or save a file in Settings.')]))
}

function home() {
  const learned = lessons.filter(({ id }) => isLearned(state, id)).length
  const due = dueLessons(state, lessons), next = nextLesson(state, lessons)
  const started = next && state.lessons[next.id]?.step
  const first = due[0]
  const card = first
    ? el('section.next', {}, el('p.muted', {}, due.length > 1 ? `${due.length} lessons to play again` : 'Play this again'),
        el('h2', {}, first.title), el('p', {}, `Book pages ${first.pages}`),
        el('div.row', {}, el('a.button.main', { href: `#/lesson/${first.number}` }, 'Play it')))
    : next && el('section.next', {}, el('p.muted', {}, `Lesson ${next.number}${started ? `, ${started} of ${STEPS.length} steps done` : ''}`),
        el('h2', {}, next.title), el('p', {}, `Book pages ${next.pages}, ${next.minutes}-minute video`),
        el('div.row', {}, el('a.button.main', { href: `#/lesson/${next.number}` }, started ? 'Continue' : 'Start')))
  const label = ({ id }) => {
    if (!isLearned(state, id)) return state.lessons[id]?.step ? el('span.state', {}, `${state.lessons[id].step}/${STEPS.length}`) : el('span')
    const days = state.lessons[id].due - today()
    return days <= 0 ? el('span.state.due', {}, 'Play again') : el('span.state', {}, 'Learned')
  }
  paint(el('div.split.home', {}, el('div.now', {},
    el('h1', {}, learned ? `${learned} of ${lessons.length} lessons learned` : 'Your first lesson is ready'),
    el('div.keys', { 'aria-hidden': 'true' }, lessons.map(({ id }, i) =>
      el('i' + (isLearned(state, id) ? '.down' : '') + ([0, 1, 3, 4, 5].includes(i % 7) && i < lessons.length - 1 ? '.black' : '')))),
    card || el('section.next', {}, el('h2', {}, 'You have finished the book'), el('p', {}, 'Lessons come back here when it is time to play them again.')),
    ), el('div', {}, el('h2', {}, 'All lessons'),
    el('ol.list', {}, lessons.map((lesson) => el('li', {}, el('a', { href: `#/lesson/${lesson.number}` },
      el('span', {}, String(lesson.number)), el('span', {}, lesson.title, el('small', {}, `Pages ${lesson.pages}`)), label(lesson))))))),
  )
}

function lessonPage(lesson) {
  const { id } = lesson
  const step = state.lessons[id]?.step ?? 0, learned = isLearned(state, id)
  const isDue = learned && state.lessons[id].due <= today()
  const rate = (how) => () => { save(review(state, id, how)); location.hash = '#/' }
  const days = learned ? state.lessons[id].due - today() : 0
  paint(el('div.split', {}, el('div', {},
    el('p.muted', {}, `Lesson ${lesson.number}, book pages ${lesson.pages}`),
    el('h1', {}, lesson.title),
    el('div.row', {}, el('a.button' + (step ? '' : '.main'), { href: lesson.url, target: '_blank', rel: 'noopener' }, `Watch on YouTube (${lesson.minutes} min)`)),
    isDue && el('section.next', {}, el('h2', {}, 'Play it once. How did it go?'),
      el('div.row', {}, button('Easy', rate('easy'), '.main'), button('Shaky', rate('shaky')), button('Lost it', rate('missed')))),
    learned && !isDue && el('p', {}, `Learned. It comes back ${days === 1 ? 'tomorrow' : `in ${days} days`}.`),
    el('ol.steps', {}, STEPS.map(([name, what], i) => el('li', {}, el('button', {
      type: 'button', 'aria-pressed': String(i < step),
      onclick: () => { save(setStep(state, id, i < step ? i : i + 1)); show(false); main.querySelectorAll('.steps button')[i]?.focus() },
    }, el('span.tick', { 'aria-hidden': 'true' }, i < step ? '✓' : ''), el('span', {}, name, el('br'), el('small', {}, what)))))),
    ), el('div', {}, el('h2', {}, 'Check my notes'), tunes(lesson),
    el('div.row', {}, lesson.number > 1 && el('a.button', { href: `#/lesson/${lesson.number - 1}` }, 'Previous'),
      lesson.number < lessons.length && el('a.button', { href: `#/lesson/${lesson.number + 1}` }, 'Next')))),
  )
}

/** A picture of the keyboard in use, with middle C marked. A struck key lights up. */
function keyboard() {
  const [low, high] = SIZES[size], isBlack = (pitch) => [1, 3, 6, 8, 10].includes(pitch % 12), keys = new Map()
  for (let pitch = low; pitch <= high; pitch++) {
    const key = el('i' + (pitch === 60 ? '.middle' : ''))
    keys.set(pitch, key)
    if (isBlack(pitch)) keys.get(pitch - 1).append(key)
  }
  const node = el('div.keys.mine', { role: 'img', 'aria-label': `Your ${size} keys, with middle C marked` }, [...keys].filter(([p]) => !isBlack(p)).map(([, key]) => key))
  node.strike = (pitch) => {
    const key = keys.get(pitch)
    if (!key) return
    key.classList.add('lit')
    clearTimeout(key.timer)
    key.timer = setTimeout(() => key.classList.remove('lit'), 350)
  }
  return node
}

function tunes(lesson) {
  const box = el('div')
  let stopSound, stopKeys
  cleanup.push(() => stopSound?.(), () => stopKeys?.())
  const draw = (message = '') => {
    busy = false
    const saved = tunesOf(state, lesson.id), ready = connected().length > 0
    const name = el('input', { type: 'text', id: 'tune-name', maxlength: '80', placeholder: 'Name of the piece' })
    const mine = keyboard()
    stopKeys?.()
    stopKeys = onNote((_, pitch) => { if (sizeFor(pitch, size) !== size) { setSize(sizeFor(pitch, size)); draw() } else mine.strike(pitch) })
    box.replaceChildren(
      mine, el('p.muted', {}, `Your ${size} keys. The marked one is middle C. `, el('a', { href: '#/settings' }, 'Change size')),
      el('p', { role: 'status' }, message || (ready ? `Listening to ${connected().join(', ')}.` : '')),
      ...(!canListen ? [el('p.muted', {}, 'This browser cannot read a keyboard. Use Chrome on Android or a computer to teach and check a tune. Saved tunes can be heard here.')] : []),
      ...(canListen && !ready ? [el('p', {}, 'Connect your keyboard with a USB data cable and turn it on.'),
        el('div.row', {}, button('Connect keyboard', async () => {
          try { await connect(); draw(connected().length ? '' : 'No keyboard found yet. Check the cable and that the keyboard is on.') }
          catch { draw('The browser refused access to the keyboard. Allow MIDI devices for this site in the browser settings.') }
        }))] : []),
      ...saved.map((tune) => el('div.tune', {}, el('strong', {}, tune.name), el('div.row', {},
        ready && button('Check me', () => listen(tune), '.main'),
        button('Hear it', (event) => {
          if (stopSound) return stopSound()
          const { target } = event
          target.textContent = 'Stop'
          stopSound = hear(tune.notes, () => { target.textContent = 'Hear it'; stopSound = undefined })
        }),
        button('Remove', () => { if (confirm(`Remove “${tune.name}”?`)) { save(removeTune(state, tune.id)); draw() } }, '.plain')))),
      ...(ready ? [el('div.tune', {}, el('label', { for: 'tune-name' }, 'Teach the app a piece: play it once, slowly and correctly.'), name,
        el('div.row', {}, button('Start teaching', () => {
          const title = name.value.trim()
          if (!title) { name.focus(); return }
          listen(undefined, title)
        })))] : []),
    )
  }
  /** Listens until Done. What was played is forgotten once it has been compared. */
  const listen = (tune, title) => {
    busy = true
    stopKeys?.()
    let notes = [], mine = keyboard()
    const live = el('p.live', { 'aria-hidden': 'true' }, 'Play when you are ready')
    const stop = onNote((ms, pitch) => {
      notes.push([ms, pitch])
      if (sizeFor(pitch, size) !== size) { setSize(sizeFor(pitch, size)); const wider = keyboard(); mine.replaceWith(wider); mine = wider }
      mine.strike(pitch)
      live.textContent = notes.slice(-6).map((n) => noteName(n[1])).join('  '); done.disabled = false })
    cleanup.push(stop)
    const finish = () => {
      stop()
      if (!tune) {
        const start = notes[0][0]
        save(saveTune(state, crypto.randomUUID(), { name: title, lesson: lesson.id, notes: notes.map(([ms, pitch]) => [Math.round(ms - start), pitch]) }))
        return draw(`Saved “${title}” with ${notes.length} notes.`)
      }
      result(tune, check(tune.notes, notes, SIZES[size]))
      notes = []
    }
    const done = button('Done', finish, '.main')
    done.disabled = true
    box.replaceChildren(el('strong', {}, tune?.name ?? title), mine, live, el('div.row', {}, done, button('Cancel', () => { stop(); draw() })))
    done.focus()
  }
  const result = (tune, { marks, right, total, clean, octaves }) => {
    const words = {
      right: (m) => [noteName(m.want), ''], missed: (m) => [`${noteName(m.want)} missed`, '.off'],
      wrong: (m) => [`${noteName(m.got)} instead of ${noteName(m.want)}`, '.off'], extra: (m) => [`extra ${noteName(m.got)}`, '.off'],
    }
    box.replaceChildren(...[el('strong', {}, tune.name),
      el('p.live', { role: 'status' }, clean ? 'Every note right' : `${right} of ${total} notes right`),
      octaves !== 0 && el('p', {}, `You played it ${Math.abs(octaves) === 1 ? 'one octave' : 'two octaves'} ${octaves > 0 ? 'higher' : 'lower'} than it was taught. That is counted as right.`),
      el('ol.marks', {}, marks.map((mark) => { const [text, kind] = words[mark.is](mark); return el('li' + kind, {}, text) })),
      el('p.muted', {}, 'Notes only. Speed and rhythm are not checked.'),
      el('div.row', {}, button('Again', () => listen(tune), '.main'), button('Close', () => draw()))].filter(Boolean))
  }
  cleanup.push(onChange(() => { if (!busy) draw() }))
  draw()
  return box
}

let cloud
function settings(message = '') {
  const attempt = (work) => async () => {
    for (const b of main.querySelectorAll('button')) b.disabled = true
    try { settings((await work()) ?? '') } catch (error) {
      console.error(error)
      settings(/popup-(closed|cancelled)|cancelled-popup/.test(error.code ?? '') ? 'Sign-in was closed.' : 'That did not work. Nothing on this device was changed. Check your connection and try again.')
    }
  }
  const sync = !firebaseConfig ? [el('p', {}, 'Sync is not set up in this copy of the app yet. Until then, move your progress with a file.')]
    : !cloud ? [el('p', {}, 'Optional. Google is only contacted after you turn it on, and nothing is sent until you tap Sync now.'),
        el('div.row', {}, button('Turn on sync', attempt(async () => { cloud = await import('./sync.js') }), '.main'))]
    : !cloud.who() ? [el('div.row', {}, button('Sign in with Google', attempt(async () => { await cloud.signIn() }), '.main'))]
    : [el('p', {}, `Signed in as ${cloud.who()}.`), el('div.row', {},
        button('Sync now', attempt(async () => { save(merge(await cloud.syncNow(() => state), state)); return 'This device and your account now match.' }), '.main'),
        button('Sign out', attempt(async () => { await cloud.leave() })),
        button('Erase the synced copy', attempt(async () => {
          if (!confirm('Erase the copy in your account? This device keeps its progress.')) return
          await cloud.eraseCloud(); return 'The synced copy is erased.'
        }), '.plain'))]
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    try { save(merge(state, read(await file.files[0].text()))); settings('Progress from the file was added.') } catch { settings('That file is not from Runjhun. Nothing was changed.') }
  } })
  paint(el('h1', {}, 'Settings'), el('p', { role: 'status' }, message),
    el('h2', {}, 'Colors'), el('div.row.choice', {}, [['auto', 'Same as device'], ['light', 'Light'], ['dark', 'Dark']].map(([id, text]) =>
      el('button', { type: 'button', 'data-choice': id, onclick: () => setTheme(id) }, text))),
    el('h2', {}, 'Your keyboard'), el('p', {}, 'How many keys it has. Notes that a smaller one lacks are checked in the nearest octave.'),
      el('div.row.choice', {}, Object.keys(SIZES).map((keys) => el('button', { type: 'button', 'aria-pressed': String(Number(keys) === size), onclick: ({ target }) => {
        setSize(keys)
        for (const b of target.parentNode.children) b.setAttribute('aria-pressed', String(b === target))
      } }, keys))),
    el('h2', {}, 'Sync'), sync,
    el('h2', {}, 'Move with a file'), el('p', {}, 'Save your progress and open it on another device. The newest of each lesson is kept.'),
    el('div.row', {}, button('Save a file', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }))
      el('a', { href: url, download: 'runjhun.json' }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    }), button('Open a file', () => file.click()), file),
    el('h2', {}, 'What is kept'),
    el('p', {}, 'For each lesson: the step you reached and the day it comes back. For each tune: the notes you taught. Each has the time it last changed, so two devices can be matched. There is no practice history, and what you play in a check is forgotten.'),
    el('div.row', {}, button('Erase this device', () => {
      if (confirm('Erase all progress and tunes on this device?')) { save(empty()); settings('This device is empty.') }
    })),
    el('p.muted', {}, 'For use beside your own copy of Alfred’s Basic Adult All-in-One Course, Book 1. Not connected with the publisher or the video teacher.'),
  )
  drawTheme()
}

function show(top = true) {
  cleanup.forEach((stop) => stop())
  cleanup = []
  busy = false
  const [, page, number] = location.hash.split('/')
  const lesson = page === 'lesson' && lessons[number - 1]
  if (lesson) lessonPage(lesson)
  else if (page === 'settings') settings()
  else home()
  document.title = `${main.querySelector('h1').textContent} · Runjhun`
  if (top) scrollTo(0, 0)
}
addEventListener('hashchange', () => { show(); main.focus({ preventScroll: true }) })
// The day may have changed while the app was in the background.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy && !main.contains(document.activeElement) && !location.hash.includes('settings')) show(false) })
show()
drawTheme()

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
