/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_CHECKIN } from '../data/defaults'
import type { DbData } from './dbTypes'
import { decodeShare, encodeShare, extractToken } from './share'

const baseline = JSON.parse(readFileSync(new URL('../../public/db.json', import.meta.url), 'utf8')) as DbData
let published: DbData

/** Abre o app em um "aparelho" (cada aparelho tem o seu próprio armazenamento). */
async function openDevice(storage: Map<string, string>) {
  vi.resetModules()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  })
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(published)))
  vi.stubGlobal('window', { location: { origin: 'https://exemplo.github.io', pathname: '/odonto-postop/' } })
  return (await import('./api')).api
}

const tokenOf = (link: string) => extractToken(link)!

const SURGEON = { name: 'Dra. Link', email: 'link@clinica.com', phone: '11988887777', password: 'senhasegura1' }

beforeEach(() => {
  // site sem nenhum cadastro: tudo vem dos links
  published = { ...structuredClone(baseline), demo: false, surgeons: [], patients: [], deleted: [] }
})

describe('link de compartilhamento', () => {
  it('codifica e decodifica, e acha o link dentro de uma mensagem colada', async () => {
    const token = await encodeShare({ t: 'checkin', patientId: 'p1', patientName: 'Ana', checkIns: [], doses: {} })
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
    expect((await decodeShare(token)).t).toBe('checkin')
    const message = `*Check-in — Ana*\nDor: 3/10\n\nToque para receber no app: https://x.github.io/app/#/receber?d=${token}`
    expect(extractToken(message)).toBe(token)
    await expect(decodeShare('abc')).rejects.toMatchObject({ status: 400 })
  })
})

describe('cirurgião e paciente em aparelhos diferentes', () => {
  const newPatient = {
    name: 'Paciente Link',
    phone: '11911112222',
    procedure: 'Extração',
    surgeryDate: new Date().toISOString(),
    dentistName: 'Dra. Link',
    dentistPhone: '11988887777',
    notes: 'anotação interna',
    status: 'ativo' as const,
    routine: {
      expectedRecoveryDays: 7,
      returnVisit: null,
      meds: [
        {
          id: 'm1',
          name: 'Amoxicilina',
          dose: '500 mg',
          type: 'Antibiótico',
          color: 'indigo' as const,
          intervalHours: 8,
          asNeeded: false,
          startDate: '',
          totalDays: 7,
          takenAt: [],
        },
      ],
      careTips: [{ id: 't1', fromDay: 1, toDay: 2, text: 'Compressa fria' }],
    },
  }

  /** Cirurgião cadastra um paciente e gera o link; devolve o link e o código de acesso. */
  async function surgeonSendsPatient(surgeonDevice: Map<string, string>) {
    const api = await openDevice(surgeonDevice)
    await api.auth.register(SURGEON)
    const { patient, accessCode } = await api.surgeon.createPatient(newPatient)
    return { patient, accessCode, link: await api.share.patientLink(patient.id) }
  }

  it('o cadastro chega ao paciente por link e o check-in volta ao cirurgião por link', async () => {
    const surgeonDevice = new Map<string, string>()
    const { patient, accessCode, link } = await surgeonSendsPatient(surgeonDevice)
    expect(link).toContain('#/receber?d=')
    expect(link.length).toBeLessThan(3000)

    // paciente abre o link em outro aparelho e entra com o código
    let api = await openDevice(new Map())
    expect(await api.share.receive(tokenOf(link))).toMatchObject({ kind: 'patient', phone: '11911112222' })
    expect((await api.auth.loginPatient('11911112222', accessCode)).session.role).toBe('paciente')
    expect((await api.me.patient()).routine.careTips).toHaveLength(1)

    // faz check-in, toma uma dose e gera o link do acompanhamento
    const { record } = await api.me.addCheckIn({ ...EMPTY_CHECKIN, painLevel: 9, bleeding: 'ativo', fever: true })
    await api.me.takeDose('m1')
    const progressLink = await api.share.progressLink()

    // cirurgião recebe no aparelho dele
    api = await openDevice(surgeonDevice)
    await api.auth.loginSurgeon(SURGEON.email, SURGEON.password)
    expect(await api.share.receive(tokenOf(progressLink))).toMatchObject({ kind: 'checkin', added: 1, patientId: patient.id })
    const [mine] = await api.surgeon.listPatients()
    expect(mine.checkIns[0].id).toBe(record.id)
    expect(mine.checkIns[0].triage.level).toBe('VERMELHO') // recalculada no aparelho do cirurgião
    expect(mine.routine.meds[0].takenAt).toHaveLength(1)
    expect(mine.notes).toBe('anotação interna') // as anotações ficam só no aparelho do cirurgião

    // receber de novo não duplica
    expect(await api.share.receive(tokenOf(progressLink))).toMatchObject({ added: 0 })
    expect((await api.surgeon.listPatients())[0].checkIns).toHaveLength(1)
  })

  it('as anotações internas não vão no link do paciente', async () => {
    const { link } = await surgeonSendsPatient(new Map())
    const payload = await decodeShare(tokenOf(link))
    expect(payload.t === 'patient' && payload.patient.notes).toBe('')
  })

  it('o paciente logado que abre um link de check-in recebe erro e continua logado', async () => {
    const { accessCode, link } = await surgeonSendsPatient(new Map())
    const api = await openDevice(new Map())
    await api.share.receive(tokenOf(link))
    await api.auth.loginPatient('11911112222', accessCode)
    const progress = await api.share.progressLink()

    await expect(api.share.receive(tokenOf(progress))).rejects.toMatchObject({ status: 401 })
    expect((await api.auth.me()).session.role).toBe('paciente')
  })

  it('check-in de um paciente que não está neste aparelho é recusado com instrução', async () => {
    const { accessCode, link } = await surgeonSendsPatient(new Map())
    let api = await openDevice(new Map())
    await api.share.receive(tokenOf(link))
    await api.auth.loginPatient('11911112222', accessCode)
    const progress = await api.share.progressLink()

    // outra cirurgiã, em outro aparelho, não tem este paciente
    api = await openDevice(new Map())
    await api.auth.register({ ...SURGEON, email: 'outra@clinica.com' })
    await expect(api.share.receive(tokenOf(progress))).rejects.toMatchObject({ status: 404 })
  })
})
