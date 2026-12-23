import type { TimerSound } from './settings'
import { useStore } from './store'

// Ton am Ende der Pause, ohne Dateien direkt im Browser erzeugt.
// iOS erlaubt Audio nur nach einer Nutzeraktion, daher wird der AudioContext
// beim Abhaken eines Sets «entsperrt».
// Stumm-Modus auf dem iPhone: WebKit legt 'auto', 'ambient' und 'transient' in die Kategorie «Ambient»,
// die stumm bleibt. Hörbar ist nur 'playback', und das hält fremde Musik an. Deshalb gilt 'playback'
// (Einstellung ringInSilent) nur für die Dauer des Signals, nie während der Pause.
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
    // Immer aufrufen: Nur ein resume() in der Nutzeraktion erlaubt spätere ohne sie (z. B. am Pausenende).
    void audioCtx.resume().catch(() => {})
  } catch {
    /* kein Audio verfügbar */
  }
}

/** Läuft gerade eine Pause: Jede Berührung darf einen unterbrochenen Ton wieder in Gang bringen. */
export function recoverAudio() {
  if (audioCtx?.state !== 'running') unlockAudio()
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

/** Setzt den Typ der Audiositzung; false, wenn der Browser das nicht kann. */
function setSessionType(type: AudioSessionType): boolean {
  try {
    if (!navigator.audioSession) return false
    navigator.audioSession.type = type
    return true
  } catch {
    return false
  }
}

/** Nummer des jüngsten Signals: Nur dieses räumt am Ende auf, auch wenn sich Signale überlappen. */
let lastSignal = 0
/** Die Audiositzung steht gerade auf 'playback'. */
let loud = false

/**
 * Stellt auf 'playback'. WebKit setzt die Kategorie zwar sofort, der Ton wird trotzdem angehalten und neu
 * gestartet, damit die Ausgabe sicher unter der neuen Kategorie beginnt.
 */
async function makeLoud(ctx: AudioContext, signal: number): Promise<boolean> {
  if (!navigator.audioSession) return true
  if (!loud) {
    await settle(ctx.suspend())
    // Inzwischen läuft ein neueres Signal, das sich um alles kümmert.
    if (signal !== lastSignal) return false
    loud = setSessionType('playback')
  }
  return ensureRunning(ctx)
}

/**
 * Gibt die Audioausgabe nach einem lauten Signal frei, damit fremde Musik weiterlaufen kann und das nächste
 * Abhaken sie nicht wieder unterbricht.
 */
async function release(ctx: AudioContext, signal: number) {
  if (!loud) return
  await settle(ctx.suspend())
  if (signal !== lastSignal) return
  // Zuerst den Typ: Solange 'playback' vorgegeben ist, deaktiviert WebKit die Sitzung nicht.
  setSessionType('auto')
  loud = false
  // Läuft schon die nächste Pause, braucht sie diesen (freigeschalteten) Kontext noch.
  if (useStore.getState().rest) return
  if (ctx === audioCtx) {
    audioCtx = null
    output = null
  }
  void ctx.close().catch(() => {})
}

/** Spielt den Ton. Läuft die Audioausgabe nicht an, passiert nichts (nichts wird für später eingeplant). */
export async function playSound(sound: TimerSound, volume: number, ringInSilent = false, repeat = 1): Promise<void> {
  const ctx = audioCtx
  if (!ctx || sound === 'off' || volume <= 0) return
  const length = Math.max(...SOUNDS[sound].map((n) => n.at + n.length + 0.02))
  const duration = length + (repeat - 1) * REPEAT_GAP
  const signal = ++lastSignal
  playingUntil = Date.now() + duration * 1000 + 1500
  try {
    // Erst prüfen, ob überhaupt etwas zu hören sein wird: sonst die Musik nicht anhalten.
    if (!(await ensureRunning(ctx))) return
    if (ringInSilent && !(await makeLoud(ctx, signal))) return
    if (ctx !== audioCtx) return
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
    playingUntil = Date.now() + duration * 1000 + 500
    await sleep(duration * 1000 + 300)
  } finally {
    if (signal === lastSignal) await release(ctx, signal)
  }
}

/** Signal am Pausenende gemäss den Einstellungen. */
export function restSignal() {
  const { sound, volume, vibrate, ringInSilent, repeat } = useStore.getState().settings
  void playSound(sound, volume, ringInSilent, repeat).catch(() => {})
  if (vibrate) navigator.vibrate?.([200, 100, 200])
}

/** Kurzer Ton (einmal, ohne Vibration), z. B. wenn man eine verpasste Pause bemerkt. */
export function shortSignal() {
  const { sound, volume, ringInSilent } = useStore.getState().settings
  void playSound(sound, volume, ringInSilent, 1).catch(() => {})
}
