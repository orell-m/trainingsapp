import { t } from './i18n'
import { del, get, set } from 'idb-keyval'
import { useEffect, useState } from 'react'
import { uid } from './utils'

// Fotos eigener Übungen liegen in IndexedDB (localStorage wäre auf ~5 MB begrenzt).
const key = (id: string) => `photo:${id}`
const MAX_SIZE = 800

/** Verkleinert ein Bild auf max. 800 px und gibt ein JPEG zurück. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIZE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t('Bild konnte nicht verarbeitet werden')))), 'image/jpeg', 0.75),
  )
}

export async function savePhoto(file: File): Promise<string> {
  const id = uid()
  await set(key(id), await shrink(file))
  return id
}

/** Schon geladene Fotos (Object-URLs): beim nächsten Einhängen sofort da, statt kurz den Platzhalter zu zeigen. */
const urls = new Map<string, string>()

export function deletePhoto(id: string) {
  const url = urls.get(id)
  if (url) URL.revokeObjectURL(url)
  urls.delete(id)
  return del(key(id))
}

/** Liefert eine Object-URL für ein gespeichertes Foto (oder null). */
export function usePhoto(id: string | null | undefined) {
  const [loaded, setLoaded] = useState<{ id: string; url: string } | null>(null)
  const cached = id ? urls.get(id) : undefined
  useEffect(() => {
    if (!id || urls.has(id)) return
    let cancelled = false
    void get<Blob>(key(id)).then((blob) => {
      if (cancelled || !blob) return
      const url = urls.get(id) ?? URL.createObjectURL(blob)
      urls.set(id, url)
      setLoaded({ id, url })
    })
    return () => {
      cancelled = true
    }
  }, [id])
  return cached ?? (loaded && loaded.id === id ? loaded.url : null)
}
