// The metronome: a tempo, the beats in a measure, and a light for each beat.
import { clicking, startClick, stopClick } from './midi.js'
import { button, el, onDevice } from './ui.js'

export const tempo = () => Math.min(160, Math.max(40, Number(onDevice.get('tempo', 60)) || 60))
const beats = () => Math.min(4, Math.max(2, Number(onDevice.get('beats', 4)) || 4))

export function metronome(changed = () => {}) {
  const lights = el('div.beats', { 'aria-hidden': 'true' }), speed = el('strong', { role: 'status' })
  const start = button('Start click', () => { if (clicking()) stopClick(); else begin(); draw(); changed() })
  const begin = () => startClick(tempo(), beats(), (beat) => [...lights.children].forEach((light, i) => light.classList.toggle('on', i === beat)))
  const change = (key, value) => () => { onDevice.set(key, value()); if (clicking()) begin(); draw(); changed() }
  const measure = [2, 3, 4].map((n) => button(String(n), change('beats', () => n)))
  const draw = () => {
    speed.textContent = `${tempo()} beats a minute`
    start.textContent = clicking() ? 'Stop click' : 'Start click'
    measure.forEach((b, i) => { b.setAttribute('aria-pressed', String(i + 2 === beats())); b.setAttribute('aria-label', `${i + 2} beats in a measure`) })
    if (lights.children.length !== beats()) lights.replaceChildren(...Array.from({ length: beats() }, () => el('i')))
    if (!clicking()) for (const light of lights.children) light.classList.remove('on')
  }
  draw()
  return el('div.click', {}, lights, el('div.row', {}, el('button', { type: 'button', 'aria-label': 'Slower', onclick: change('tempo', () => Math.max(40, tempo() - 4)) }, '−'), speed,
    el('button', { type: 'button', 'aria-label': 'Faster', onclick: change('tempo', () => Math.min(160, tempo() + 4)) }, '+')),
  el('div.row', {}, start, el('div.row.choice.small', { role: 'group', 'aria-label': 'Beats in a measure' }, measure)))
}
