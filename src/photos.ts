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

export const deletePhoto = (id: string) => del(key(id))

/** Liefert eine Object-URL für ein gespeichertes Foto (oder null). */
export function usePhoto(id: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!id) return
    let objectUrl: string | null = null
    let cancelled = false
    void get<Blob>(key(id)).then((blob) => {
      if (cancelled || !blob) return
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      setUrl(null)
    }
  }, [id])
  return id ? url : null
}
