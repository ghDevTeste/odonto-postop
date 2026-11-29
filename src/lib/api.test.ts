/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DbData } from './dbTypes'
import { EMPTY_CHECKIN } from '../data/defaults'
import { DEMO_PATIENTS, DEMO_SURGEON } from '../data/demoAccounts'

const baseline = JSON.parse(readFileSync(new URL('../../public/db.json', import.meta.url), 'utf8')) as DbData

let published: DbData
let storage: Map<string, string>

/** Cada teste começa como um aparelho novo, com o db.json publicado igual ao do repositório. */
async function freshApp() {
  vi.resetModules()
  storage = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  })
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(published)))
  return (await import('./api')).api
}

beforeEach(() => {
  published = structuredClone(baseline)
})

describe('login', () => {
  it('entra como cirurgião e como paciente com as contas do db.json', async () => {
    const api = await freshApp()
    const surgeon = await api.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    expect(surgeon.session.role).toBe('cirurgiao')
    expect(await api.surgeon.listPatients()).toHaveLength(4)
    await api.auth.logout()

    const patient = await api.auth.loginPatient(DEMO_PATIENTS.ana.phone, DEMO_PATIENTS.ana.code)
    expect(patient.session.role).toBe('paciente')
    expect((await api.auth.me()).session.role).toBe('paciente')
  })

  it('recusa senha e código errados', async () => {
    const api = await freshApp()
    await expect(api.auth.loginSurgeon(DEMO_SURGEON.email, 'errada123')).rejects.toMatchObject({ status: 401 })
    await expect(api.auth.loginPatient(DEMO_PATIENTS.ana.phone, '000000')).rejects.toMatchObject({ status: 401 })
  })

  it('o paciente não acessa a área do cirurgião e não vê as anotações internas', async () => {
    const api = await freshApp()
    await api.auth.loginPatient(DEMO_PATIENTS.ana.phone, DEMO_PATIENTS.ana.code)
    await expect(api.surgeon.listPatients()).rejects.toMatchObject({ status: 403 })
    expect((await api.me.patient()).notes).toBe('')
  })
})

describe('dados do paciente', () => {
  it('registra check-in com triagem e doses, e guarda no aparelho', async () => {
    const api = await freshApp()
    await api.auth.loginPatient(DEMO_PATIENTS.ana.phone, DEMO_PATIENTS.ana.code)
    const before = await api.me.patient()

    const { record } = await api.me.addCheckIn({ ...EMPTY_CHECKIN, painLevel: 9, bleeding: 'ativo', fever: true })
    expect(record.triage.level).toBe('VERMELHO')

    const med = before.routine.meds[0]
    const taken = await api.me.takeDose(med.id)
    expect(taken.routine.meds[0].takenAt).toHaveLength(med.takenAt.length + 1)
    expect((await api.me.undoDose(med.id)).routine.meds[0].takenAt).toHaveLength(med.takenAt.length)

    // Um novo carregamento do app (mesmo aparelho) mantém os dados.
    vi.resetModules()
    const again = (await import('./api')).api
    expect((await again.me.patient()).checkIns).toHaveLength(before.checkIns.length + 1)
  })
})

describe('cirurgião', () => {
  it('cadastra paciente com código de acesso que funciona no login', async () => {
    const api = await freshApp()
    await api.auth.register({ name: 'Dra. Nova', email: 'nova@clinica.com', phone: '11988887777', password: 'senhasegura1' })
    const { patient, accessCode } = await api.surgeon.createPatient({
      name: 'Paciente Novo',
      phone: '11911112222',
      procedure: 'Extração',
      surgeryDate: new Date().toISOString(),
      dentistName: 'Dra. Nova',
      dentistPhone: '11988887777',
      notes: '',
      status: 'ativo',
      routine: { expectedRecoveryDays: 7, returnVisit: null, meds: [], careTips: [] },
    })
    expect(accessCode).toMatch(/^\d{6}$/)
    // Cada cirurgião só vê os próprios pacientes.
    expect((await api.surgeon.listPatients()).map((p) => p.id)).toEqual([patient.id])
    await api.auth.logout()
    expect((await api.auth.loginPatient('11911112222', accessCode)).session.role).toBe('paciente')
  })

  it('valida os dados do cadastro', async () => {
    const api = await freshApp()
    await expect(api.auth.register({ name: '', email: 'x', phone: '1', password: '123' })).rejects.toMatchObject({ status: 400 })
  })
})

