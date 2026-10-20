import { Camera, ImageOff, Info, Loader2, Trash2 } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { useLayoutContext } from '../components/Layout'
import { Card, Modal, PageHeader } from '../components/ui'
import { buttonStyles, cn } from '../lib/styles'
import { compressImage } from '../lib/image'
import { formatDayTime, recoveryDay } from '../lib/time'
import { usePatient, usePatientStore } from '../store/PatientStore'
import type { HealingPhoto } from '../types'

export default function PhotosPage() {
  const { photos, addPhoto, removePhoto } = usePatientStore()
  const patient = usePatient()
  const { now } = useLayoutContext()
  const inputRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<{ dataUrl: string; notes: string } | null>(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [viewing, setViewing] = useState<HealingPhoto | null>(null)

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setProcessing(true)
    try {
      setDraft({ dataUrl: await compressImage(file), notes: '' })
    } catch {
      setError('Não foi possível ler esta imagem. Tente outra foto.')
    } finally {
      setProcessing(false)
    }
  }

  const save = () => {
    if (!draft) return
    addPhoto(draft.dataUrl, draft.notes.trim())
    setDraft(null)
  }

  const dayOf = (p: HealingPhoto) => recoveryDay(patient.surgeryDate, new Date(p.createdAt).getTime())

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Fotos da cicatrização"
        subtitle="Acompanhamento visual diário do local operado"
        action={
          <button onClick={() => inputRef.current?.click()} disabled={processing} className={buttonStyles.primary}>
            {processing ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            Nova foto
          </button>
        }
      />
      <input ref={inputRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />

      <div className="flex gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200">
        <Info className="size-5 shrink-0" />
        <p>
          Para uma boa foto: lave as mãos, afaste a bochecha com cuidado, use o flash ou boa iluminação e mantenha o
          celular a uns 15 cm da boca. As fotos ficam salvas apenas neste aparelho.
        </p>
      </div>

      {error && <p className="text-sm font-semibold text-rose-600">{error}</p>}

      {draft && (
        <Card className="animate-scale-up space-y-3">
          <img src={draft.dataUrl} alt="Pré-visualização da nova foto" className="max-h-80 w-full rounded-xl object-contain" />
          <textarea
            rows={2}
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            placeholder="Como está o local? (ex.: menos inchado, sem sangramento)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setDraft(null)} className={buttonStyles.secondary}>
              Descartar
            </button>
            <button onClick={save} className={buttonStyles.primary}>
              Salvar foto
            </button>
          </div>
        </Card>
      )}

      {photos.length === 0 && !draft ? (
        <Card className="py-10 text-center text-sm text-slate-500">Nenhuma foto registrada ainda.</Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((p) => (
            <button
              key={p.id}
              onClick={() => setViewing(p)}
              className="group overflow-hidden rounded-2xl border border-slate-200/70 bg-white text-left shadow-sm transition hover:border-teal-500 dark:border-slate-800 dark:bg-slate-900"
            >
              <PhotoThumb photo={p} className="aspect-square" />
              <div className="space-y-0.5 p-3">
                <p className="text-sm font-extrabold">Dia {dayOf(p)}</p>
                <p className="text-xs text-slate-400">{formatDayTime(p.createdAt, now)}</p>
                {p.notes && <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{p.notes}</p>}
              </div>
            </button>
          ))}
        </div>
      )}

      {viewing && (
        <Modal
          title={`Dia ${dayOf(viewing)} de recuperação`}
          subtitle={formatDayTime(viewing.createdAt, now)}
          onClose={() => setViewing(null)}
        >
          <div className="space-y-4">
            <PhotoThumb photo={viewing} className="max-h-[60dvh] min-h-48 rounded-xl" contain />
            {viewing.notes && <p className="text-sm text-slate-600 dark:text-slate-300">{viewing.notes}</p>}
            <button
              onClick={() => {
                if (confirm('Excluir esta foto?')) {
                  removePhoto(viewing.id)
                  setViewing(null)
                }
              }}
              className={cn(buttonStyles.secondary, 'text-rose-600 dark:text-rose-400')}
            >
              <Trash2 className="size-4" />
              Excluir foto
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function PhotoThumb({ photo, className, contain }: { photo: HealingPhoto; className?: string; contain?: boolean }) {
  if (photo.dataUrl)
    return (
      <img
        src={photo.dataUrl}
        alt={photo.notes || 'Foto da cicatrização'}
        className={cn('w-full', contain ? 'object-contain' : 'object-cover', className)}
      />
    )
  return (
    <div
      className={cn(
        'flex w-full flex-col items-center justify-center gap-1 bg-gradient-to-tr from-amber-100 to-rose-200 text-slate-600 dark:from-amber-950 dark:to-rose-950 dark:text-slate-300',
        className,
      )}
    >
      <ImageOff className="size-6 opacity-60" />
      <span className="text-xs font-semibold">Registro de demonstração</span>
    </div>
  )
}
