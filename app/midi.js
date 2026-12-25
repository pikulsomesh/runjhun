// What is played, from the USB cable or the microphone. Nothing here saves anything, and no sound leaves the device.
import { pitchIn, striker } from './core.js'

export const canListen = 'requestMIDIAccess' in navigator
let access
const ears = new Set(), watchers = new Set()

export const connected = () => (access ? [...access.inputs.values()].filter((p) => p.state === 'connected').map((p) => p.name) : [])
const emit = (ms, pitch) => ears.forEach((ear) => ear(ms, pitch))
export const onNote = (ear) => (ears.add(ear), () => ears.delete(ear))
export const onChange = (watcher) => (watchers.add(watcher), () => watchers.delete(watcher))

function attach() {
  for (const port of access.inputs.values()) {
    port.onmidimessage = ({ data: [status, pitch, force], timeStamp }) => {
      if ((status & 0xf0) === 0x90 && force > 0) emit(timeStamp, pitch)
    }
  }
  watchers.forEach((watcher) => watcher())
}

export async function connect() {
  if (!access) {
    access = await navigator.requestMIDIAccess()
    access.onstatechange = attach
  }
  attach()
}

let sound, quietUntil = 0
/** The one place where sound is made. Call it from a tap, or the browser keeps it silent. */
export function speaker() {
  sound ??= new AudioContext()
  void sound.resume()
  return sound
}

let mic
export const micOn = () => Boolean(mic)
export async function startMic() {
  if (mic) return
  const context = speaker()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  const input = context.createMediaStreamSource(stream), look = context.createAnalyser()
  look.fftSize = 4096
  input.connect(look)
  const whole = new Float32Array(4096), half = new Float32Array(2048), hear = striker()
  const timer = setInterval(() => {
    const now = performance.now()
    if (now < quietUntil) return
    look.getFloatTimeDomainData(whole)
    let power = 0
    for (let i = 0; i < 2048; i++) { half[i] = (whole[2 * i] + whole[2 * i + 1]) / 2; power += half[i] ** 2 }
    const note = hear(now, pitchIn(half, context.sampleRate / 2), Math.sqrt(power / 2048))
    if (note) emit(...note)
  }, 25)
  mic = () => { clearInterval(timer); input.disconnect(); stream.getTracks().forEach((track) => track.stop()) }
  watchers.forEach((watcher) => watcher())
}
export function stopMic() {
  if (!mic) return
  mic()
  mic = undefined
  watchers.forEach((watcher) => watcher())
}

/** Plays notes with a plain tone, and tells `strike` about each as it sounds. Returns a way to stop. */
export function hear(notes, done = () => {}, { speed = 1, strike = () => {} } = {}) {
  const context = speaker(), out = context.createGain()
  out.gain.value = 0.25
  out.connect(context.destination)
  const start = context.currentTime + 0.1, timers = []
  for (const [ms, pitch] of notes) {
    const tone = context.createOscillator(), level = context.createGain(), at = start + ms / speed / 1000
    tone.type = 'triangle'
    tone.frequency.value = 440 * 2 ** ((pitch - 69) / 12)
    level.gain.setValueAtTime(0, at)
    level.gain.linearRampToValueAtTime(0.8, at + 0.01)
    level.gain.exponentialRampToValueAtTime(0.001, at + 1.2)
    tone.connect(level).connect(out)
    tone.start(at)
    tone.stop(at + 1.25)
    timers.push(setTimeout(() => strike(pitch), ms / speed + 100))
  }
  const length = (notes.at(-1)?.[0] ?? 0) / speed + 1400
  // The microphone should not take the app's own sound for playing.
  quietUntil = performance.now() + length
  timers.push(setTimeout(done, length))
  return () => { timers.forEach(clearTimeout); out.disconnect(); quietUntil = 0; done() }
}

let click
export const clicking = () => Boolean(click)
/** A steady click. The first of each measure is higher. */
export function startClick(tempo, beats, seen = () => {}) {
  stopClick()
  const context = speaker(), gap = 60 / tempo
  let next = context.currentTime + 0.15, count = 0
  const timers = new Set()
  const ahead = () => {
    while (next < context.currentTime + 0.2) {
      const tone = context.createOscillator(), level = context.createGain(), beat = count++ % beats
      tone.frequency.value = beat ? 1500 : 2100
      level.gain.setValueAtTime(0.3, next)
      level.gain.exponentialRampToValueAtTime(0.001, next + 0.04)
      tone.connect(level).connect(context.destination)
      tone.start(next)
      tone.stop(next + 0.05)
      const timer = setTimeout(() => { timers.delete(timer); seen(beat) }, (next - context.currentTime) * 1000)
      timers.add(timer)
      next += gap
    }
  }
  ahead()
  const timer = setInterval(ahead, 50)
  click = () => { clearInterval(timer); timers.forEach(clearTimeout) }
}
export function stopClick() { click?.(); click = undefined }
