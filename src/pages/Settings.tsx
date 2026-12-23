import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { exportAll, importFile } from '../backup'
import { NumInput } from '../components/NumInput'
import { Segmented } from '../components/Segmented'
import { exportCsv } from '../csv'
import { LANG, LOCALE, t } from '../i18n'
import { MAX_WARMUP_STEPS, type DietPhase, type Language, type TimerSound, type WarmupMethod, type WarmupStep } from '../settings'
import { restSignal, unlockAudio } from '../sound'
import { useStore } from '../store'
import { fmtNum } from '../utils'
import { fmtWarmup } from '../warmupLabel'
import { BAR_TYPES, barWeight, fromUnit, toUnit, warmupSchemes, warmupSets } from '../weights'

const METHODS: { value: WarmupMethod; label: string; hint: string }[] = [
  { value: 'standard', label: t('Standard'), hint: t('Ein bis drei Sätze, mit 40 bis 80 % des Arbeitsgewichts.') },
  { value: 'strength', label: t('Kraft'), hint: t('Vier kurze Sätze bis 90 %, für schwere Sätze mit wenigen Wiederholungen.') },
  { value: 'bar', label: t('Mit leerer Stange'), hint: t('Zuerst die leere Stange, dann 50, 70 und 85 %. Ohne Stange entfällt der erste Satz.') },
  { value: 'custom', label: t('Eigene'), hint: t('Du legst Prozent vom Arbeitsgewicht und Wiederholungen selbst fest. 0 % steht für die leere Stange.') },
]

const SOUNDS: { value: TimerSound; label: string }[] = [
  { value: 'beeps', label: t('Signal (drei Töne)') },
  { value: 'gong', label: t('Gong') },
  { value: 'bell', label: t('Glocke hell') },
  { value: 'alarm', label: t('Wecker') },
  { value: 'off', label: t('Kein Ton') },
]

const backupDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })

const PHASES: { value: DietPhase; label: string }[] = [
  { value: 'bulk', label: t('Aufbau (Bulk)') },
  { value: 'leanbulk', label: t('Leichter Aufbau') },
  { value: 'maintain', label: t('Erhalt') },
  { value: 'cut', label: t('Diät (Cut)') },
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="settings-title">{title}</h3>
      <div className="card settings-card">{children}</div>
    </section>
  )
}

