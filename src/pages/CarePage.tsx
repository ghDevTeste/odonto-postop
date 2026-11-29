import { CalendarCheck, Lightbulb } from 'lucide-react'
import { useLayoutContext } from '../components/Layout'
import { Card, PageHeader } from '../components/ui'
import { formatDateOnly } from '../lib/patient'
import { cn } from '../lib/styles'
import { recoveryDay } from '../lib/time'
import { usePatient } from '../store/PatientStore'

/** Todos os cuidados da recuperação, por fase; o do dia de hoje fica em destaque. */
export default function CarePage() {
  const patient = usePatient()
  const { now } = useLayoutContext()
  const { careTips, returnVisit } = patient.routine
  const day = recoveryDay(patient.surgeryDate, now)
  const tips = [...careTips].sort((a, b) => a.fromDay - b.fromDay || a.toDay - b.toDay)

  return (
    <div className="mx-auto max-w-2xl animate-fade-in space-y-4">
      <PageHeader title="Cuidados" subtitle={`Hoje é o dia ${day} da sua recuperação. Veja o que fazer em cada fase.`} />

      {returnVisit && (
        <Card className="flex items-center gap-3">
          <CalendarCheck className="size-5 shrink-0 text-teal-600" />
          <p className="text-sm">
            <strong>Retorno marcado:</strong> {formatDateOnly(returnVisit)}
          </p>
        </Card>
      )}

      {tips.length === 0 ? (
        <Card className="text-center text-sm text-slate-500">
          Seu cirurgião ainda não cadastrou cuidados para você. Em caso de dúvida, fale com a clínica pelo botão de
          telefone no topo da tela.
        </Card>
      ) : (
        <ul className="space-y-3">
          {tips.map((tip) => {
            const today = day >= tip.fromDay && day <= tip.toDay
            const past = day > tip.toDay
            return (
              <li key={tip.id}>
                <Card
                  className={cn(
                    'space-y-1.5',
                    today && 'border-teal-500 ring-2 ring-teal-500/20',
                    past && 'opacity-60',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                      <Lightbulb className={cn('size-4', today ? 'text-amber-500' : 'text-slate-400')} />
                      {tip.fromDay === tip.toDay ? `Dia ${tip.fromDay}` : `Dias ${tip.fromDay} a ${tip.toDay}`}
                    </span>
                    {today && (
                      <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                        Hoje
                      </span>
                    )}
                    {past && <span className="text-[11px] font-bold text-slate-400">Fase concluída</span>}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200">{tip.text}</p>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
