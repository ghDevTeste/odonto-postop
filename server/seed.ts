// Dados de demonstração gravados quando o db.json ainda não existe (ou ao restaurar a demo).
// As datas são relativas ao momento da criação, para a demo sempre parecer "em andamento".
import { EMPTY_CHECKIN } from '../src/data/defaults.ts'
import { DEMO_PATIENTS, DEMO_SURGEON } from '../src/data/demoAccounts.ts'
import { PROTOCOLS, buildRoutine } from '../src/data/protocols.ts'
import { evaluateTriage } from '../src/lib/triage.ts'
import type { CheckInForm, CheckInRecord, PatientRecord } from '../src/types.ts'
import { hashSecret } from './auth.ts'
import { DB_VERSION, type DbData, type StoredPatient } from './db.ts'

const HOUR = 3_600_000
const DAY = 24 * HOUR

export async function createSeed(now = Date.now()): Promise<DbData> {
  const surgeonId = crypto.randomUUID()
  const iso = (t: number) => new Date(t).toISOString()
  const protocol = (id: string) => PROTOCOLS.find((p) => p.id === id)!

  const checkIn = (at: number, patch: Partial<CheckInForm>): CheckInRecord => {
    const form = { ...EMPTY_CHECKIN, ...patch }
    return { id: crypto.randomUUID(), createdAt: iso(at), form, triage: evaluateTriage(form) }
  }

  const patient = (
    p: Pick<PatientRecord, 'name' | 'phone' | 'procedure' | 'checkIns'> & { surgeryAt: number; protocol: string },
  ): StoredPatient => {
    const surgeryDate = iso(p.surgeryAt)
    return {
      id: crypto.randomUUID(),
      name: p.name,
      phone: p.phone,
      procedure: p.procedure,
      surgeryDate,
      dentistName: DEMO_SURGEON.name,
      dentistPhone: DEMO_SURGEON.phone,
      notes: '',
      status: 'ativo',
      routine: buildRoutine(protocol(p.protocol), surgeryDate),
      checkIns: p.checkIns,
      createdAt: surgeryDate,
      updatedAt: surgeryDate,
      surgeonId,
      accessCodeHash: '',
    }
  }

  const ana = patient({
    name: 'Ana Clara Silva',
    phone: DEMO_PATIENTS.ana.phone,
    procedure: 'Extração de sisos (dentes 38 e 48)',
    surgeryAt: now - 30 * HOUR,
    protocol: 'sisos',
    checkIns: [
      checkIn(now - 26 * HOUR, {
        painLevel: 4,
        painTypes: ['pulsatil', 'sensibilidade'],
        swelling: 'moderado',
        trismus: true,
        notes: 'Ainda sinto desconforto ao abrir a boca para comer iogurte.',
      }),
    ],
  })
  // Algumas doses já registradas, para a tela de remédios não começar vazia.
  const [amox, dipirona, dexa] = ana.routine.meds
  amox.takenAt = [iso(now - 7 * HOUR - 40 * 60_000), iso(now - 15 * HOUR - 40 * 60_000)]
  dipirona.takenAt = [iso(now - 4 * HOUR)]
  dexa.takenAt = [iso(now - 3 * HOUR)]
  ana.routine.returnVisit = iso(now + 6 * DAY).slice(0, 10)
  ana.notes = 'Paciente ansiosa; reforçar orientações por WhatsApp.'

  const patients = [
    ana,
    patient({
      name: 'Lucas Ferreira',
      phone: DEMO_PATIENTS.lucas.phone,
      procedure: 'Implante dentário (região 36)',
      surgeryAt: now - DAY - 2 * HOUR,
      protocol: 'implante',
      checkIns: [
        checkIn(now - 2 * HOUR, {
          painLevel: 1,
          painTypes: ['mastigacao'],
          evolution24h: 'melhorou',
          bleeding: 'saliva_rosada',
          notes: 'Tudo excelente! Segui as recomendações de gelo rigorosamente.',
        }),
      ],
    }),
    patient({
      name: 'Carlos Eduardo Souza',
      phone: DEMO_PATIENTS.carlos.phone,
      procedure: 'Cirurgia de sisos inclusos',
      surgeryAt: now - 36 * HOUR,
      protocol: 'sisos',
      checkIns: [
        checkIn(now - 4 * HOUR, {
          painLevel: 8,
          painTypes: ['pulsatil', 'aguda', 'espontanea'],
          evolution24h: 'piorou',
          swelling: 'aumentando',
          bleeding: 'ativo',
          paresthesia: ['queixo'],
          trismus: true,
          notes: 'O lado esquerdo do queixo está totalmente dormente desde ontem e a dor aumentou muito.',
        }),
        checkIn(now - 28 * HOUR, { painLevel: 5, painTypes: ['pulsatil'], swelling: 'moderado' }),
      ],
    }),
    patient({
      name: 'Mariana Costa',
      phone: DEMO_PATIENTS.mariana.phone,
      procedure: 'Enxerto ósseo (região 14)',
      surgeryAt: now - 3 * DAY,
      protocol: 'enxerto',
      checkIns: [
        checkIn(now - 6 * HOUR, {
          painLevel: 3,
          evolution24h: 'melhorou',
          medsTakenOnTime: false,
          notes: 'Esqueci a dose da madrugada do antibiótico.',
        }),
      ],
    }),
  ]

  // Códigos fixos na demonstração (ver src/data/demoAccounts.ts); em uso real são aleatórios.
  const codes = [DEMO_PATIENTS.ana, DEMO_PATIENTS.lucas, DEMO_PATIENTS.carlos, DEMO_PATIENTS.mariana].map((p) => p.code)
  await Promise.all(
    patients.map(async (p, i) => {
      p.accessCodeHash = await hashSecret(codes[i])
    }),
  )

  return {
    version: DB_VERSION,
    surgeons: [
      {
        id: surgeonId,
        name: DEMO_SURGEON.name,
        email: DEMO_SURGEON.email,
        phone: DEMO_SURGEON.phone,
        passwordHash: await hashSecret(DEMO_SURGEON.password),
        createdAt: iso(now - 30 * DAY),
      },
    ],
    patients,
    sessions: [],
  }
}

/** Banco vazio, usado em produção: o primeiro cirurgião cria a conta em /cadastro. */
export async function createEmptyDb(): Promise<DbData> {
  return { version: DB_VERSION, surgeons: [], patients: [], sessions: [] }
}

/** Dados iniciais do banco: demonstração ou vazio. */
export const initialData = (demo: boolean) => (demo ? createSeed : createEmptyDb)
