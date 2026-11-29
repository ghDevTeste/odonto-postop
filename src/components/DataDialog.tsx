import { Download, RotateCcw, Send, Upload } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { buttonStyles, cn } from '../lib/styles'
import { useSurgeonStore } from '../store/SurgeonStore'
import { Modal } from './ui'

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-black text-white">
        {n}
      </span>
      <span>{children}</span>
    </li>
  )
}

/** Explica, em linguagem simples, como os cadastros chegam aos pacientes e como guardar uma cópia de segurança. */
export default function DataDialog({ onClose }: { onClose: () => void }) {
  const { exportDb, shareDb, canShareDb, importDb, resetDb } = useSurgeonStore()
  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <Modal title="Dados e publicação" subtitle="Como seus pacientes recebem o acesso" onClose={onClose}>
      <div className="space-y-6 text-sm text-slate-600 dark:text-slate-300">
        <section className="space-y-3">
          <h3 className="font-extrabold text-slate-900 dark:text-white">Publicar para os pacientes</h3>
          <p>
            Os pacientes que você cadastrou neste aparelho só conseguem entrar no app depois que as informações forem
            publicadas. É rápido:
          </p>
          <ol className="space-y-3">
            <Step n={1}>
              Toque em <strong>Salvar arquivo de dados</strong>. O arquivo é guardado neste aparelho.
            </Step>
            <Step n={2}>
              Envie o arquivo para a pessoa que cuida do site da clínica (por WhatsApp ou e-mail). Ela atualiza o site.
            </Step>
            <Step n={3}>
              Espere cerca de 2 minutos e avise o paciente: ele já pode entrar com o telefone e o código de acesso.
            </Step>
          </ol>
          <div className="grid gap-2 sm:grid-cols-2">
            <button onClick={() => void exportDb()} className={buttonStyles.primary}>
              <Download className="size-4" />
              Salvar arquivo de dados
            </button>
            {canShareDb && (
              <button onClick={() => void shareDb()} className={buttonStyles.whatsapp}>
                <Send className="size-4" />
                Enviar o arquivo
              </button>
            )}
          </div>
        </section>

        <section className="space-y-2 border-t border-slate-100 pt-5 dark:border-slate-800">
          <h3 className="font-extrabold text-slate-900 dark:text-white">Cópia de segurança</h3>
          <p>
            O arquivo salvo acima também é a sua cópia de segurança. Se trocar de celular ou perder os dados, use o
            botão abaixo para recuperar uma cópia.
          </p>
          <button onClick={() => fileInput.current?.click()} className={cn(buttonStyles.secondary, 'w-full sm:w-auto')}>
            <Upload className="size-4" />
            Recuperar uma cópia de segurança
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (
                file &&
                confirm(
                  'Recuperar esta cópia? Tudo o que está neste aparelho será substituído pelo conteúdo da cópia. Pacientes cadastrados aqui que não estiverem nela serão perdidos.',
                )
              ) {
                onClose()
                void importDb(file)
              }
            }}
          />
        </section>

        <section className="space-y-2 border-t border-slate-100 pt-5 dark:border-slate-800">
          <h3 className="font-extrabold text-slate-900 dark:text-white">Desfazer o que ainda não foi publicado</h3>
          <p>
            Apaga o que você cadastrou ou alterou neste aparelho e ainda não foi publicado, e volta ao conteúdo que está
            hoje no site. Salve o arquivo de dados antes, se quiser guardar uma cópia.
          </p>
          <button
            onClick={() => {
              if (
                confirm(
                  'Desfazer tudo o que ainda não foi publicado neste aparelho? Pacientes e check-ins não publicados serão perdidos.',
                )
              ) {
                onClose()
                void resetDb()
              }
            }}
            className={cn(buttonStyles.secondary, 'w-full text-rose-700 sm:w-auto dark:text-rose-300')}
          >
            <RotateCcw className="size-4" />
            Desfazer alterações deste aparelho
          </button>
        </section>
      </div>
    </Modal>
  )
}