describe('db.json publicado', () => {
  it('mescla um db.json novo sem perder check-ins feitos no aparelho', async () => {
    const api = await freshApp()
    await api.auth.loginPatient(DEMO_PATIENTS.ana.phone, DEMO_PATIENTS.ana.code)
    await api.me.addCheckIn(EMPTY_CHECKIN)
    const withLocal = (await api.me.patient()).checkIns.length

    // O cirurgião publica uma nova versão com um paciente a mais.
    published = structuredClone(published)
    published.revision = new Date(Date.now() + 1000).toISOString()
    published.patients.push({ ...published.patients[0], id: 'novo-paciente', checkIns: [], phone: '11900000000' })

    vi.resetModules()
    const again = (await import('./api')).api
    expect((await again.me.patient()).checkIns).toHaveLength(withLocal)
    await again.auth.logout()
    await again.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    expect(await again.surgeon.listPatients()).toHaveLength(5)
  })

  it('exporta e importa o banco, e restaura o do site', async () => {
    const api = await freshApp()
    await api.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    const [first] = await api.surgeon.listPatients()
    await api.surgeon.deletePatient(first.id)
    const exported = await api.data.exportJson()
    expect(JSON.parse(exported).patients).toHaveLength(3)

    await api.data.reset()
    await api.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    expect(await api.surgeon.listPatients()).toHaveLength(4)

    await api.data.importJson(exported)
    await api.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    expect(await api.surgeon.listPatients()).toHaveLength(3)
    await expect(api.data.importJson('{"x":1}')).rejects.toMatchObject({ status: 400 })
  })
})

describe('correções da revisão', () => {
  const newPatient = (over: Record<string, unknown> = {}) => ({
    name: 'Paciente Teste',
    phone: '11911112222',
    procedure: 'Extração',
    surgeryDate: new Date().toISOString(),
    dentistName: 'Dr. Teste',
    dentistPhone: '11999887766',
    notes: '',
    status: 'ativo' as const,
    routine: { expectedRecoveryDays: 7, returnVisit: null, meds: [], careTips: [] },
    ...over,
  })

  it('paciente excluído não volta quando um db.json publicado é mesclado', async () => {
    const api = await freshApp()
    await api.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    const [first] = await api.surgeon.listPatients()
    await api.surgeon.deletePatient(first.id)

    published = structuredClone(published) // ainda contém o paciente excluído
    published.revision = new Date(Date.now() + 1000).toISOString()
    vi.resetModules()
    const again = (await import('./api')).api
    await again.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    await new Promise((r) => setTimeout(r, 20)) // a conferência do db.json roda em segundo plano
    expect((await again.surgeon.listPatients()).map((p) => p.id)).not.toContain(first.id)
  })

  it('novo código de acesso não é desfeito por um db.json com o cadastro antigo', async () => {
    const api = await freshApp()
    await api.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    const [first] = await api.surgeon.listPatients()
    const { accessCode } = await api.surgeon.newAccessCode(first.id)
    published.revision = new Date(Date.now() + 1000).toISOString()
    published.demo = false
    vi.resetModules()
    const again = (await import('./api')).api
    await again.auth.logout()
    await again.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    await new Promise((r) => setTimeout(r, 20))
    await again.auth.logout()
    expect((await again.auth.loginPatient(first.phone, accessCode)).session.role).toBe('paciente')
  })

  it('o login busca o db.json de novo antes de recusar um cadastro recém-publicado', async () => {
    const api = await freshApp()
    await api.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password) // aparelho já tem dados locais

    published = structuredClone(published)
    published.revision = new Date(Date.now() + 1000).toISOString()
    const ana = published.patients.find((p) => p.phone === DEMO_PATIENTS.ana.phone)!
    published.patients.push({ ...ana, id: 'recem-publicado', phone: '11900001111', createdAt: ana.createdAt })
    await api.auth.logout()
    const session = await api.auth.loginPatient('11900001111', DEMO_PATIENTS.ana.code)
    expect(session.session.role).toBe('paciente')
  })

  it('telefone com +55 é guardado como DDD + número', async () => {
    const api = await freshApp()
    await api.auth.register({ name: 'Dra. Fone', email: 'fone@clinica.com', phone: '+55 (11) 98888-7777', password: 'senhasegura1' })
    const { patient } = await api.surgeon.createPatient(newPatient({ phone: '+55 (11) 91111-2222', dentistPhone: '5511988887777' }))
    expect(patient.phone).toBe('11911112222')
    expect(patient.dentistPhone).toBe('11988887777')
  })

  it('exige nome e telefone do cirurgião responsável', async () => {
    const api = await freshApp()
    await api.auth.register({ name: 'Dra. Fone', email: 'fone@clinica.com', phone: '11988887777', password: 'senhasegura1' })
    await expect(api.surgeon.createPatient(newPatient({ dentistPhone: '', dentistName: '' }))).rejects.toMatchObject({ status: 400 })
  })

  it('recusa importar cadastros incompletos e encerra a sessão ao importar ou restaurar', async () => {
    const api = await freshApp()
    await api.auth.loginSurgeon(DEMO_SURGEON.email, DEMO_SURGEON.password)
    const broken = { ...published, patients: [{ id: 'x', name: 'X', phone: '1', surgeonId: 's', accessCodeHash: 'h' }] }
    await expect(api.data.importJson(JSON.stringify(broken))).rejects.toMatchObject({ status: 400 })

    await api.data.reset()
    await expect(api.auth.me()).rejects.toMatchObject({ status: 401 })
  })
})
