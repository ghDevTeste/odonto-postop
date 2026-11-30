import { ChevronLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import PatientEditor from '../components/PatientEditor'
import { Card, PageHeader } from '../components/ui'
import { toInput } from '../lib/patient'
import { useAuth } from '../store/AuthStore'
import { useSurgeonStore } from '../store/SurgeonStore'
import type { PatientInput } from '../types'

/** Cadastro (/dentista/novo) e edição (/dentista/paciente/:id/editar) de paciente e rotina. */
export default function PatientFormPage() {
  const { id } = useParams()
  const { surgeon, patients, createPatient, updatePatient } = useSurgeonStore()
  const { notify } = useAuth()
  const navigate = useNavigate()
  const existing = id ? patients.find((p) => p.id === id) : undefined

  // Valores iniciais calculados uma única vez, para não sobrescrever o rascunho em atualizações automáticas.
  const [initial] = useState<PatientInput | null>(() => {
    if (existing) return toInput(existing)
    if (id) return null
    const surgeryDate = new Date().toISOString()
    return {
      name: '',
      phone: '',
      procedure: '',
      surgeryDate,
      dentistName: surgeon.name,
      dentistPhone: surgeon.phone,
      notes: '',
      status: 'ativo',
      routine: { expectedRecoveryDays: 7, returnVisit: null, meds: [], careTips: [] },
    }
  })

  const back = existing ? `/dentista/paciente/${existing.id}` : '/dentista'

  if (!initial)
    return (
      <Card className="mx-auto max-w-md text-center text-sm text-slate-500">
        Paciente não encontrado. <Link to="/dentista" className="font-bold text-teal-600">Voltar ao portal</Link>
      </Card>
    )

  const submit = async (input: PatientInput) => {
    if (existing) {
      await updatePatient(existing.id, input)
      notify('Rotina atualizada')
      navigate(back)
    } else {
      const { patient, accessCode } = await createPatient(input)
      notify('Paciente cadastrado')
      // O código só é conhecido agora; a ficha o exibe para ser enviado ao paciente.
      navigate(`/dentista/paciente/${patient.id}`, { state: { accessCode } })
    }
  }

  return (
    <div className="mx-auto max-w-3xl animate-fade-in space-y-5">
      <Link to={back} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-teal-600">
        <ChevronLeft className="size-4" />
        Voltar
      </Link>
      <PageHeader
        title={existing ? `Editar ${existing.name.split(' ')[0]}` : 'Novo paciente'}
        subtitle={
          existing
            ? 'Depois de salvar, toque em “Enviar atualização” na ficha do paciente para ele receber as mudanças.'
            : 'Cadastre o paciente e monte a rotina pós-cirúrgica dele.'
        }
      />
      <PatientEditor
        initial={initial}
        isNew={!existing}
        submitLabel={existing ? 'Salvar alterações' : 'Cadastrar paciente'}
        onSubmit={submit}
        onCancel={() => navigate(back)}
      />
    </div>
  )
}
