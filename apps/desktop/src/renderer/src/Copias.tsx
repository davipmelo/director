import { useState } from 'react'
import { tamanhoLegivel, type Copia, type EstadoCopia, type PapelCopia } from '@director/core'
import { supabase } from './supabase'
import { escrever, useEquipe } from './dados'
import { useSincronizacao } from './sincronizacao'
import { Botao, Mensagem, PilulaTipo, Secao, Seletor, quando } from './ui'
import { ModalEscolherPasta } from './Discos'
import { descrever, useHistorico } from './historico'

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

  const h = useHistorico()
  async function salvar(id: string, campos: Partial<Copia>) {
    const disco = s.discos.find((d) => d.id === copias.find((c) => c.id === id)?.disco_id)
    setErro(await h.editar('copias', id, campos, descrever(campos, `${projeto.nome} em ${disco?.nome ?? 'disco'}`)))
    s.recarregarCopias()
  }

  return (
    <>
      {(problemas.length > 0 || erro) && (
        <div className="mt-8 flex flex-col gap-1">
          {problemas.map((p) => (
            <Mensagem key={p} tipo="aviso">
              {p}
            </Mensagem>
          ))}
          {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        </div>
      )}
      <Secao
        className={problemas.length > 0 || erro ? 'mt-2' : 'mt-8'}
        titulo="Onde está"
        detalhe={`${copias.filter((c) => c.presente).length} ${copias.length === 1 ? 'cópia' : 'cópias'}`}
        acoes={s.disponivel && <Botao onClick={() => setVinculando(true)}>Vincular pasta…</Botao>}
      >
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
            <div key={c.id} className={`px-4 py-2.5 ${c.presente ? '' : 'opacity-50'}`}>
              <div className="flex items-center gap-2">
                {disco && <PilulaTipo tipo={disco.tipo} />}
                <span className="truncate font-medium">{disco?.nome ?? '…'}</span>
                {conectado && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" title="Conectado agora" />}
                {!c.presente && <span className="shrink-0 text-[11px] text-red-300">pasta não encontrada</span>}
                <div className="flex-1" />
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
                <label className="flex shrink-0 items-center gap-1 text-[12px] text-suave" title="Marque se esta pasta tem só uma parte do projeto">
                  <input type="checkbox" checked={c.parcial} onChange={(e) => salvar(c.id, { parcial: e.target.checked })} />
                  parte
                </label>
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] text-apagado">
                <span className="min-w-0 flex-1 truncate font-mono" title={c.caminho_relativo}>
                  {c.caminho_relativo}
                </span>
                {medindoAgora ? (
                  <span className="shrink-0 text-destaque">conferindo…</span>
                ) : (
                  <span className="shrink-0 whitespace-nowrap">
                    <span className="text-suave">{tamanhoLegivel(c.tamanho_bytes)}</span>
                    {c.qtd_arquivos !== null && ` · ${c.qtd_arquivos.toLocaleString('pt-BR')} arquivos`}
                    {' · '}conferido {quando(c.verificado_em)}
                    {c.verificado_por && ` por ${porId.get(c.verificado_por)?.nome.split(' ')[0] ?? '?'}`}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </Secao>
      {vinculando && <ModalEscolherPasta projeto={projeto} aoFechar={() => setVinculando(false)} />}
    </>
  )
}
