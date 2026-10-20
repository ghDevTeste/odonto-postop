import type { CheckInForm, TriageFlag, TriageLevel, TriageResult } from '../types.ts'
// Extensão explícita: este módulo também é importado pelo servidor Node.
import { PARESTHESIA_LABEL } from './labels.ts'

/** Pontuação a partir da qual o check-in é classificado em cada nível. */
export const TRIAGE_THRESHOLDS = { VERMELHO: 7, AMARELO: 3 } as const

export const SEVERITY_ORDER: Record<TriageLevel, number> = { VERMELHO: 0, AMARELO: 1, VERDE: 2 }

export function evaluateTriage(form: CheckInForm): TriageResult {
  let score = 0
  const flags: TriageFlag[] = []
  const add = (points: number, label: string) => {
    score += points
    flags.push({ label, severity: points >= TRIAGE_THRESHOLDS.VERMELHO ? 'alta' : 'media' })
  }

  // Sinais de alerta (isoladamente já levam ao vermelho)
  if (form.paresthesia.length > 0) {
    const sites = form.paresthesia.map((s) => PARESTHESIA_LABEL[s].toLowerCase()).join(', ')
    add(10, `Dormência/formigamento persistente: ${sites}`)
  }
  if (form.bleeding === 'ativo') add(8, 'Sangramento ativo intenso')
  const lateIntensePain = form.evolution24h === 'piorou' && form.painLevel >= 6
  if (lateIntensePain) add(7, 'Dor intensa piorando após 24h (suspeita de alveolite)')
  if (form.fever) add(7, 'Febre registrada (> 37,8 °C)')

  // Sinais de atenção
  if (form.painLevel >= 8 && !lateIntensePain) add(4, `Dor intensa (${form.painLevel}/10)`)
  if (form.trismus) add(4, 'Dificuldade de abertura bucal (trismo)')
  if (form.difficultySwallowing) add(4, 'Dificuldade para engolir')
  if (form.swelling === 'aumentando') add(4, 'Inchaço aumentando rapidamente')
  if (!form.medsTakenOnTime) add(3, 'Atraso ou esquecimento da medicação prescrita')

  const level: TriageLevel =
    score >= TRIAGE_THRESHOLDS.VERMELHO
      ? 'VERMELHO'
      : score >= TRIAGE_THRESHOLDS.AMARELO
        ? 'AMARELO'
        : 'VERDE'

  return { level, score, flags }
}