export function SettingsPage() {
  const nav = useNavigate()
  const settings = useStore((s) => s.settings)
  const set = useStore((s) => s.setSettings)
  const lastBackupAt = useStore((s) => s.lastBackupAt)
  const fileInput = useRef<HTMLInputElement>(null)
  const { unit, bar, warmupMethod, customWarmup, sound, volume, vibrate, ringInSilent, repeat, weeklyReview } = settings
  const { phase, bodyWeight, bodyWeightAt, height, birthYear } = settings
  const [thisYear] = useState(() => new Date().getFullYear())

  // Beispiel für die Vorschau der Aufwärmsätze.
  const example = unit === 'kg' ? 100 : 225
  const exampleBar = BAR_TYPES.find((b) => b.id === bar) ?? BAR_TYPES[0]
  const method = METHODS.find((m) => m.value === warmupMethod) ?? METHODS[0]

  const setLanguage = (language: Language) => {
    if (language === LANG) return
    set({ language })
    // Die Sprache wird beim Start gelesen.
    location.reload()
  }

  const setStep = (i: number, patch: Partial<WarmupStep>) =>
    set({ customWarmup: customWarmup.map((s, j) => (j === i ? { ...s, ...patch } : s)) })

  return (
    <div className="page full">
      <header className="topbar">
        <button className="text-btn" onClick={() => nav('/profil')}>
          ‹ {t('Profil')}
        </button>
        <div className="topbar-title">{t('Einstellungen')}</div>
        <span className="topbar-spacer" />
      </header>

      <Section title={t('Persönliche Daten')}>
        <label className="settings-row">
          <span>{t('Phase')}</span>
          <select
            aria-label={t('Phase')}
            value={phase ?? ''}
            onChange={(e) => set({ phase: (e.target.value || null) as DietPhase | null })}
          >
            <option value="">{t('Keine Angabe')}</option>
            {PHASES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="settings-row">
          <span>
            {t('Körpergewicht')} ({unit})
            {bodyWeightAt && (
              <small className="settings-sub">{t('Stand: {date}', { date: backupDate.format(bodyWeightAt) })}</small>
            )}
          </span>
          <NumInput
            className="settings-num"
            decimal
            value={toUnit(bodyWeight, unit)}
            onChange={(v) => {
              // Ohne Prüfung speichern, sonst würde ein Zwischenstand beim Tippen («8» auf dem Weg zu «80») gelöscht;
              // unplausible Werte verwirft parseSettings beim nächsten Laden, der Coach ignoriert sie.
              const kg = fromUnit(v, unit)
              set({ bodyWeight: kg, bodyWeightAt: kg != null ? Date.now() : null })
            }}
          />
        </label>
        <label className="settings-row">
          <span>{t('Grösse (cm)')}</span>
          <NumInput
            className="settings-num"
            value={height}
            onChange={(v) => set({ height: v })}
          />
        </label>
        <label className="settings-row">
          <span>
            {t('Geburtsjahr')}
            {birthYear != null && birthYear >= 1900 && birthYear <= thisYear && <small className="settings-sub">{t('etwa {n} Jahre alt', { n: thisYear - birthYear })}</small>}
          </span>
          <NumInput
            className="settings-num"
            value={birthYear}
            onChange={(v) => set({ birthYear: v })}
          />
        </label>
        <p className="muted small">
          {t('Der Coach berücksichtigt diese Angaben bei seinen Vorschlägen. Sie bleiben auf diesem Gerät und gehören zur Sicherung.')}
        </p>
      </Section>

      <Section title={t('Darstellung')}>
        <Segmented
          label={t('Farbschema')}
          options={[
            { value: 'system', label: t('System') },
            { value: 'light', label: t('Hell') },
            { value: 'dark', label: t('Dunkel') },
          ]}
          value={settings.theme}
          onChange={(theme) => set({ theme })}
        />
      </Section>

      <Section title={t('Sprache')}>
        <Segmented
          label={t('Sprache')}
          options={[
            { value: 'de', label: 'Deutsch' },
            { value: 'en', label: 'English' },
          ]}
          value={settings.language}
          onChange={setLanguage}
        />
      </Section>

      <Section title={t('Einheiten')}>
        <span className="label">{t('Gewicht')}</span>
        <Segmented
          label={t('Gewicht')}
          options={[
            { value: 'kg', label: t('Kilogramm (kg)') },
            { value: 'lbs', label: t('Pfund (lbs)') },
          ]}
          value={unit}
          onChange={(u) => set({ unit: u })}
        />
        <span className="label">{t('Langhantelstange')}</span>
        <Segmented
          label={t('Langhantelstange')}
          options={BAR_TYPES.filter((b) => b.id === 'olympic' || b.id === 'women').map((b) => ({
            value: b.id as 'olympic' | 'women',
            label: `${barWeight(b, unit)} ${unit}`,
          }))}
          value={bar}
          onChange={(b) => set({ bar: b })}
        />
        <p className="muted small">
          {t('Gilt, wo weder das Training noch die Übung eine eigene Einstellung hat. Gespeichert wird immer in kg.')}
        </p>
      </Section>

      <Section title={t('Aufwärmsätze')}>
        <select
          aria-label={t('Methode')}
          value={warmupMethod}
          onChange={(e) => set({ warmupMethod: e.target.value as WarmupMethod })}
        >
          {METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <p className="muted small">{method.hint}</p>

        {warmupMethod === 'custom' && (
          <div className="warmup-steps">
            {customWarmup.map((s, i) => (
              <div className="warmup-step" key={`${customWarmup.length}-${i}`}>
                <NumInput value={s.pct} onChange={(v) => setStep(i, { pct: Math.min(100, v ?? 0) })} />
                <span>%</span>
                <span>×</span>
                <NumInput value={s.reps} onChange={(v) => setStep(i, { reps: Math.min(50, Math.max(1, v ?? 1)) })} />
                <span>{t('Wdh.')}</span>
                <button
                  className="icon-btn close"
                  aria-label={t('Satz {n} entfernen', { n: i + 1 })}
                  disabled={customWarmup.length === 1}
                  onClick={() => set({ customWarmup: customWarmup.filter((_, j) => j !== i) })}
                >
                  ×
                </button>
              </div>
            ))}
            {customWarmup.length < MAX_WARMUP_STEPS && (
              <button className="text-btn" onClick={() => set({ customWarmup: [...customWarmup, { pct: 80, reps: 3 }] })}>
                + {t('Satz hinzufügen')}
              </button>
            )}
          </div>
        )}

        <span className="label">{t('Beispiel bei {weight}', { weight: `${example} ${unit}` })}</span>
        <ul className="warmup-preview">
          {warmupSchemes(warmupMethod, customWarmup).map((scheme) => (
            <li key={fmtWarmup(scheme)}>
              {warmupSets(fromUnit(example, unit), scheme, unit, exampleBar)
                .map((s) => `${fmtNum(Math.round((toUnit(s.weight, unit) ?? 0) * 10) / 10)} ${unit} × ${s.reps}`)
                .join(' · ')}
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t('Pausenton')}>
        <select aria-label={t('Ton')} value={sound} onChange={(e) => set({ sound: e.target.value as TimerSound })}>
          {SOUNDS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <label className="settings-row">
          <span>{t('Lautstärke')}</span>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.1}
            value={volume}
            disabled={sound === 'off'}
            onChange={(e) => set({ volume: Number(e.target.value) })}
          />
        </label>
        <label className="settings-row">
          <span>{t('Signal wiederholen')}</span>
          <select
            aria-label={t('Signal wiederholen')}
            value={repeat}
            disabled={sound === 'off'}
            onChange={(e) => set({ repeat: Number(e.target.value) as 1 | 2 | 3 })}
          >
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={3}>3×</option>
          </select>
        </label>
        <label className="settings-row">
          <span>{t('Vibration')}</span>
          <input type="checkbox" checked={vibrate} onChange={(e) => set({ vibrate: e.target.checked })} />
        </label>
        <label className="settings-row">
          <span>{t('Auch im Stumm-Modus läuten (hält die Musik an)')}</span>
          <input type="checkbox" checked={ringInSilent} onChange={(e) => set({ ringInSilent: e.target.checked })} />
        </label>
        <button
          className="btn-accent-soft wide"
          disabled={sound === 'off'}
          onClick={() => {
            unlockAudio()
            restSignal()
          }}
        >
          {t('Probehören')}
        </button>
        <p className="muted small">
          {t('iPhone: Mit dem Schalter ist das Signal auch im Stumm-Modus zu hören. Die Musik hält dabei an; vielleicht musst du sie danach selbst wieder starten. Ohne den Schalter läuft sie weiter, im Stumm-Modus bleibt das Signal aber stumm. Im Hintergrund kommt meist kein Ton, und eine Web-App vibriert dort nicht.')}
        </p>
      </Section>

      <Section title={t('Coach')}>
        <label className="settings-row">
          <span>{t('Wochenrückblick am Sonntag')}</span>
          <input type="checkbox" checked={weeklyReview} onChange={(e) => set({ weeklyReview: e.target.checked })} />
        </label>
        <p className="muted small">
          {t('Der Coach wertet am Sonntag um 9 Uhr die Woche aus und macht einen Vorschlag für die nächste. Das klappt nur, wenn die App geöffnet wird: sonst erscheint der Rückblick beim nächsten Öffnen. Er kostet wie eine Frage einen kleinen Betrag.')}
        </p>
      </Section>

      <Section title={t('Daten')}>
        <button className="btn-accent-soft wide" onClick={exportAll}>
          {t('Sicherung exportieren')}
        </button>
        <p className="muted small">
          {t('Alle Trainings, Routinen und Einstellungen mit Notizen und Ruhezeiten (ohne Fotos).')}{' '}
          {lastBackupAt
            ? t('Letzte Sicherung: {date}.', { date: backupDate.format(lastBackupAt) })
            : t('Noch nie gesichert.')}
        </p>
        <button className="btn-accent-soft wide" onClick={() => fileInput.current?.click()}>
          {t('Sicherung importieren')}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            void importFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <button className="btn-accent-soft wide" onClick={exportCsv}>
          {t('Trainings als CSV (Excel)')}
        </button>
        <p className="muted small">
          {t('Eine Zeile pro Satz mit Notizen und der eingestellten Ruhezeit. Nur zum Auswerten, nicht zum Importieren.')}
        </p>
      </Section>
    </div>
  )
}
