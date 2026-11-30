import { Loader2, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import AuthCard from '../components/AuthCard'
import { api } from '../lib/api'
import { buttonStyles } from '../lib/styles'
import { PENDING_RECEIVE_KEY } from '../lib/pendingReceive'
import { useAuth } from '../store/AuthStore'

/** Abre um link recebido pelo WhatsApp: cadastro (paciente) ou check-in (cirurgião). */
export default function ReceivePage() {
  const [params] = useSearchParams()
  const token = params.get('d') ?? ''
  const navigate = useNavigate()
  const { notify } = useAuth()
  const [error, setError] = useState<{ message: string; needsLogin: boolean } | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return // o modo de desenvolvimento executa o efeito duas vezes
    started.current = true
    if (!token) {
      // eslint-disable-next-line react/set-state-in-effect
      setError({ message: 'Este link está incompleto. Peça para enviarem de novo.', needsLogin: false })
      return
    }
    api.share.receive(token).then(
      (result) => {
        if (result.kind === 'patient') {
          notify('Cadastro recebido! Digite o código de acesso que você recebeu.')
          navigate(`/entrar?tel=${encodeURIComponent(result.phone)}`, { replace: true })
        } else {
          notify(result.added > 0 ? `Check-in de ${result.name} recebido.` : `Nada novo de ${result.name}: já estava atualizado.`)
          navigate(`/dentista/paciente/${result.patientId}`, { replace: true })
        }
      },
      (err: Error & { status?: number }) => {
        const needsLogin = err.status === 401
        // Guarda o link: assim que o cirurgião entrar, o check-in é recebido.
        if (needsLogin) {
          try {
            localStorage.setItem(PENDING_RECEIVE_KEY, token)
          } catch {
            // sem armazenamento: o cirurgião abre o link de novo depois de entrar
          }
        }
        setError({ message: err.message, needsLogin })
      },
    )
  }, [token, navigate, notify])

  return (
    <AuthCard title="Recebendo dados" subtitle="OdontoPost-Op">
      {error ? (
        <div className="space-y-4 text-center">
          <TriangleAlert className="mx-auto size-8 text-amber-500" />
          <p className="text-sm text-slate-600 dark:text-slate-300">{error.message}</p>
          {error.needsLogin ? (
            <Link to="/entrar" className={buttonStyles.primary}>
              Entrar como cirurgião
            </Link>
          ) : (
            <Link to="/" className={buttonStyles.secondary}>
              Voltar ao início
            </Link>
          )}
        </div>
      ) : (
        <div className="flex justify-center py-6 text-slate-400">
          <Loader2 className="size-6 animate-spin" aria-label="Carregando" />
        </div>
      )}
    </AuthCard>
  )
}
