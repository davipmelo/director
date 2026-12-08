// Aplicar um modelo de etapas a um projeto que já existe (acrescenta às etapas atuais).
import { useState } from 'react'
import type { Modelo } from '@director/core'
import { supabase } from './supabase'
import { useConsulta } from './dados'
import { useHistorico, type Escritor } from './historico'
import { Botao, Modal } from './ui'

/** Cria as etapas de um modelo num projeto, dentro de uma ação desfazível. */
export async function criarEtapasDoModelo(e: Escritor, projetoId: string, modelo: Modelo, primeiraOrdem: number) {
  await e.criar(
    'etapas',
    modelo.etapas.map((et, i) => ({
      projeto_id: projetoId,
      nome: et.nome,
      automatica: et.automatica ?? null,
      ordem: primeiraOrdem + i
    }))
  )
}

export function AplicarModelo({
  projetoId,
  proximaOrdem,
  aoFechar
}: {
  projetoId: string
  proximaOrdem: number
  aoFechar: (erro: string | null) => void
}) {
  const h = useHistorico()
  const { dados: modelos } = useConsulta<Modelo[]>(() => supabase.from('modelos').select('*').order('nome'), [], ['modelos'])
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const modelo = modelos?.find((m) => m.id === escolhido)

  async function aplicar() {
    if (!modelo) return
    setSalvando(true)
    const falha = await h.fazer(`modelo “${modelo.nome}” aplicado`, (e) =>
      criarEtapasDoModelo(e, projetoId, modelo, proximaOrdem)
    )
    aoFechar(falha)
  }

  return (
    <Modal titulo="Aplicar modelo de etapas" aoFechar={() => aoFechar(null)}>
      <div className="flex flex-col gap-3">
        <p className="text-suave">
          As etapas do modelo entram <b className="font-medium text-texto">depois</b> das que o projeto já tem. Nada é apagado.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(modelos ?? []).map((m) => (
            <button
              key={m.id}
              onClick={() => setEscolhido(m.id)}
              className={`rounded-md border px-3 py-2 text-left ${
                escolhido === m.id ? 'border-destaque/60 bg-destaque/10' : 'border-borda hover:bg-elevado'
              }`}
            >
              <div className="font-medium">{m.nome}</div>
              <div className="text-[12px] text-apagado">{m.etapas.length} etapas</div>
            </button>
          ))}
        </div>
        {modelo && (
          <ol className="max-h-48 list-decimal overflow-auto rounded-md border border-borda bg-fundo py-2 pr-3 pl-8 text-[12px] text-suave">
            {modelo.etapas.map((et, i) => (
              <li key={i}>{et.nome}</li>
            ))}
          </ol>
        )}
        <div className="flex justify-end gap-2">
          <Botao onClick={() => aoFechar(null)}>Cancelar</Botao>
          <Botao principal desabilitado={!modelo || salvando} onClick={aplicar}>
            Aplicar
          </Botao>
        </div>
      </div>
    </Modal>
  )
}
