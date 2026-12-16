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

export function playSound(sound: TimerSound, volume: number) {
  if (!audioCtx || sound === 'off' || volume <= 0) return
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
}

/** Signal am Pausenende gemäss den Einstellungen. */
export function restSignal() {
  const { sound, volume, vibrate } = useStore.getState().settings
  playSound(sound, volume)
  if (vibrate) navigator.vibrate?.([200, 100, 200])
}
