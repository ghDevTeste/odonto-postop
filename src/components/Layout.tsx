import {
  Database,
  Download,
  Loader2,
  LogOut,
  Maximize2,
  Minimize2,
  Moon,
  Share,
  SquarePlus,
  Sun,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { NavLink, Outlet, useOutletContext } from 'react-router'
import { buttonStyles, cn } from '../lib/styles'
import { useNow } from '../lib/time'
import { isIOS, useAppMode } from '../lib/useAppMode'
import { useMedicationReminders } from '../lib/useMedicationReminders'
import { useTheme } from '../lib/useTheme'
import { useAuth } from '../store/AuthStore'
import type { Medication } from '../types'
import { Card, Modal } from './ui'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  badge?: boolean
  /** Ativo só na rota exata (para a rota inicial de cada área). */
  end?: boolean
}

export interface LayoutContext {
  now: number
  reminders: ReturnType<typeof useMedicationReminders>
}

// eslint-disable-next-line react/only-export-components
export function useLayoutContext() {
  return useOutletContext<LayoutContext>()
}

export function Logo({ subtitle = 'Acompanhamento pós-cirúrgico' }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-tr from-teal-500 to-cyan-500 text-sm font-black text-white shadow-sm">
        OP
      </div>
      <div className="leading-tight">
        <p className="text-sm font-black tracking-tight text-slate-900 dark:text-white">OdontoPost-Op</p>
        <p className="hidden text-[11px] font-semibold text-teal-600 min-[400px]:block dark:text-teal-400">{subtitle}</p>
      </div>
    </div>
  )
}

interface LayoutProps {
  /** Rótulo da área ("Paciente" ou "Cirurgião"), exibido no cabeçalho. */
  area: string
  userName: string
  nav: NavItem[]
  /** Medicações para lembretes do navegador (só na conta de paciente). */
  meds?: Medication[]
  data: { status: 'loading' | 'ready' | 'error'; error: string | null; reload: () => Promise<void> }
  sidebarExtra?: ReactNode
  /** Botão extra no cabeçalho do celular (ex.: ligar para a clínica). */
  headerExtra?: ReactNode
  /** Abre a janela de dados e publicação (cabeçalho do celular). */
  onOpenData?: () => void
}

/** Estrutura comum às duas versões do app: barra lateral (desktop), cabeçalho e navegação inferior (celular). */
export default function Layout({ area, userName, nav, meds = [], data, sidebarExtra, headerExtra, onOpenData }: LayoutProps) {
  const { logout, toast } = useAuth()
  const { theme, toggle } = useTheme()
  const now = useNow()
  const reminders = useMedicationReminders(meds, now)

  const ThemeIcon = theme === 'dark' ? Sun : Moon
  const themeLabel = theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'
  const confirmLogout = () => confirm('Sair da sua conta neste aparelho?') && void logout()

  return (
    <div className="min-h-dvh md:flex">
      {/* Barra lateral (desktop) */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex dark:border-slate-800 dark:bg-slate-900">
        <Logo subtitle={area === 'Cirurgião' ? 'Portal do cirurgião' : 'Acompanhamento pós-cirúrgico'} />

        <div className="mt-6 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950">
          <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">{area}</p>
          <p className="truncate text-sm font-bold">{userName}</p>
        </div>

        <nav className="mt-4 space-y-1">
          {nav.map((item) => (
            <SidebarLink key={item.to} item={item} />
          ))}
        </nav>

        <div className="mt-auto space-y-1 border-t border-slate-100 pt-4 dark:border-slate-800">
          {sidebarExtra}
          <AppModeButton variant="sidebar" />
          <button onClick={toggle} className={sidebarButton}>
            <ThemeIcon className="size-4" />
            {themeLabel}
          </button>
          <button onClick={confirmLogout} className={sidebarButton}>
            <LogOut className="size-4" />
            Sair
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Cabeçalho (celular) */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-900/90">
          <Logo subtitle={`${area} · ${userName.split(' ')[0]}`} />
          <div className="flex items-center gap-2">
            {headerExtra}
            {onOpenData && (
              <button onClick={onOpenData} aria-label="Cópia de segurança" title="Cópia de segurança" className={headerButton}>
                <Database className="size-4" />
              </button>
            )}
            <AppModeButton variant="header" />
            <button onClick={toggle} aria-label={themeLabel} className={headerButton}>
              <ThemeIcon className="size-4" />
            </button>
            <button onClick={confirmLogout} aria-label="Sair" title="Sair" className={headerButton}>
              <LogOut className="size-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-[calc(7rem+env(safe-area-inset-bottom))] md:px-8 md:pt-8 md:pb-12">
          {data.error && data.status === 'ready' && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <WifiOff className="size-4 shrink-0" />
              <span className="flex-1">{data.error}</span>
              <button onClick={() => void data.reload()} className="font-bold underline">
                Tentar de novo
              </button>
            </div>
          )}
          {data.status === 'loading' ? (
            <div className="flex justify-center py-20 text-slate-400">
              <Loader2 className="size-6 animate-spin" aria-label="Carregando" />
            </div>
          ) : data.status === 'error' ? (
            <Card className="mx-auto max-w-md space-y-3 text-center">
              <WifiOff className="mx-auto size-8 text-slate-400" />
              <p className="font-bold">Não foi possível carregar os dados</p>
              <p className="text-sm text-slate-500">{data.error}</p>
              <button onClick={() => void data.reload()} className={buttonStyles.primary}>
                Tentar de novo
              </button>
            </Card>
          ) : (
            <Outlet context={{ now, reminders } satisfies LayoutContext} />
          )}
        </main>

        {toast && <Toast message={toast} />}

        {/* Navegação inferior (celular) */}
        <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-slate-200 bg-white/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-lg md:hidden dark:border-slate-800 dark:bg-slate-900/95">
          {nav.map(({ to, label, icon: Icon, badge, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex w-16 flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold transition',
                  isActive ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 hover:text-slate-600',
                )
              }
            >
              <span className="relative">
                <Icon className="size-5" />
                {badge && <span className="absolute -top-0.5 -right-0.5 size-2 animate-pulse rounded-full bg-rose-500" />}
              </span>
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}

export function Toast({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-sm animate-fade-in rounded-xl bg-slate-900 px-4 py-3 text-center text-sm font-semibold text-white shadow-lg md:bottom-6 dark:bg-white dark:text-slate-900"
    >
      {message}
    </div>
  )
}

const headerButton = 'rounded-lg bg-slate-100 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300'

export const sidebarButton =
  'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'

function SidebarLink({ item: { to, label, icon: Icon, badge, end } }: { item: NavItem }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition',
          isActive
            ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
        )
      }
    >
      <Icon className="size-4" />
      <span className="flex-1">{label}</span>
      {badge && <span className="size-2 rounded-full bg-rose-500" />}
    </NavLink>
  )
}

