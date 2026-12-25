// The keyboard on the USB cable. Notes are only held in memory; nothing here saves anything.
export const canListen = 'requestMIDIAccess' in navigator
let access
const ears = new Set(), watchers = new Set()

export const connected = () => (access ? [...access.inputs.values()].filter((p) => p.state === 'connected').map((p) => p.name) : [])
export const onNote = (ear) => (ears.add(ear), () => ears.delete(ear))
export const onChange = (watcher) => (watchers.add(watcher), () => watchers.delete(watcher))

function attach() {
  for (const port of access.inputs.values()) {
    port.onmidimessage = ({ data: [status, pitch, force], timeStamp }) => {
      if ((status & 0xf0) === 0x90 && force > 0) ears.forEach((ear) => ear(timeStamp, pitch))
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

let sound
/** Plays a saved tune with a plain tone. Returns a way to stop it. */
export function hear(notes, done) {
  sound ??= new AudioContext()
  void sound.resume()
  const out = sound.createGain()
  out.gain.value = 0.25
  out.connect(sound.destination)
  const start = sound.currentTime + 0.1
  for (const [ms, pitch] of notes) {
    const tone = sound.createOscillator(), level = sound.createGain(), at = start + ms / 1000
    tone.type = 'triangle'
    tone.frequency.value = 440 * 2 ** ((pitch - 69) / 12)
    level.gain.setValueAtTime(0, at)
    level.gain.linearRampToValueAtTime(0.8, at + 0.01)
    level.gain.exponentialRampToValueAtTime(0.001, at + 1.2)
    tone.connect(level).connect(out)
    tone.start(at)
    tone.stop(at + 1.25)
  }
  const timer = setTimeout(done, (notes.at(-1)?.[0] ?? 0) + 1400)
  return () => { clearTimeout(timer); out.disconnect(); done() }
}
