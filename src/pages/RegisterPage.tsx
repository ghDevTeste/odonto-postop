import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import AuthCard, { AuthError, AuthField, authInput } from '../components/AuthCard'
import PhoneInput from '../components/PhoneInput'
import { ApiError } from '../lib/api'
import { buttonStyles, cn } from '../lib/styles'
import { useAuth } from '../store/AuthStore'

/** Cadastro de conta de cirurgião. Pacientes não se cadastram: recebem acesso do cirurgião. */
export default function RegisterPage() {
  const { register } = useAuth()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (form.password !== form.confirm) {
      setErrors(['As senhas não conferem'])
      return
    }
    setBusy(true)
    setErrors([])
    try {
      const { confirm: _confirm, ...input } = form
      await register(input)
    } catch (err) {
      setErrors(err instanceof ApiError && err.details.length ? err.details : [(err as Error).message])
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard title="Criar conta de cirurgião" subtitle="Cadastre seus pacientes e acompanhe a recuperação de cada um">
      <form onSubmit={submit} className="space-y-4">
        <AuthError messages={errors} />
        <AuthField label="Nome (como o paciente verá)">
          <input className={authInput} placeholder="Dra. Maria Souza" autoComplete="name" value={form.name} onChange={set('name')} required />
        </AuthField>
        <AuthField label="E-mail">
          <input className={authInput} type="email" autoComplete="email" value={form.email} onChange={set('email')} required />
        </AuthField>
        <AuthField label="Telefone de contato" hint="Exibido aos pacientes para dúvidas e emergências.">
          <PhoneInput className={authInput} value={form.phone} onChange={(phone) => setForm((f) => ({ ...f, phone }))} required />
        </AuthField>
        <AuthField label="Senha" hint="Mínimo de 8 caracteres.">
          <input className={authInput} type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={set('password')} required />
        </AuthField>
        <AuthField label="Confirmar senha">
          <input className={authInput} type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required />
        </AuthField>
        <button type="submit" disabled={busy} className={cn(buttonStyles.primary, 'w-full py-3')}>
          {busy ? 'Criando conta…' : 'Criar conta'}
        </button>
      </form>
      <p className="text-center text-sm text-slate-500">
        Já tem conta?{' '}
        <Link to="/entrar" className="font-bold text-teal-600 hover:underline dark:text-teal-400">
          Entrar
        </Link>
      </p>
    </AuthCard>
  )
}