/** Instalar o app (tela cheia ao abrir pela tela de início) ou alternar tela cheia no navegador. */
function AppModeButton({ variant }: { variant: 'header' | 'sidebar' }) {
  const { installed, canInstall, install, canFullscreen, fullscreen, toggleFullscreen } = useAppMode()
  const [showIosHelp, setShowIosHelp] = useState(false)

  if (installed) return null

  let action: { label: string; icon: LucideIcon; onClick: () => void } | null = null
  if (canInstall) action = { label: 'Instalar app', icon: Download, onClick: install }
  else if (isIOS) action = { label: 'Instalar app', icon: Download, onClick: () => setShowIosHelp(true) }
  else if (canFullscreen)
    action = {
      label: fullscreen ? 'Sair da tela cheia' : 'Tela cheia',
      icon: fullscreen ? Minimize2 : Maximize2,
      onClick: toggleFullscreen,
    }
  if (!action) return null

  const Icon = action.icon
  return (
    <>
      {variant === 'sidebar' ? (
        <button onClick={action.onClick} className={sidebarButton}>
          <Icon className="size-4" />
          {action.label}
        </button>
      ) : (
        <button onClick={action.onClick} aria-label={action.label} title={action.label} className={headerButton}>
          <Icon className="size-4" />
        </button>
      )}
      {showIosHelp && (
        <Modal title="Instalar no iPhone" subtitle="Para abrir sempre em tela cheia" onClose={() => setShowIosHelp(false)}>
          <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
            <li className="flex items-center gap-2">
              <span className="font-black text-teal-600">1.</span>
              No Safari, toque em <Share className="inline size-4" aria-label="Compartilhar" /> <strong>Compartilhar</strong>
            </li>
            <li className="flex items-center gap-2">
              <span className="font-black text-teal-600">2.</span>
              Escolha <SquarePlus className="inline size-4" /> <strong>Adicionar à Tela de Início</strong>
            </li>
            <li className="flex items-center gap-2">
              <span className="font-black text-teal-600">3.</span>
              Abra o app pelo ícone <strong>PostOp</strong> na tela de início
            </li>
          </ol>
          <button onClick={() => setShowIosHelp(false)} className={cn(buttonStyles.primary, 'mt-5 w-full')}>
            Entendi
          </button>
        </Modal>
      )}
    </>
  )
}
