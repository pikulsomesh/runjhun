// The small pieces that every page is built from.
import { noteName, SIZES, sizeFor } from './core.js'
import { canListen, connect, connected, micOn, onChange, startMic, stopMic } from './midi.js'

/** Builds an element. Text is always set as text, never as HTML. */
export function el(tag, props = {}, ...children) {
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
export const button = (text, onclick, kind = '') => el('button' + kind, { type: 'button', onclick }, text)

/** Things that belong to this device and do not sync. */
export const onDevice = {
  get(key, otherwise) { try { return localStorage.getItem(`runjhun-${key}`) ?? otherwise } catch { return otherwise } },
  set(key, value) { try { localStorage.setItem(`runjhun-${key}`, String(value)) } catch { /* holds until the app is closed */ } },
}

let size = Number(onDevice.get('keys', 61))
if (!SIZES[size]) size = 61
export const keys = () => size
export const setKeys = (count) => { size = Number(count); onDevice.set('keys', size) }
/** Grows the keyboard when a key is struck that it would not have. Says whether it did. */
export const grow = (pitch) => { const need = sizeFor(pitch, size); if (need === size) return false; setKeys(need); return true }

const isBlack = (pitch) => [1, 3, 6, 8, 10].includes(pitch % 12)
/** A picture of the keyboard in use, or of the part around some notes. With `tap`, its keys can be played. */
export function keyboard({ around, tap } = {}) {
  let [low, high] = SIZES[size]
  if (around) {
    low = Math.max(low, Math.min(...around) - (Math.min(...around) % 12))
    high = Math.min(high, Math.max(...around) + 11 - (Math.max(...around) % 12))
  }
  const all = Array.from({ length: high - low + 1 }, (_, i) => low + i), white = all.filter((p) => !isBlack(p)), found = new Map()
  const key = (pitch, kind) => {
    const node = tap ? el('button' + kind, { type: 'button', 'aria-label': noteName(pitch), onpointerdown: () => tap(pitch), onclick: (e) => { if (!e.detail) tap(pitch) } }) : el('i' + kind)
    if (pitch === 60) node.classList.add('middle')
    found.set(pitch, node)
    return node
  }
  const node = el('div.keys.mine' + (tap ? '.tap' : ''), tap ? { role: 'group', 'aria-label': 'Keyboard' } : { role: 'img', 'aria-label': `Your ${size} keys, with middle C marked` },
    white.map((pitch) => key(pitch, '')),
    all.filter(isBlack).map((pitch) => {
      const black = key(pitch, '.bk')
      black.style.left = `${((white.filter((w) => w < pitch).length - 0.31) / white.length) * 100}%`
      black.style.width = `${62 / white.length}%`
      return black
    }))
  node.strike = (pitch, ms = 350) => {
    const struck = found.get(pitch)
    if (!struck) return
    struck.classList.add('lit')
    clearTimeout(struck.timer)
    struck.timer = setTimeout(() => struck.classList.remove('lit'), ms)
  }
  node.want = (pitches = []) => { for (const [pitch, k] of found) k.classList.toggle('want', pitches.includes(pitch)) }
  return node
}

/** The ways to play into the app: the cable where the browser allows it, and the microphone. */
export function sources(note = '') {
  const box = el('div')
  const draw = (message = '') => {
    const wired = connected()
    const attempt = (work, failed) => async () => { try { await work(); draw(wired.length || connected().length || micOn() ? '' : 'No keyboard found yet. Check that the cable carries data and that the keyboard is on.') } catch { draw(failed) } }
    box.replaceChildren(
      el('p', { role: 'status' }, message || (wired.length ? `Listening to ${wired.join(', ')}.` : micOn() ? 'Listening through the microphone. Play one note at a time.' : note)),
      ...(wired.length ? [] : [el('div.row', {},
        canListen && button('Connect keyboard', attempt(connect, 'The browser refused access to the keyboard. Allow MIDI devices for this site in the browser settings.'), micOn() ? '' : '.main'),
        micOn() ? button('Stop microphone', () => stopMic()) : button('Use microphone', attempt(startMic, 'The browser refused the microphone. Allow it for this site in the browser settings.')))]),
    )
  }
  box.stop = onChange(() => draw())
  draw()
  return box
}
