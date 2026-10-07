import { useEffect, useState } from 'react'
import { uid } from '../lib/id'
import { deleteKey, readKey, writeKey } from './storage'
import { useStore } from './store'

const cache = new Map<string, string>()
const key = (id: string) => `photo:${id}`

async function store(id: string, dataUrl: string): Promise<void> {
  cache.set(id, dataUrl)
  try {
    await writeKey(key(id), dataUrl)
  } catch {
    cache.delete(id)
    useStore.setState({ storageOk: false })
    throw new Error('This device could not save the photo. Storage may be full: export and delete old runoffs to free space.')
  }
}

/** Downscales a camera photo to at most 1600 px on its long edge and stores it as JPEG. */
export async function savePhoto(file: File): Promise<string> {
  const dataUrl = await resize(file, 1600, 0.82)
  const id = uid()
  await store(id, dataUrl)
  return id
}

export const putPhoto = (id: string, dataUrl: string): Promise<void> => store(id, dataUrl)

export async function loadPhoto(id: string): Promise<string | undefined> {
  const hit = cache.get(id)
  if (hit) return hit
  const v = await readKey<string>(key(id))
  if (v) cache.set(id, v)
  return v
}

/** Deletes a stored photo. A failed delete only leaves an unused image behind, so it is not reported. */
export async function deletePhoto(id: string): Promise<void> {
  cache.delete(id)
  await deleteKey(key(id)).catch(() => {})
}

export function usePhoto(id: string): string | undefined {
  const [src, setSrc] = useState(() => cache.get(id))
  useEffect(() => {
    let alive = true
    if (!cache.has(id)) void loadPhoto(id).then((v) => alive && setSrc(v))
    return () => {
      alive = false
    }
  }, [id])
  return src ?? cache.get(id)
}

function resize(file: File, maxEdge: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('That file is not an image this browser can read.'))
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve(reader.result as string)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}
