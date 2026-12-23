import type { TimerSound } from './settings'
import { useStore } from './store'

// Ton am Ende der Pause, ohne Dateien direkt im Browser erzeugt.
// iOS erlaubt Audio nur nach einer Nutzeraktion, daher wird der AudioContext
// beim Abhaken eines Sets «entsperrt».
// Grenze auf dem iPhone: Im Stumm-Modus ist nichts zu hören. WebKit legt 'auto', 'ambient' und
// 'transient' in die Kategorie «Ambient»; der einzige hörbare Typ ('playback') hält fremde Musik an.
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

/** Bis zu diesem Zeitpunkt (ms) läuft noch ein Ton. */
let playingUntil = 0

/**
 * In einer Nutzeraktion aufrufen. Nimmt jedes Mal einen neuen AudioContext: Nach Unterbrüchen durch andere
 * Apps bleibt ein alter auf iOS oft 'interrupted' oder meldet 'running' und ist trotzdem stumm.
 */
export function unlockAudio() {
  try {
    if (!audioCtx || Date.now() > playingUntil) {
      void audioCtx?.close().catch(() => {})
      output = null
      audioCtx = new AudioContext()
    }
    if (audioCtx.state !== 'running') void audioCtx.resume().catch(() => {})
  } catch {
    /* kein Audio verfügbar */
  }
}

/** Läuft gerade eine Pause: Jede Berührung darf einen unterbrochenen Ton wieder in Gang bringen. */
export function recoverAudio() {
  if (audioCtx && audioCtx.state !== 'running') unlockAudio()
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** resume() bleibt bei einem unterbrochenen Kontext offen, deshalb höchstens kurz warten. */
const settle = (p: Promise<void>) => Promise.race([p.catch(() => {}), sleep(400)])

/** Prüft, ob die Audio-Uhr wirklich läuft, und versucht sonst einmal suspend() und resume(). */
async function ensureRunning(ctx: AudioContext): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await settle(ctx.suspend())
    if (attempt || ctx.state !== 'running') await settle(ctx.resume())
    const before = ctx.currentTime
    await sleep(100)
    if (ctx.state === 'running' && ctx.currentTime > before) return true
  }
  return false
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

/** Spielt den Ton. Läuft die Audioausgabe nicht an, passiert nichts (nichts wird für später eingeplant). */
export async function playSound(sound: TimerSound, volume: number, duck = false, repeat = 1): Promise<void> {
  const ctx = audioCtx
  if (!ctx || sound === 'off' || volume <= 0) return
  const length = Math.max(...SOUNDS[sound].map((n) => n.at + n.length + 0.02))
  const duration = length + (repeat - 1) * REPEAT_GAP
  playingUntil = Date.now() + duration * 1000 + 500
  if (duck) duckOthers(duration)
  if (!(await ensureRunning(ctx)) || ctx !== audioCtx) return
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
}

/** Signal am Pausenende gemäss den Einstellungen. */
export function restSignal() {
  const { sound, volume, vibrate, duckMusic, repeat } = useStore.getState().settings
  void playSound(sound, volume, duckMusic, repeat)
  if (vibrate) navigator.vibrate?.([200, 100, 200])
}

/** Kurzer Ton (einmal, ohne Vibration), z. B. wenn man eine verpasste Pause bemerkt. */
export function shortSignal() {
  const { sound, volume, duckMusic } = useStore.getState().settings
  void playSound(sound, volume, duckMusic, 1)
}
