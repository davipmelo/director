import { useState } from 'react'
import { tamanhoLegivel, type Copia, type EstadoCopia, type PapelCopia } from '@director/core'
import { useEquipe } from './dados'
import { useSincronizacao } from './sincronizacao'
import { Alerta, Dica, Mensagem, PilulaTipo, Seletor, quando } from './ui'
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

/**
 * Cartão "Onde está" na tela do projeto (ao lado dos dados). Os problemas de backup
 * aparecem como um "!" discreto no título; o detalhe vem ao passar o mouse.
 */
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
    <section className="overflow-hidden rounded-lg border border-borda bg-painel">
      <div className="flex h-10 items-center gap-2 border-b border-borda bg-elevado/40 px-3.5">
        <h2 className="font-semibold">Onde está</h2>
        {problemas.length > 0 && (
          <Alerta
            texto={
              <ol className="flex flex-col gap-1">
                {problemas.map((p, i) => (
                  <li key={p} className="flex gap-1.5">
                    <span className="shrink-0 text-apagado tabular-nums">{i + 1}.</span>
                    <span>{p}</span>
                  </li>
                ))}
              </ol>
            }
          />
        )}
        <div className="flex-1" />
        {s.disponivel && (
          <button onClick={() => setVinculando(true)} className="rounded-md px-1.5 py-0.5 text-[12px] text-destaque hover:bg-elevado">
            + Vincular pasta
          </button>
        )}
      </div>
      {erro && (
        <div className="p-2">
          <Mensagem tipo="erro">{erro}</Mensagem>
        </div>
      )}
      {copias.length === 0 && (
        <div className="px-3.5 py-3 text-[12px] leading-relaxed text-apagado">
          Ainda não sabemos em que disco está. {s.disponivel ? 'Conecte o disco e use “Vincular pasta”.' : 'Vincule a pasta num Mac.'}
        </div>
      )}
      <div className="divide-y divide-borda/70">
        {copias.map((c) => {
          const disco = s.discos.find((d) => d.id === c.disco_id)
          const conectado = disco ? !!s.volumeDoDisco(disco.id) : false
          const medindoAgora = s.medindo?.copiaId === c.id
          return (
            <div key={c.id} className={`px-3.5 py-2.5 ${c.presente ? '' : 'opacity-50'}`}>
              <div className="flex items-center gap-2">
                {disco && <PilulaTipo tipo={disco.tipo} />}
                <Dica
                  className="min-w-0"
                  texto={
                    <>
                      <div className="font-mono text-[11px] break-all">{c.caminho_relativo}</div>
                      <div className="mt-1 text-apagado">
                        conferido {quando(c.verificado_em)}
                        {c.verificado_por && ` por ${porId.get(c.verificado_por)?.nome.split(' ')[0] ?? '?'}`}
                      </div>
                    </>
                  }
                >
                  <span className="truncate font-medium">{disco?.nome ?? '…'}</span>
                </Dica>
                {conectado && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" title="Conectado agora" />}
                <span className="flex-1" />
                <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-suave tabular-nums">
                  {medindoAgora ? (
                    <span className="text-destaque">conferindo…</span>
                  ) : (
                    <>
                      {tamanhoLegivel(c.tamanho_bytes)}
                      {c.qtd_arquivos !== null && (
                        <>
                          <span className="h-1 w-1 rounded-full bg-apagado" />
                          <span title="Arquivos na pasta">{c.qtd_arquivos.toLocaleString('pt-BR')} itens</span>
                        </>
                      )}
                    </>
                  )}
                </span>
              </div>
              {!c.presente && <div className="mt-1 text-[11px] text-red-300">pasta não encontrada no disco</div>}
              <div className="mt-1.5 flex items-center gap-1.5">
                <Seletor<PapelCopia>
                  valor={c.papel}
                  opcoes={[
                    { id: 'trabalho', nome: 'Trabalho' },
                    { id: 'arquivo', nome: 'Arquivo' }
                  ]}
                  aoMudar={(v) => v && salvar(c.id, { papel: v })}
                  className="py-0.5 text-[12px]"
                />
                <Seletor<EstadoCopia>
                  valor={c.estado}
                  opcoes={[
                    { id: 'bruto', nome: 'Só bruto' },
                    { id: 'completo', nome: 'Completa' }
                  ]}
                  aoMudar={(v) => v && salvar(c.id, { estado: v })}
                  className={`py-0.5 text-[12px] ${c.estado === 'completo' ? 'text-emerald-300' : 'text-amber-300'}`}
                />
                <button
                  role="checkbox"
                  aria-checked={c.parcial}
                  onClick={() => salvar(c.id, { parcial: !c.parcial })}
                  title="Marque se esta pasta tem só uma parte do projeto"
                  className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[12px] ${
                    c.parcial ? 'border-amber-500/40 bg-amber-500/10 text-amber-300' : 'border-borda bg-painel text-suave hover:border-apagado'
                  }`}
                >
                  <span
                    className={`flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border text-[9px] leading-none ${
                      c.parcial ? 'border-amber-400 bg-amber-400 text-black' : 'border-apagado'
                    }`}
                  >
                    {c.parcial && '✓'}
                  </span>
                  Só parte
                </button>
              </div>
            </div>
          )
        })}
      </div>
      {vinculando && <ModalEscolherPasta projeto={projeto} aoFechar={() => setVinculando(false)} />}
    </section>
  )
}
