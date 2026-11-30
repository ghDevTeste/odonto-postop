import { Download, RotateCcw, Send, Upload } from 'lucide-react'
import { useRef } from 'react'
import { buttonStyles, cn } from '../lib/styles'
import { useSurgeonStore } from '../store/SurgeonStore'
import { Modal } from './ui'

/** Explica, em linguagem simples, como os cadastros chegam aos pacientes e como guardar uma cópia de segurança. */
export default function DataDialog({ onClose }: { onClose: () => void }) {
  const { exportDb, shareDb, canShareDb, importDb, resetDb } = useSurgeonStore()
  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <Modal title="Cópia de segurança" subtitle="Guarde seus dados com segurança" onClose={onClose}>
      <div className="space-y-6 text-sm text-slate-600 dark:text-slate-300">
        <section className="space-y-3">
          <h3 className="font-extrabold text-slate-900 dark:text-white">Cópia de segurança</h3>
          <p>
            Seus pacientes ficam guardados neste aparelho. Salve uma cópia de vez em quando: se trocar de celular ou
            limpar os dados do navegador, você consegue recuperá-la.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button onClick={() => void exportDb()} className={buttonStyles.primary}>
              <Download className="size-4" />
              Salvar cópia
            </button>
            {canShareDb && (
              <button onClick={() => void shareDb()} className={buttonStyles.whatsapp}>
                <Send className="size-4" />
                Enviar a cópia
              </button>
            )}
          </div>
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
          <h3 className="font-extrabold text-slate-900 dark:text-white">Voltar ao início</h3>
          <p>
            Apaga o que você cadastrou ou alterou neste aparelho e volta ao conteúdo original do app. Salve uma cópia antes,
            se quiser guardar seus dados.
          </p>
          <button
            onClick={() => {
              if (
                confirm(
                  'Apagar os dados deste aparelho e voltar ao início? Pacientes e check-ins que você não salvou em uma cópia serão perdidos.',
                )
              ) {
                onClose()
                void resetDb()
              }
            }}
            className={cn(buttonStyles.secondary, 'w-full text-rose-700 sm:w-auto dark:text-rose-300')}
          >
            <RotateCcw className="size-4" />
            Apagar dados deste aparelho
          </button>
        </section>
      </div>
    </Modal>
  )
}
