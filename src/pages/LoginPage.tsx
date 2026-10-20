import { Stethoscope, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import AuthCard, { AuthError, AuthField, authInput } from '../components/AuthCard'
import { DEMO_PATIENTS, DEMO_SURGEON } from '../data/demoAccounts'
import { ApiError } from '../lib/api'
import { buttonStyles, cn } from '../lib/styles'
import { usePersistentState } from '../lib/usePersistentState'
import { useAuth } from '../store/AuthStore'
import type { Role } from '../types'

export default function LoginPage() {
  const { loginPatient, loginSurgeon } = useAuth()
  const [params] = useSearchParams()
  // Link enviado ao paciente: /entrar?tel=11987654321 já abre na aba de paciente com o telefone.
  const linkedPhone = params.get('tel') ?? ''
  const [savedRole, setSavedRole] = usePersistentState<Role>('odontopostop:last-role', 'paciente')
  const [role, setRole] = useState<Role>(linkedPhone ? 'paciente' : savedRole)

  const [phone, setPhone] = useState(linkedPhone)
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErrors([])
    try {
      setSavedRole(role)
      if (role === 'paciente') await loginPatient(phone, code)
      else await loginSurgeon(email, password)
      // O redirecionamento para a área da conta é feito pela rota (GuestOnly).
    } catch (err) {
      setErrors(err instanceof ApiError && err.details.length ? err.details : [(err as Error).message])
    } finally {
      setBusy(false)
    }
  }

  const switchRole = (next: Role) => {
    setRole(next)
    setErrors([])
  }

  return (
    <AuthCard
      title="Entrar"
      subtitle={role === 'paciente' ? 'Acompanhe sua recuperação' : 'Portal do cirurgião'}
    >
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-bold dark:bg-slate-800" role="tablist">
        {(
          [
            ['paciente', 'Sou paciente', UserRound],
            ['cirurgiao', 'Sou cirurgião', Stethoscope],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={role === id}
            onClick={() => switchRole(id)}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 transition',
              role === id ? 'bg-white text-teal-700 shadow-sm dark:bg-slate-900 dark:text-teal-300' : 'text-slate-500',
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-4">
        <AuthError messages={errors} />
        {role === 'paciente' ? (
          <>
            <AuthField label="Seu telefone (WhatsApp)">
              <input
                className={authInput}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="(11) 98765-4321"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </AuthField>
            <AuthField label="Código de acesso" hint="O código de 6 dígitos foi enviado pela clínica.">
              <input
                className={cn(authInput, 'text-center font-mono text-lg tracking-[0.5em]')}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                placeholder="••••••"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                required
              />
            </AuthField>
          </>
        ) : (
          <>
            <AuthField label="E-mail">
              <input
                className={authInput}
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </AuthField>
            <AuthField label="Senha">
              <input
                className={authInput}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </AuthField>
          </>
        )}
        <button type="submit" disabled={busy} className={cn(buttonStyles.primary, 'w-full py-3')}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>

      {role === 'cirurgiao' ? (
        <p className="text-center text-sm text-slate-500">
          Ainda não tem conta?{' '}
          <Link to="/cadastro" className="font-bold text-teal-600 hover:underline dark:text-teal-400">
            Criar conta de cirurgião
          </Link>
        </p>
      ) : (
        <p className="text-center text-xs text-slate-400">Não recebeu o código? Peça à clínica pelo WhatsApp.</p>
      )}

      {import.meta.env.DEV && (
        <div className="space-y-2 rounded-xl border border-dashed border-slate-300 p-3 text-xs dark:border-slate-700">
          <p className="font-bold text-slate-500">Contas de demonstração (só em desenvolvimento)</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold dark:bg-slate-800"
              onClick={() => {
                switchRole('paciente')
                setPhone(DEMO_PATIENTS.ana.phone)
                setCode(DEMO_PATIENTS.ana.code)
              }}
            >
              Paciente: Ana
            </button>
            <button
              type="button"
              className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold dark:bg-slate-800"
              onClick={() => {
                switchRole('cirurgiao')
                setEmail(DEMO_SURGEON.email)
                setPassword(DEMO_SURGEON.password)
              }}
            >
              Cirurgião: Dr. Roberto
            </button>
          </div>
        </div>
      )}
    </AuthCard>
  )
}
