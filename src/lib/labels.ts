import type {
  Bleeding,
  MedColor,
  PainEvolution,
  PainType,
  ParesthesiaSite,
  Swelling,
  TriageLevel,
} from '../types.ts'

export const PAIN_TYPES: { id: PainType; label: string; icon: string }[] = [
  { id: 'aguda', label: 'Aguda (pontada)', icon: '⚡' },
  { id: 'pulsatil', label: 'Pulsátil (latejando)', icon: '💓' },
  { id: 'espontanea', label: 'Espontânea (sem tocar)', icon: '🌋' },
  { id: 'intermitente', label: 'Intermitente (vai e vem)', icon: '🔄' },
  { id: 'sensibilidade', label: 'Sensível a frio/quente', icon: '❄️' },
  { id: 'mastigacao', label: 'Ao encostar/mastigar', icon: '💥' },
]

export const PAIN_TYPE_LABEL = Object.fromEntries(
  PAIN_TYPES.map((t) => [t.id, t.label]),
) as Record<PainType, string>

export const EVOLUTION_LABEL: Record<PainEvolution, string> = {
  melhorou: 'Melhorou',
  estavel: 'Estável',
  piorou: 'Piorou',
}

export const SWELLING_LABEL: Record<Swelling, string> = {
  leve: 'Leve (discreto volume)',
  moderado: 'Moderado (bochecha bem estufada)',
  aumentando: 'Aumentando rapidamente',
}

export const BLEEDING_LABEL: Record<Bleeding, string> = {
  ausente: 'Ausente',
  saliva_rosada: 'Saliva levemente rosada',
  ativo: 'Sangramento ativo',
}

export const PARESTHESIA_LABEL: Record<ParesthesiaSite, string> = {
  labio: 'Lábio',
  lingua: 'Língua',
  queixo: 'Queixo',
}

export const TRIAGE_STYLE: Record<
  TriageLevel,
  { label: string; short: string; emoji: string; badge: string; panel: string; dot: string }
> = {
  VERDE: {
    label: 'Evolução padrão esperada',
    short: 'Normal',
    emoji: '✅',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    panel:
      'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-200',
    dot: 'bg-emerald-500',
  },
  AMARELO: {
    label: 'Atenção necessária',
    short: 'Atenção',
    emoji: '⚠️',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    panel:
      'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-200',
    dot: 'bg-amber-500',
  },
  VERMELHO: {
    label: 'Alerta de urgência / complicação',
    short: 'Urgente',
    emoji: '🚨',
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
    panel:
      'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-200',
    dot: 'bg-rose-500',
  },
}

export const MED_COLOR: Record<MedColor, string> = {
  indigo: 'bg-indigo-500',
  rose: 'bg-rose-500',
  amber: 'bg-amber-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
}
