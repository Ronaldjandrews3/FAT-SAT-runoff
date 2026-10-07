import { useRef, useState } from 'react'
import { Camera, Trash } from 'lucide-react'
import { deletePhoto, savePhoto, usePhoto } from '../store/photos'
import { attachPhoto, detachPhoto, type PhotoTarget } from '../store/actions'
import { useStore } from '../store/store'
import { photoIdsOf } from '../lib/transfer'
import { Dialog } from './ui'
import { toast } from './toast'

function Thumb({ id, onOpen }: { id: string; onOpen: () => void }) {
  const src = usePhoto(id)
  return (
    <button className="photo" onClick={onOpen} aria-label="Open photo">
      {src && <img src={src} alt="" />}
    </button>
  )
}

function Viewer({ id, onClose, onDelete }: { id: string; onClose: () => void; onDelete?: () => void }) {
  const src = usePhoto(id)
  return (
    <Dialog
      title="Photo"
      onClose={onClose}
      wide
      footer={
        onDelete && (
          <button className="btn btn-danger" onClick={onDelete}>
            <Trash /> Delete photo
          </button>
        )
      }
    >
      {src && <img className="lightbox" src={src} alt="Attached evidence" />}
    </Dialog>
  )
}

interface Props {
  runoffId: string
  target: PhotoTarget
  photoIds: string[]
  readOnly?: boolean
}

export function Photos({ runoffId, target, photoIds, readOnly }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    try {
      for (const file of Array.from(files)) {
        const id = await savePhoto(file)
        attachPhoto(runoffId, target, id)
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'The photo could not be added.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="photos">
      {photoIds.map((id) => (
        <Thumb key={id} id={id} onOpen={() => setOpen(id)} />
      ))}
      {!readOnly && (
        <button className="photo-add" onClick={() => input.current?.click()} disabled={busy}>
          <Camera />
          {busy ? 'Saving…' : 'Add photo'}
        </button>
      )}
      <input ref={input} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      {open && (
        <Viewer
          id={open}
          onClose={() => setOpen(undefined)}
          onDelete={
            readOnly
              ? undefined
              : () => {
                  detachPhoto(runoffId, target, open)
                  // An SAT carries its FAT's punch photos and an imported copy shares the original's,
                  // so the stored image is deleted only once no runoff refers to it.
                  if (!useStore.getState().runoffs.some((r) => photoIdsOf(r).includes(open))) void deletePhoto(open)
                  setOpen(undefined)
                }
          }
        />
      )}
    </div>
  )
}

export function PhotoImg({ id }: { id: string }) {
  const src = usePhoto(id)
  return src ? <img src={src} alt="" /> : null
}
