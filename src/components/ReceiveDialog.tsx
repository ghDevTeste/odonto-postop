import { Inbox } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../lib/api'
import { extractToken } from '../lib/share'
import { buttonStyles } from '../lib/styles'
import { useAuth } from '../store/AuthStore'
import { useSurgeonStore } from '../store/SurgeonStore'
import { AuthError } from './AuthCard'
import { Modal } from './ui'

/** Receber o check-in de um paciente colando a mensagem do WhatsApp (quando o link não abre neste aparelho). */
export default function ReceiveDialog({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const { notify } = useAuth()
  const { reload } = useSurgeonStore()

  const submit = async () => {
    const token = extractToken(text)
    if (!token) {
      setError('Não encontrei o link do app nessa mensagem. Copie a mensagem inteira que o paciente enviou e cole aqui.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await api.share.receive(token)
      if (result.kind !== 'checkin') throw new Error('Este link é de um cadastro de paciente, não de um check-in.')
      await reload()
      notify(result.added > 0 ? `Check-in de ${result.name} recebido.` : `Nada novo de ${result.name}: já estava atualizado.`)
      onClose()
      navigate(`/dentista/paciente/${result.patientId}`)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Receber check-in" subtitle="Quando o paciente envia o relatório pelo WhatsApp" onClose={onClose}>
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
        <p>
          Normalmente basta tocar no link da mensagem. Se ele abrir em outro navegador, copie a mensagem inteira e cole
          aqui:
        </p>
        <AuthError messages={error ? [error] : []} />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder="Cole aqui a mensagem do paciente"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
        />
        <button onClick={() => void submit()} disabled={busy || !text.trim()} className={`${buttonStyles.primary} w-full`}>
          <Inbox className="size-4" />
          {busy ? 'Recebendo…' : 'Receber'}
        </button>
      </div>
    </Modal>
  )
}
