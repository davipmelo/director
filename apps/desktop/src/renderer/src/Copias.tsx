import { useState } from 'react'
import { tamanhoLegivel, type Copia, type EstadoCopia, type PapelCopia } from '@director/core'
import { supabase } from './supabase'
import { escrever, useEquipe } from './dados'
import { useSincronizacao } from './sincronizacao'
import { Botao, Mensagem, PilulaTipo, Seletor, quando } from './ui'
import { ModalEscolherPasta } from './Discos'

/** Problemas de backup de um projeto, a partir das cópias. */
export function problemasDasCopias(copias: Copia[]): string[] {
  const presentes = copias.filter((c) => c.presente)
  const problemas: string[] = []
  const discosDistintos = new Set(presentes.map((c) => c.disco_id))
  if (presentes.length > 0 && discosDistintos.size < 2) problemas.push('Cópia única: o projeto só está em um disco.')
  const medidas = presentes.filter((c) => !c.parcial && c.estado === 'completo' && c.tamanho_bytes !== null)
  for (let i = 0; i < medidas.length; i++)
    for (let j = i + 1; j < medidas.length; j++)
      if (medidas[i].tamanho_bytes !== medidas[j].tamanho_bytes || medidas[i].qtd_arquivos !== medidas[j].qtd_arquivos) {
        problemas.push('Cópias completas com tamanho ou quantidade de arquivos diferentes.')
        i = medidas.length
        break
      }
  if (presentes.some((c) => c.parcial)) problemas.push('Há cópia dividida em partes: confira à mão se está tudo lá.')
  return problemas
}

/** Seção "Onde está" na tela do projeto. */
export function Copias({ projeto }: { projeto: { id: string; nome: string; status: string } }) {
  const s = useSincronizacao()
  const { porId } = useEquipe()
  const [erro, setErro] = useState<string | null>(null)
  const [vinculando, setVinculando] = useState(false)
  const copias = s.copias.filter((c) => c.projeto_id === projeto.id)
  const problemas = problemasDasCopias(copias)
  if (['entregue', 'arquivado'].includes(projeto.status) && !copias.some((c) => c.presente && c.papel === 'arquivo' && c.estado === 'completo'))
    problemas.unshift('Projeto entregue, mas ainda sem cópia de arquivo completa num HD.')

  async function salvar(id: string, campos: Partial<Copia>) {
    setErro(await escrever(supabase.from('copias').update(campos).eq('id', id)))
    s.recarregarCopias()
  }

  return (
    <section className="mt-8">
      <div className="mb-2 flex items-center gap-2">
        <span className="h-3 w-1 rounded-full bg-teal-400" />
        <h2 className="font-medium">Onde está</h2>
        <span className="text-apagado">{copias.filter((c) => c.presente).length} {copias.length === 1 ? 'cópia' : 'cópias'}</span>
        <div className="flex-1" />
        {s.disponivel && <Botao onClick={() => setVinculando(true)}>Vincular pasta…</Botao>}
      </div>

      {problemas.length > 0 && (
        <div className="mb-2 flex flex-col gap-1">
          {problemas.map((p) => (
            <Mensagem key={p} tipo="aviso">
              {p}
            </Mensagem>
          ))}
        </div>
      )}
      {erro && <div className="mb-2"><Mensagem tipo="erro">{erro}</Mensagem></div>}

      <div className="overflow-hidden rounded-lg border border-borda bg-painel">
        {copias.length === 0 && (
          <div className="p-4 text-suave">
            Ainda não sabemos em que disco está este projeto. Conecte o disco e use "Vincular pasta…".
          </div>
        )}
        {copias.map((c) => {
          const disco = s.discos.find((d) => d.id === c.disco_id)
          const conectado = disco ? !!s.volumeDoDisco(disco.id) : false
          const medindoAgora = s.medindo?.copiaId === c.id
          return (
            <div key={c.id} className={`flex items-center gap-3 border-b border-borda/60 px-4 py-2.5 last:border-0 ${c.presente ? '' : 'opacity-50'}`}>
              {disco && <PilulaTipo tipo={disco.tipo} />}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-medium">
                  {disco?.nome ?? '…'}
                  {conectado && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Conectado agora" />}
                  {!c.presente && <span className="text-[11px] font-normal text-red-300">pasta não encontrada</span>}
                </div>
                <div className="truncate font-mono text-[11px] text-apagado">{c.caminho_relativo}</div>
              </div>
              <Seletor<PapelCopia>
                valor={c.papel}
                opcoes={[
                  { id: 'trabalho', nome: 'Trabalho' },
                  { id: 'arquivo', nome: 'Arquivo' }
                ]}
                aoMudar={(v) => v && salvar(c.id, { papel: v })}
                className="text-[12px]"
              />
              <Seletor<EstadoCopia>
                valor={c.estado}
                opcoes={[
                  { id: 'bruto', nome: 'Só bruto' },
                  { id: 'completo', nome: 'Completa' }
                ]}
                aoMudar={(v) => v && salvar(c.id, { estado: v })}
                className={`text-[12px] ${c.estado === 'completo' ? 'text-emerald-300' : 'text-amber-300'}`}
              />
              <label className="flex items-center gap-1 text-[12px] text-suave" title="Marque se esta pasta tem só uma parte do projeto">
                <input type="checkbox" checked={c.parcial} onChange={(e) => salvar(c.id, { parcial: e.target.checked })} />
                parte
              </label>
              <div className="w-32 text-right text-[12px]">
                {medindoAgora ? (
                  <span className="text-destaque">conferindo…</span>
                ) : (
                  <>
                    <div className="text-suave">{tamanhoLegivel(c.tamanho_bytes)}</div>
                    <div className="text-apagado">
                      {c.qtd_arquivos !== null ? `${c.qtd_arquivos.toLocaleString('pt-BR')} arq.` : 'não medido'}
                    </div>
                  </>
                )}
              </div>
              <div className="w-28 text-right text-[11px] text-apagado" title="Última conferência de tamanho">
                conferido {quando(c.verificado_em)}
                {c.verificado_por && <div>{porId.get(c.verificado_por)?.nome}</div>}
              </div>
            </div>
          )
        })}
      </div>
      {vinculando && <ModalEscolherPasta projeto={projeto} aoFechar={() => setVinculando(false)} />}
    </section>
  )
}
