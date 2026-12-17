import type { TimerSound } from './settings'
import { useStore } from './store'

// Ton am Ende der Pause, ohne Dateien direkt im Browser erzeugt.
// iOS erlaubt Audio nur nach einer Nutzeraktion, daher wird der AudioContext
// beim Abhaken eines Sets «entsperrt».
let audioCtx: AudioContext | null = null

export function unlockAudio() {
  try {
    audioCtx ??= new AudioContext()
    if (audioCtx.state === 'suspended') void audioCtx.resume()
  } catch {
    /* kein Audio verfügbar */
  }
}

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
export function playSound(sound: TimerSound, volume: number, duck = false): number {
  if (!audioCtx || sound === 'off' || volume <= 0) return 0
  const duration = Math.max(...SOUNDS[sound].map((n) => n.at + n.length + 0.02))
  if (duck) duckOthers(duration)
  const ctx = audioCtx
  for (const n of SOUNDS[sound]) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const start = ctx.currentTime + n.at
    osc.type = n.wave ?? 'sine'
    osc.frequency.value = n.freq
    gain.gain.setValueAtTime(volume * 0.5 * (n.level ?? 1), start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + n.length)
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + n.length + 0.02)
  }
  return duration
}

/** Signal am Pausenende gemäss den Einstellungen. */
export function restSignal() {
  const { sound, volume, vibrate, duckMusic } = useStore.getState().settings
  playSound(sound, volume, duckMusic)
  if (vibrate) navigator.vibrate?.([200, 100, 200])
}
