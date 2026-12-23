/*
 * The site's quiet sounds (prefs.sounds, Settings → General; installed once in
 * Root.jsx): one tiny soft tap when something is pressed, made here (`tapOf`),
 * and the lobby cat, which sometimes purrs when it's petted (a recording:
 * public/audio/ui, NOTICE), hardly louder. Only the futuristic look's shock
 * wave is loud (`blast`). Never more than one tap at a time, nothing while the
 * page is in the background.
 */

import { readPrefs } from './prefs.js'
import { BUTTONS } from './pressFeel.js'

const FILES = { purr: 'purr.mp3', blast: 'blast.mp3' }
/* How loud each one is at the highest volume. */
const LOUDNESS = { tap: 0.008, purr: 0.15, blast: 0.12 }
const PURR = { from: 0.5, length: 5.653628, stays: 1.6, chance: 0.6, fade: 1.2 } // the recording repeats itself after `length`, so looping there can't be heard
/* Their own sound, or none: the cat, the terminal's text. */
const SILENT = ':disabled, [aria-disabled="true"], .cat-hitbox'
const SWITCHES = '[role="switch"], input[type="checkbox"], input[type="radio"]'

/** 1–5 as a factor: what's heard grows evenly. */
export const gainOf = (volume) => (volume / 5) ** 2

/** The tap: a fingertip on something small, gone in 25 ms. Low or sinking in pitch it sounds like a ball, with a hard start like a click, any longer like a beep. */
const TAP_S = 0.025
export function tapOf(rate) {
  const samples = new Float32Array(Math.round(rate * TAP_S))
  return samples.map((_, index) => {
    const at = index / rate
    const swell = at < 0.002 ? (1 - Math.cos((Math.PI * at) / 0.002)) / 2 : 1
    const end = Math.min(1, (samples.length - 1 - index) / (rate * 0.008))
    // Two tones that don't fit together: no note to be heard.
    const body = Math.sin(2 * Math.PI * 950 * at) * Math.exp(-at / 0.003) + 0.4 * Math.sin(2 * Math.PI * 1630 * at) * Math.exp(-at / 0.002)
    return body * swell * end
  })
}

let audio = null
let resting = 0
const buffers = new Map()

/** Only ever after a click: browsers don't allow it earlier. */
function wake() {
  audio ??= new AudioContext({ latencyHint: 'interactive' })
  clearTimeout(resting)
  // An audio device kept open for nothing costs power.
  resting = setTimeout(() => (purring ? wake() : audio.suspend()), 8000)
  return audio.state === 'running' ? Promise.resolve() : audio.resume()
}
function load(name) {
  if (name === 'tap' && !buffers.has(name)) {
    const buffer = audio.createBuffer(1, Math.round(audio.sampleRate * TAP_S), audio.sampleRate)
    buffer.copyToChannel(tapOf(audio.sampleRate), 0)
    buffers.set(name, Promise.resolve(buffer))
  }
  if (!buffers.has(name)) {
    const loading = fetch(`/audio/ui/${FILES[name]}`)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.status))))
      .then((data) => audio.decodeAudioData(data))
    loading.catch(() => buffers.delete(name))
    buffers.set(name, loading)
  }
  return buffers.get(name)
}

async function play(name, { rate = 1, loop = null, from = 0 } = {}) {
  if (document.hidden || typeof AudioContext === 'undefined') return null
  const asked = performance.now()
  try {
    const awake = wake()
    const [buffer] = await Promise.all([load(name), awake])
    // Loaded too late to belong to what was pressed.
    if (!loop && performance.now() - asked > 250) return null
    const source = audio.createBufferSource()
    const gain = audio.createGain()
    source.buffer = buffer
    source.playbackRate.value = rate
    if (loop) Object.assign(source, { loop: true, loopStart: loop.from, loopEnd: loop.from + loop.length })
    const loud = LOUDNESS[name] * gainOf(readPrefs().sounds.volume)
    gain.gain.value = loop ? 0 : loud
    // What starts in the middle of a recording has to come up from nothing.
    if (loop) gain.gain.setTargetAtTime(loud, audio.currentTime, 0.3)
    // Nearly all of the purr is a rumble that small speakers can't play and headphones boom with: less of that.
    const rumble = loop && new BiquadFilterNode(audio, { type: 'highpass', frequency: 180 })
    ;(rumble ? source.connect(rumble) : source).connect(gain).connect(audio.destination)
    source.start(0, loop?.from ?? from)
    return { source, gain: gain.gain }
  } catch {
    return null // no audio here: silence is fine
  }
}
/* Never exactly the same twice, like a real thing. */
const about = (rate) => rate * (0.96 + Math.random() * 0.08)

/** The tap; also to hear the volume in Settings. */
export const uiSound = () => readPrefs().sounds.ui && play('tap', { rate: about(1) })

/* The shock wave's blast (lib/future.js, the owner's own sound): sudden and loud, so "Loud sounds" switches it off as well. */
const BLAST_FROM = 0.032 // its hit comes right after this
const blasts = () => {
  const { sounds, loudSounds } = readPrefs()
  return typeof AudioContext !== 'undefined' && sounds.ui && loudSounds !== false
}
export const loadBlast = () => blasts() && wake().then(() => load('blast')).catch(() => {})
export const blast = () => blasts() && play('blast', { from: BLAST_FROM })

let purring = null
/** Petted: sometimes (`now`: always) it starts to purr, goes on for as long as it's petted and slowly dies away. */
export function purr({ now = false } = {}) {
  if (!readPrefs().sounds.cat) return
  if (!purring) {
    if (!now && Math.random() > PURR.chance) return
    const own = (purring = {})
    play('purr', { rate: about(1), loop: PURR }).then((sound) => {
      // Loaded so late that the petting is over: not at all.
      if (purring !== own) sound?.source.stop()
      else if (sound) own.sound = sound
      else purring = null
    })
  }
  const own = purring
  clearTimeout(own.timer)
  own.timer = setTimeout(() => {
    purring = null
    if (!own.sound) return
    // Stopped only once nothing is left to hear; awake until then.
    wake()
    own.sound.gain.setTargetAtTime(0, audio.currentTime, PURR.fade)
    own.sound.source.stop(audio.currentTime + PURR.fade * 6)
  }, PURR.stays * 1000)
}

export function installSounds() {
  if (typeof AudioContext === 'undefined') return undefined
  const sound = (target) => {
    const field = target.closest?.('label')?.control
    const control = field?.matches(SWITCHES) ? field : target.closest?.(`${BUTTONS}, ${SWITCHES}`)
    if (!control || control.matches(SILENT)) return
    uiSound()
  }
  // The mouse is heard as it goes down; a finger may be scrolling, and keys only come as a click.
  let heard = false
  const onDown = (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    heard = true
    sound(event.target)
  }
  const onClick = (event) => {
    if (!event.isTrusted) return
    // A label's click comes a second time right away, for its field.
    setTimeout(() => (heard = false))
    if (heard) return
    heard = true
    sound(event.target)
  }
  document.addEventListener('pointerdown', onDown, { capture: true, passive: true })
  document.addEventListener('click', onClick, true)
  return () => {
    document.removeEventListener('pointerdown', onDown, { capture: true })
    document.removeEventListener('click', onClick, true)
  }
}
