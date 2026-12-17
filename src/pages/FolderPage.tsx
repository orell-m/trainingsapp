import { t, plural } from '../i18n'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ask } from '../dialogs'
import { NameDialog } from '../components/NameDialog'
import { RoutineList } from '../components/RoutineList'
import { Sheet } from '../components/Sheet'
import { useStore } from '../store'
import { SplitMuscles } from '../components/SplitMuscles'

/** Ein Routinenordner mit seinen Routinen. */
export function FolderPage() {
  const { id } = useParams()
  const folder = useStore((s) => s.folders.find((f) => f.id === id))
  const allTemplates = useStore((s) => s.templates)
  const templates = useMemo(() => allTemplates.filter((t) => t.folderId === id), [allTemplates, id])
  const saveFolder = useStore((s) => s.saveFolder)
  const deleteFolder = useStore((s) => s.deleteFolder)
  const setActiveFolder = useStore((s) => s.setActiveFolder)
  const duplicateFolder = useStore((s) => s.duplicateFolder)
  const nav = useNavigate()
  const [menu, setMenu] = useState(false)
  const [renaming, setRenaming] = useState(false)

  if (!folder) return <Navigate to="/" replace />

  const remove = async () => {
    const n = templates.length
    const text = n
      ? t('Ordner „{name}“ mit {routines} löschen? Trainings im Verlauf bleiben erhalten.', {
          name: folder.name,
          routines: plural(n, t('{n} Routine'), t('{n} Routinen')),
        })
      : t('Ordner „{name}“ löschen?', { name: folder.name })
    if (!(await ask(text, { confirmLabel: t('Löschen'), danger: true }))) return
    deleteFolder(folder.id)
    nav('/')
  }

  return (
    <div className="page folder-page">
      <div className="page-head">
        <button className="text-btn back-btn" onClick={() => nav('/')}>
          ‹ {t('Training')}
        </button>
        <button className="icon-btn" aria-label={t('Ordneroptionen')} onClick={() => setMenu(true)}>
          •••
        </button>
      </div>

      <div className="folder-title">
        <h1>{folder.name}</h1>
        {folder.active && <span className="badge-active">{t('Aktiv')}</span>}
      </div>

      {!folder.active && (
        <button className="btn-secondary wide" onClick={() => setActiveFolder(folder.id)}>
          {t('Als aktiv markieren')}
        </button>
      )}

      <div className="section-head">
        <h2>{t('Routinen')}</h2>
        <button className="text-btn" onClick={() => nav(`/routine/neu?ordner=${folder.id}`)}>
          {t('+ Neue Routine')}
        </button>
      </div>

      {templates.length === 0 ? (
        <div className="empty-card">
          <p>{t('Noch keine Routinen in diesem Ordner.')}</p>
          <button className="btn-primary" onClick={() => nav(`/routine/neu?ordner=${folder.id}`)}>
            {t('Erste Routine erstellen')}
          </button>
        </div>
      ) : (
        <RoutineList templates={templates} />
      )}

      <SplitMuscles folder={folder} templates={templates} />

      {menu && (
        <Sheet
          title={folder.name}
          onClose={() => setMenu(false)}
          actions={[
            { label: t('Umbenennen'), onClick: () => setRenaming(true) },
            folder.active
              ? { label: t('Aktiv-Markierung entfernen'), onClick: () => setActiveFolder(null) }
              : { label: t('Als aktiv markieren'), onClick: () => setActiveFolder(folder.id) },
            {
              label: t('Duplizieren'),
              onClick: () => {
                const copy = duplicateFolder(folder.id)
                if (copy) nav(`/ordner/${copy}`)
              },
            },
            { label: t('Löschen'), danger: true, onClick: remove },
          ]}
        />
      )}

      {renaming && (
        <NameDialog
          title={t('Ordner umbenennen')}
          initial={folder.name}
          onCancel={() => setRenaming(false)}
          onDone={(name) => {
            saveFolder({ ...folder, name })
            setRenaming(false)
          }}
        />
      )}
    </div>
  )
}
