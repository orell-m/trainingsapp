import type { TimerSound } from './settings'
import { useStore } from './store'

// Ton am Ende der Pause, ohne Dateien direkt im Browser erzeugt.
// iOS erlaubt Audio nur nach einer Nutzeraktion, daher wird der AudioContext
// beim Abhaken eines Sets «entsperrt».
let audioCtx: AudioContext | null = null
let output: AudioNode | null = null

/** Gemeinsamer Ausgang mit Kompressor, damit mehrere Teiltöne bei hoher Lautstärke nicht übersteuern. */
function getOutput(ctx: AudioContext): AudioNode {
  if (!output) {
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.knee.value = 12
    comp.ratio.value = 8
    comp.attack.value = 0.003
    comp.release.value = 0.25
    comp.connect(ctx.destination)
    output = comp
  }
  return output
}

export function unlockAudio() {
  try {
    audioCtx ??= new AudioContext()
    if (audioCtx.state === 'suspended') void audioCtx.resume()
  } catch {
    /* kein Audio verfügbar */
  }
}

/** Abstand zwischen zwei Wiederholungen des Signals in Sekunden. */
const REPEAT_GAP = 1.2

/** Ein Ton: Frequenz in Hz, Beginn und Dauer in Sekunden, Anteil an der Lautstärke. */
interface Note {
  freq: number
  at: number
  length: number
  level?: number
  wave?: OscillatorType
}

const SOUNDS: Record<Exclude<TimerSound, 'off'>, Note[]> = {
  beeps: [0, 0.25, 0.5].map((at) => ({ freq: 880, at, length: 0.18 })),
  // Grundton mit zwei leisen Obertönen, lang ausklingend.
  gong: [
    { freq: 392, at: 0, length: 1.8 },
    { freq: 784, at: 0, length: 1.2, level: 0.4 },
    { freq: 1175, at: 0, length: 0.6, level: 0.2 },
  ],
  // Helle Teiltöne (1.5–3 kHz) mit kurzem Anschlag, setzen sich gegen Musik besser durch.
  bell: [
    { freq: 1568, at: 0, length: 1, level: 1 },
    { freq: 2093, at: 0, length: 0.8, level: 0.6 },
    { freq: 2794, at: 0, length: 0.5, level: 0.35 },
  ],
  alarm: [0, 1, 2, 3, 4, 5].map((i) => ({ freq: i % 2 ? 1175 : 880, at: i * 0.16, length: 0.14, level: 0.6, wave: 'square' })),
}

type AudioSessionType = 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record'

declare global {
  interface Navigator {
    /** Audio Session API (Safari ab iOS 16.4); fehlt in älteren Browsern und in den TypeScript-Typen. */
    audioSession?: { type: AudioSessionType }
  }
}

let restoreTimer: ReturnType<typeof setTimeout> | undefined
let previousSession: AudioSessionType | undefined

/** Stellt andere Audioquellen (Musik) für die Dauer des Tons leiser; danach wird der alte Wert wiederhergestellt. */
function duckOthers(seconds: number) {
  try {
    const session = navigator.audioSession
    if (!session) return
    if (restoreTimer === undefined) previousSession = session.type
    else clearTimeout(restoreTimer)
    session.type = 'transient'
    restoreTimer = setTimeout(() => {
      restoreTimer = undefined
      try {
        if (previousSession) session.type = previousSession
      } catch {
        /* nicht unterstützt */
      }
    }, seconds * 1000 + 300)
  } catch {
    /* nicht unterstützt */
  }
}

/** Spielt den Ton und liefert die Dauer in Sekunden (0, wenn nichts gespielt wird). */
export function playSound(sound: TimerSound, volume: number, duck = false, repeat = 1): number {
  if (!audioCtx || sound === 'off' || volume <= 0) return 0
  const length = Math.max(...SOUNDS[sound].map((n) => n.at + n.length + 0.02))
  const duration = length + (repeat - 1) * REPEAT_GAP
  if (duck) duckOthers(duration)
  const ctx = audioCtx
  if (ctx.state === 'suspended') void ctx.resume()
  const out = getOutput(ctx)
  for (let r = 0; r < repeat; r++)
    for (const n of SOUNDS[sound]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = ctx.currentTime + r * REPEAT_GAP + n.at
      osc.type = n.wave ?? 'sine'
      osc.frequency.value = n.freq
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.linearRampToValueAtTime(volume * 0.9 * (n.level ?? 1), start + 0.005)
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.length)
      osc.connect(gain).connect(out)
      osc.start(start)
      osc.stop(start + n.length + 0.02)
    }
  return duration
}

/** Signal am Pausenende gemäss den Einstellungen. */
export function restSignal() {
  const { sound, volume, vibrate, duckMusic, repeat } = useStore.getState().settings
  playSound(sound, volume, duckMusic, repeat)
  if (vibrate) navigator.vibrate?.([200, 100, 200])
}

/** Kurzer Ton (einmal, ohne Vibration), z. B. wenn man eine verpasste Pause bemerkt. */
export function shortSignal() {
  const { sound, volume, duckMusic } = useStore.getState().settings
  playSound(sound, volume, duckMusic, 1)
}
