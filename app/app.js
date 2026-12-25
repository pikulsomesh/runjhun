import { dueLessons, empty, isLearned, merge, nextLesson, read, review, setStep, SIZES, STEPS, today } from './core.js'
import { firebaseConfig } from './config.js'
import { lessons } from './lessons.js'
import { stopMic } from './midi.js'
import { EXERCISES, practicePage } from './practice.js'
import { tunes } from './tunes.js'
import { button, el, keys, onDevice, setKeys } from './ui.js'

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
  try { state = event.newValue ? read(event.newValue) : empty(); if (!app.busy) show() } catch { /* keeps what is here */ }
})

// The colors belong to the device, so they are not part of what syncs.
const night = matchMedia('(prefers-color-scheme: dark)'), themeButton = document.getElementById('theme')
const theme = () => document.documentElement.dataset.theme || 'auto'
const isDark = () => theme() === 'dark' || (theme() === 'auto' && night.matches)
function setTheme(choice) {
  document.documentElement.dataset.theme = choice
  onDevice.set('theme', choice)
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

/** What a page may use of the app. */
const app = { get state() { return state }, save, busy: false, leaving: (...stops) => cleanup.push(...stops) }
let cleanup = []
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
    el('h2', {}, 'Practice'), el('div.row', {}, EXERCISES.map(([id, name]) => el('a.button', { href: `#/practice/${id}` }, name))),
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
    ), el('div', {}, el('h2', {}, 'Check my notes'), tunes(lesson, app),
    el('div.row', {}, lesson.number > 1 && el('a.button', { href: `#/lesson/${lesson.number - 1}` }, 'Previous'),
      lesson.number < lessons.length && el('a.button', { href: `#/lesson/${lesson.number + 1}` }, 'Next')))),
  )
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
      el('div.row.choice', {}, Object.keys(SIZES).map((count) => el('button', { type: 'button', 'aria-pressed': String(Number(count) === keys()), onclick: ({ target }) => {
        setKeys(count)
        for (const b of target.parentNode.children) b.setAttribute('aria-pressed', String(b === target))
      } }, count))),
    el('h2', {}, 'Sync'), sync,
    el('h2', {}, 'Move with a file'), el('p', {}, 'Save your progress and open it on another device. The newest of each lesson is kept.'),
    el('div.row', {}, button('Save a file', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }))
      el('a', { href: url, download: 'runjhun.json' }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    }), button('Open a file', () => file.click()), file),
    el('h2', {}, 'What is kept'),
    el('p', {}, 'For each lesson: the step you reached and the day it comes back. For each tune: the notes you taught. Each has the time it last changed, so two devices can be matched. There is no practice history. What you play is forgotten once it has been compared, and sound from the microphone never leaves this device.'),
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
  app.busy = false
  const [, page, number] = location.hash.split('/')
  const lesson = page === 'lesson' && lessons[number - 1]
  if (lesson) lessonPage(lesson)
  else if (page === 'settings') settings()
  else if (page === 'practice') paint(practicePage(number, app))
  else home()
  document.title = `${main.querySelector('h1').textContent} · Runjhun`
  if (top) scrollTo(0, 0)
}
addEventListener('hashchange', () => { stopMic(); show(); main.focus({ preventScroll: true }) })
// The day may have changed while the app was in the background.
document.addEventListener('visibilitychange', () => { if (document.hidden) stopMic(); else if (!app.busy && !main.contains(document.activeElement) && !/settings|practice/.test(location.hash)) show(false) })
show()
drawTheme()

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
