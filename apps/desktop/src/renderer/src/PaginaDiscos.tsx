// Área de discos no meio da janela, em dois modos (botão no topo da tela):
//   Unificado → lista de discos (com resumo no topo) e o disco aberto à direita
//   Por disco → cada SSD e cada HD com a sua própria lista de projetos, um embaixo do outro
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { STATUS_PROJETO, tamanhoLegivel, type Copia, type Disco, type StatusDisco, type TipoDisco } from '@director/core'
import { supabase } from './supabase'
import { escrever, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { useSincronizacao } from './sincronizacao'
import { useNavegacao } from './navegacao'
import { useProjetos, type ProjetoLista } from './Projetos'
import { discoEsquecido, useAlertas } from './Alertas'
import { descrever, useHistorico } from './historico'
import { CampoTexto, ModalRegistrar, PastasDoDisco, StatusMedicao } from './Discos'
import { Alerta, BARRA_STATUS, BarraEspaco, Botao, Mensagem, PilulaTipo, Seletor, quando } from './ui'
import { MOLA, troca, virarPagina } from './movimento'
import { ColunaAjustavel } from './ListaProjetos'

const ehMac = () => window.director.plataforma === 'darwin'

/** Situação de um disco, para cores e etiquetas. */
function useSituacaoDisco() {
  const s = useSincronizacao()
  const a = useAlertas()
  const { porId } = useEquipe()
  return (d: Disco) => {
    const conectado = !!s.volumeDoDisco(d.id)
    const lotando = a.lotando.find((l) => l.disco.id === d.id)
    const quem = d.ultimo_scan_por ? porId.get(d.ultimo_scan_por)?.nome.split(' ')[0] : null
    return {
      conectado,
      lotando,
      esquecido: discoEsquecido(d),
      pastasNovas: conectado ? s.pastasNovas(d.id).length : 0,
      projetos: new Set(s.copias.filter((c) => c.disco_id === d.id && c.presente).map((c) => c.projeto_id)).size,
      visto: conectado ? 'conectado agora' : `visto ${quando(d.ultimo_scan_em)}${quem ? ` com ${quem}` : ''}`
    }
  }
}

// =====================================================================
// Tela de discos: lista à esquerda (com o resumo no topo) e o disco aberto à direita
// =====================================================================
export function TelaDiscos() {
  const n = useNavegacao()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {n.modoDiscos === 'porDisco' ? (
        <motion.div key="porDisco" {...troca} className="absolute inset-0 overflow-y-auto">
          <VisaoPorDisco />
        </motion.div>
      ) : (
        <motion.div key="unificado" {...troca} className="absolute inset-0 flex">
          <TelaUnificada />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Botão do topo da tela Discos para trocar entre os dois modos. */
export function EscolherModoDiscos() {
  const n = useNavegacao()
  return (
    <div className="inline-flex rounded-lg border border-borda bg-painel p-0.5 text-[12px]">
      {(
        [
          ['unificado', 'Unificado'],
          ['porDisco', 'Por disco']
        ] as const
      ).map(([id, nome]) => (
        <button
          key={id}
          onClick={() => n.setModoDiscos(id)}
          className={`relative rounded-md px-2.5 py-0.5 whitespace-nowrap transition-colors ${n.modoDiscos === id ? 'text-texto' : 'text-apagado hover:text-texto'}`}
        >
          {n.modoDiscos === id && <motion.span layoutId="modo-discos" transition={MOLA.rapida} className="absolute inset-0 rounded-md bg-elevado" />}
          <span className="relative">{nome}</span>
        </button>
      ))}
    </div>
  )
}

function TelaUnificada() {
  const n = useNavegacao()
  const s = useSincronizacao()
  const novos = useVolumesNovos()

  // Sempre há um disco aberto: se nenhum (ou se ele sumiu), abre o primeiro da lista.
  const aberto = n.discoAberto
  const existe =
    aberto?.t === 'disco' ? s.discos.some((d) => d.id === aberto.id) : aberto?.t === 'volume' ? novos.some((v) => v.caminho === aberto.caminho) : false
  useEffect(() => {
    if (existe) return
    const primeiro = discosEmOrdem(s.discos)[0]
    if (novos[0]) n.abrirDisco({ t: 'volume', caminho: novos[0].caminho })
    else if (primeiro) n.abrirDisco({ t: 'disco', id: primeiro.id })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existe, s.discos, novos.length])

  const chave = aberto ? (aberto.t === 'disco' ? aberto.id : aberto.caminho) : 'nenhum'
  return (
    <>
      <ListaDiscos />
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={chave} {...virarPagina} className="absolute inset-0 overflow-y-auto">
            {existe && aberto?.t === 'disco' ? (
              <PaginaDisco id={aberto.id} />
            ) : existe && aberto?.t === 'volume' ? (
              <PaginaVolume caminho={aberto.caminho} />
            ) : (
              <div className="flex h-full items-center justify-center p-12 text-center text-suave">
                Nenhum disco registrado ainda. Conecte um HD ou SSD da produtora num Mac com o Director aberto.
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </>
  )
}

function useVolumesNovos() {
  const s = useSincronizacao()
  return s.volumes.filter((v) => !s.ignorados.includes(v.uuid) && (!v.identificacao || !s.discos.some((d) => d.id === v.identificacao!.id)))
}

/** Ativos primeiro; dentro disso SSDs, depois HDs, pelo nome. */
function discosEmOrdem(discos: Disco[]) {
  return [...discos].sort(
    (x, y) =>
      Number(x.status !== 'ativo') - Number(y.status !== 'ativo') ||
      y.tipo.localeCompare(x.tipo) ||
      x.nome.localeCompare(y.nome, 'pt-BR', { numeric: true })
  )
}

function ListaDiscos() {
  const s = useSincronizacao()
  const n = useNavegacao()
  const a = useAlertas()
  const situacao = useSituacaoDisco()
  const novos = useVolumesNovos()
  const [busca, setBusca] = useState('')
  const termo = busca.trim().toLowerCase()
  const discos = discosEmOrdem(s.discos).filter(
    (d) => !termo || `${d.nome} ${d.marca} ${d.finalidade} ${d.observacoes}`.toLowerCase().includes(termo)
  )
  const ativos = s.discos.filter((d) => d.status === 'ativo')
  const somaLivre = (t: TipoDisco) => ativos.filter((d) => d.tipo === t).reduce((x, d) => x + (d.livre_bytes ?? 0), 0)
  const conectados = s.discos.filter((d) => s.volumeDoDisco(d.id)).length

  // Grupos: SSDs, HDs e parados (inativos / com defeito).
  const grupos: [string, Disco[]][] = [
    ['SSDs · trabalho', discos.filter((d) => d.status === 'ativo' && d.tipo === 'SSD')],
    ['HDs · arquivo', discos.filter((d) => d.status === 'ativo' && d.tipo === 'HD')],
    ['Inativos e com defeito', discos.filter((d) => d.status !== 'ativo')]
  ]

  return (
    <ColunaAjustavel chave="director:discos-largura" padrao={320} min={240} max={560}>
      {(largura) => (
        <>
          {/* Resumo de todos os discos */}
          <div className="grid shrink-0 grid-cols-3 gap-px border-b border-borda bg-borda">
            <MiniNumero valor={`${conectados}/${ativos.length}`} rotulo="conectados" cor={conectados ? 'text-emerald-300' : undefined} />
            <MiniNumero valor={tamanhoLegivel(somaLivre('SSD'))} rotulo="livres em SSD" />
            <MiniNumero valor={tamanhoLegivel(somaLivre('HD'))} rotulo="livres em HD" />
          </div>
          {a.copiaUnica.length > 0 && (
            <button
              onClick={() => n.irPara({ t: 'atencao', chave: 'copiaUnica' })}
              className="shrink-0 border-b border-borda px-3 py-1.5 text-left text-[12px] text-amber-300 hover:bg-elevado/50"
            >
              {a.copiaUnica.length} {a.copiaUnica.length === 1 ? 'projeto está' : 'projetos estão'} em um disco só ›
            </button>
          )}
          <div className="shrink-0 border-b border-borda p-2.5">
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setBusca('')}
              placeholder="Buscar disco…"
              spellCheck={false}
              className="w-full rounded-md border border-borda bg-painel px-2.5 py-1 outline-none select-text placeholder:text-apagado focus:border-destaque/70"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pb-3">
            {novos.length > 0 && (
              <GrupoLista titulo="Conectados e não registrados" qtd={novos.length}>
                {novos.map((v) => {
                  const ativo = n.discoAberto?.t === 'volume' && n.discoAberto.caminho === v.caminho
                  return (
                    <ItemLista key={v.caminho} ativo={ativo} aoClicar={() => n.abrirDisco({ t: 'volume', caminho: v.caminho })}>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-sky-500/15 px-1 text-[9px] font-semibold text-sky-300">NOVO</span>
                        <span className="min-w-0 flex-1 truncate">{v.nome}</span>
                        <span className="text-[11px] text-apagado">{tamanhoLegivel(v.capacidade)}</span>
                      </div>
                    </ItemLista>
                  )
                })}
              </GrupoLista>
            )}
            {grupos.map(([titulo, lista]) =>
              lista.length ? (
                <GrupoLista key={titulo} titulo={titulo} qtd={lista.length}>
                  {lista.map((d) => {
                    const x = situacao(d)
                    const ativo = n.discoAberto?.t === 'disco' && n.discoAberto.id === d.id
                    return (
                      <ItemLista key={d.id} ativo={ativo} apagado={d.status !== 'ativo'} aoClicar={() => n.abrirDisco({ t: 'disco', id: d.id })}>
                        <div className="flex items-center gap-2">
                          <PilulaTipo tipo={d.tipo} mini />
                          <span className={`min-w-0 flex-1 truncate ${ativo ? 'font-medium text-texto' : 'text-texto/90'}`}>{d.nome}</span>
                          {x.pastasNovas > 0 && <span title={`${x.pastasNovas} pastas novas`} className="h-1.5 w-1.5 rounded-full bg-sky-400" />}
                          {x.conectado && <span title="Conectado agora" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                          <span className="text-[11px] text-apagado tabular-nums">{tamanhoLegivel(d.livre_bytes)}</span>
                        </div>
                        <BarraEspaco capacidade={d.capacidade_bytes} livre={d.livre_bytes} className="mt-1.5 h-1" />
                        {largura >= 300 && (
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-apagado">
                            <span>
                              {x.projetos} {x.projetos === 1 ? 'projeto' : 'projetos'}
                            </span>
                            <span>·</span>
                            <span className={`min-w-0 flex-1 truncate ${x.conectado ? 'text-emerald-300' : x.esquecido ? 'text-amber-300' : ''}`}>{x.visto}</span>
                            {x.lotando && <span className="text-red-300">lotando</span>}
                          </div>
                        )}
                        {largura >= 420 && (d.marca || d.finalidade) && (
                          <div className="mt-0.5 truncate text-[11px] text-apagado">{[d.marca, d.finalidade].filter(Boolean).join(' · ')}</div>
                        )}
                      </ItemLista>
                    )
                  })}
                </GrupoLista>
              ) : null
            )}
            {!ehMac() && <p className="px-3 pt-3 text-[11px] leading-snug text-apagado">No Windows os discos só são mostrados; a leitura acontece nos Macs.</p>}
          </div>
        </>
      )}
    </ColunaAjustavel>
  )
}

function GrupoLista({ titulo, qtd, children }: { titulo: string; qtd: number; children: ReactNode }) {
  return (
    <div>
      <div className="sticky top-0 z-[1] flex items-center gap-2 bg-fundo/95 px-3 pt-3 pb-1.5 text-[11px] font-semibold tracking-wide text-apagado uppercase backdrop-blur">
        {titulo} <span className="font-normal tabular-nums">{qtd}</span>
      </div>
      {children}
    </div>
  )
}

function ItemLista({ ativo, apagado, aoClicar, children }: { ativo: boolean; apagado?: boolean; aoClicar: () => void; children: ReactNode }) {
  return (
    <button
      onClick={aoClicar}
      className={`relative mx-1.5 block w-[calc(100%-12px)] rounded-md px-2.5 py-2 text-left transition-colors ${ativo ? '' : 'hover:bg-elevado/50'} ${apagado ? 'opacity-55' : ''}`}
    >
      {ativo && <motion.span layoutId="disco-ativo" transition={MOLA.rapida} className="absolute inset-0 rounded-md bg-destaque/15" />}
      <div className="relative">{children}</div>
    </button>
  )
}

function MiniNumero({ valor, rotulo, cor }: { valor: ReactNode; rotulo: string; cor?: string }) {
  return (
    <div className="bg-fundo px-3 py-2">
      <div className={`truncate text-[14px] font-semibold tabular-nums ${cor ?? ''}`}>{valor}</div>
      <div className="truncate text-[10px] text-apagado">{rotulo}</div>
    </div>
  )
}

const PAPEL = { trabalho: 'Trabalho', arquivo: 'Arquivo' }

function PaginaDisco({ id }: { id: string }) {
  const s = useSincronizacao()
  const n = useNavegacao()
  const { perfil } = useSessao()
  const { pessoas } = useEquipe()
  const { projetos } = useProjetos()
  const h = useHistorico()
  const situacao = useSituacaoDisco()
  const [erro, setErro] = useState<string | null>(null)
  const disco = s.discos.find((d) => d.id === id)
  const volume = s.volumeDoDisco(id)

  const copias = useMemo(
    () =>
      s.copias
        .filter((c) => c.disco_id === id)
        .map((c) => ({ c, p: projetos?.find((p) => p.id === c.projeto_id) }))
        .sort((x, y) => Number(y.c.presente) - Number(x.c.presente) || (x.p?.nome ?? '').localeCompare(y.p?.nome ?? '')),
    [s.copias, projetos, id]
  )

  if (!disco) return <div className="p-12 text-center text-suave">Este disco não existe mais no Director.</div>
  const x = situacao(disco)
  const naoVinculadas = (s.pastas.get(id) ?? []).filter((p) => p.pareceProjeto && !p.projetoId).length
  const salvar = async (campos: Partial<Disco>) => {
    setErro(await h.editar('discos', id, campos, descrever(campos, disco.nome)))
    s.recarregarDiscos()
  }

  return (
    <div className="@container">
      <div className="max-w-[1200px] px-7 pt-6 pb-12">
        {/* Cabeçalho */}
        <div className="mb-1 flex items-center gap-2">
          <PilulaTipo tipo={disco.tipo} />
          <span className={`text-[12px] ${x.conectado ? 'text-emerald-300' : x.esquecido ? 'text-amber-300' : 'text-apagado'}`}>{x.visto}</span>
          {x.esquecido && !volume && <Alerta texto="Faz mais de 6 meses que ninguém conecta este disco. Vale conectar para conferir se ele ainda funciona." />}
        </div>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <h2 className="min-w-0 flex-1 truncate text-[24px] font-semibold tracking-tight">{disco.nome}</h2>
          {volume && (
            <div className="flex gap-2">
              <Botao onClick={() => window.director.discos.mostrarNoFinder(volume.caminho, '')}>Abrir no Finder</Botao>
              <Botao onClick={() => s.reconferir(id)}>Conferir tamanhos</Botao>
            </div>
          )}
        </div>

        {/* Espaço */}
        <div className="mb-5 rounded-xl border border-borda bg-painel p-4">
          <div className="mb-2 flex items-baseline gap-2">
            <span className="text-[20px] font-semibold tabular-nums">{tamanhoLegivel(disco.livre_bytes)}</span>
            <span className="text-suave">livres de {tamanhoLegivel(disco.capacidade_bytes)}</span>
            <span className="flex-1" />
            <span className="text-[12px] text-apagado">{disco.formatacao || 'formatação desconhecida'}</span>
          </div>
          <BarraEspaco capacidade={disco.capacidade_bytes} livre={disco.livre_bytes} className="h-2.5" />
          <div className="mt-3 flex gap-6 text-[12px] text-suave">
            <span>
              <b className="font-semibold text-texto">{x.projetos}</b> {x.projetos === 1 ? 'projeto' : 'projetos'}
            </span>
            <span>
              <b className="font-semibold text-texto">{volume ? naoVinculadas : '—'}</b> pastas sem vínculo
              {!volume && <span className="text-apagado"> (conecte o disco para ver)</span>}
            </span>
          </div>
        </div>

        <StatusMedicao />

        {/* Alertas */}
        <AnimatePresence initial={false}>
          {x.lotando && (
            <motion.div key="lotando" {...troca} className="mb-4">
              <Mensagem tipo="erro">
                <div className="mb-1 font-medium">Este disco está lotando.</div>
                {x.lotando.podemSair.length ? (
                  <>
                    {x.lotando.podemSair.length === 1 ? 'Este projeto pode sair' : 'Estes projetos podem sair'} daqui com segurança
                    (entregues e com cópia de arquivo conferida em outro disco). Apague à mão, no Finder:
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {x.lotando.podemSair.map((p) => (
                        <button key={p.id} onClick={() => n.abrirProjeto(p.id)} className="rounded-md bg-red-500/15 px-2 py-0.5 hover:bg-red-500/25">
                          {p.nome}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  'Nenhum projeto daqui está pronto para sair ainda.'
                )}
              </Mensagem>
            </motion.div>
          )}
          {erro && (
            <motion.div key="erro" {...troca} className="mb-4">
              <Mensagem tipo="erro">{erro}</Mensagem>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col gap-6 @4xl:flex-row @4xl:items-start">
          {/* Conteúdo: projetos e pastas */}
          <div className="min-w-0 flex-1">
            <Abas
              valor={n.abaDisco}
              aoMudar={n.setAbaDisco}
              opcoes={[
                ['projetos', `Projetos neste disco`, copias.length],
                ['pastas', 'Pastas sem vínculo', volume ? naoVinculadas : undefined]
              ]}
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={n.abaDisco} {...troca}>
                {n.abaDisco === 'projetos' ? (
                  <TabelaCopias linhas={copias} aoAbrir={n.abrirProjeto} />
                ) : volume ? (
                  <div className="-mx-5 -mt-5">
                    <PastasDoDisco id={id} />
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-borda p-10 text-center text-suave">
                    {ehMac() ? 'Conecte o disco neste Mac para ver e vincular as pastas dele.' : 'As pastas só aparecem num Mac com o disco conectado.'}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Informações */}
          <aside className="shrink-0 @4xl:w-[320px]">
            <div className="mb-2 px-1 text-[11px] font-semibold tracking-wide text-apagado uppercase">Informações</div>
            <div className="rounded-xl border border-borda bg-painel p-3">
              <div className="grid grid-cols-[92px_1fr] items-center gap-x-2 gap-y-1.5">
                <span className="text-suave">Marca</span>
                <CampoTexto valor={disco.marca} aoSalvar={(v) => salvar({ marca: v })} />
                <span className="text-suave">Finalidade</span>
                <CampoTexto valor={disco.finalidade} aoSalvar={(v) => salvar({ finalidade: v })} />
                <span className="text-suave">Responsável</span>
                <Seletor
                  valor={disco.dono_id}
                  opcoes={pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))}
                  aoMudar={(v) => salvar({ dono_id: v })}
                  vazio="—"
                />
                <span className="text-suave">Situação</span>
                <Seletor<StatusDisco>
                  valor={disco.status}
                  opcoes={[
                    { id: 'ativo', nome: 'Ativo' },
                    { id: 'inativo', nome: 'Inativo' },
                    { id: 'defeito', nome: 'Com defeito' }
                  ]}
                  aoMudar={(v) => v && salvar({ status: v })}
                />
                <span className="text-suave">Observações</span>
                <CampoTexto valor={disco.observacoes} aoSalvar={(v) => salvar({ observacoes: v })} />
                <span className="text-suave">Formatação</span>
                <span className="px-2 py-1 text-suave">{disco.formatacao || '—'}</span>
                <span className="text-suave">Última leitura</span>
                <span className="px-2 py-1 text-suave">{quando(disco.ultimo_scan_em)}</span>
              </div>
            </div>
            {perfil?.papel === 'admin' && (
              <div className="mt-4 px-1 text-[12px] text-apagado">
                Admin:{' '}
                <button
                  className="text-red-300 hover:underline"
                  onClick={async () => {
                    if (!confirm(`Remover "${disco.nome}" do Director? As cópias registradas nele somem do app. Nada é apagado no disco.`)) return
                    const falha = await escrever(supabase.from('discos').delete().eq('id', id))
                    if (falha) setErro(falha)
                    else {
                      s.recarregarDiscos()
                      n.abrirDisco(null)
                    }
                  }}
                >
                  remover disco do Director
                </button>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}

/** Projetos guardados no disco, com papel, conteúdo, tamanho e quando foram conferidos. */
function TabelaCopias({
  linhas,
  aoAbrir,
  vazio
}: {
  linhas: { c: Copia; p: ProjetoLista | undefined }[]
  aoAbrir: (id: string) => void
  vazio?: string
}) {
  if (!linhas.length)
    return vazio ? (
      <div className="rounded-xl border border-dashed border-borda px-4 py-4 text-center text-[12px] text-apagado">{vazio}</div>
    ) : (
      <div className="rounded-xl border border-dashed border-borda p-10 text-center text-suave">
        Nenhum projeto vinculado neste disco ainda. Conecte o disco e vincule as pastas na aba “Pastas sem vínculo”.
      </div>
    )
  return (
    <div className="overflow-hidden rounded-xl border border-borda bg-painel">
      <div className="grid grid-cols-[minmax(0,1fr)_84px_120px_110px_90px] gap-3 border-b border-borda px-4 py-2 text-[12px] text-apagado">
        <span>Projeto</span>
        <span>Papel</span>
        <span>O que tem</span>
        <span className="text-right">Tamanho</span>
        <span className="text-right">Conferido</span>
      </div>
      {linhas.map(({ c, p }, i) => (
        <motion.button
          key={c.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0, transition: { ...MOLA.suave, delay: Math.min(i, 12) * 0.02 } }}
          onClick={() => p && aoAbrir(p.id)}
          title={c.caminho_relativo}
          className={`grid w-full grid-cols-[minmax(0,1fr)_84px_120px_110px_90px] items-center gap-3 border-b border-borda/60 px-4 py-2.5 text-left transition-colors last:border-0 hover:bg-elevado/50 ${
            c.presente ? '' : 'opacity-50'
          }`}
        >
          <span className="relative min-w-0 pl-3">
            {p && <span className={`absolute top-0.5 bottom-0.5 left-0 w-[3px] rounded-full ${BARRA_STATUS[p.status]}`} />}
            <span className="block truncate font-medium">{p?.nome ?? 'Projeto removido'}</span>
            <span className="block truncate text-[11px] text-apagado">
              {p?.cliente?.nome}
              {p && ` · ${STATUS_PROJETO.find((x) => x.id === p.status)?.nome}`}
              {!c.presente && ' · não encontrada na última leitura'}
            </span>
          </span>
          <span className="text-suave">{PAPEL[c.papel]}</span>
          <span className="text-suave">
            {c.estado === 'completo' ? 'Completo' : 'Só o bruto'}
            {c.parcial && <span className="text-amber-300"> · parte</span>}
          </span>
          <span className="text-right text-suave tabular-nums">
            {tamanhoLegivel(c.tamanho_bytes)}
            {c.qtd_arquivos !== null && <span className="block text-[11px] text-apagado">{c.qtd_arquivos.toLocaleString('pt-BR')} arquivos</span>}
          </span>
          <span className={`text-right text-[12px] ${c.verificado_em ? 'text-suave' : 'text-apagado'}`}>{quando(c.verificado_em)}</span>
        </motion.button>
      ))}
    </div>
  )
}

// =====================================================================
// Modo "Por disco": cada disco com a sua lista de projetos
// =====================================================================
function VisaoPorDisco() {
  const s = useSincronizacao()
  const n = useNavegacao()
  const { projetos } = useProjetos()
  const situacao = useSituacaoDisco()
  const discos = discosEmOrdem(s.discos)
  const grupos: [string, Disco[]][] = [
    ['SSDs · trabalho', discos.filter((d) => d.status === 'ativo' && d.tipo === 'SSD')],
    ['HDs · arquivo', discos.filter((d) => d.status === 'ativo' && d.tipo === 'HD')],
    ['Inativos e com defeito', discos.filter((d) => d.status !== 'ativo')]
  ]
  const linhasDo = (id: string) =>
    s.copias
      .filter((c) => c.disco_id === id)
      .map((c) => ({ c, p: projetos?.find((p) => p.id === c.projeto_id) }))
      .sort((x, y) => Number(y.c.presente) - Number(x.c.presente) || (x.p?.nome ?? '').localeCompare(y.p?.nome ?? ''))

  if (!discos.length)
    return <div className="flex h-full items-center justify-center p-12 text-center text-suave">Nenhum disco registrado ainda.</div>

  return (
    <div className="mx-auto max-w-[1100px] px-7 pt-6 pb-12">
      {grupos.map(([titulo, lista]) =>
        lista.length ? (
          <div key={titulo} className="mb-8">
            <Titulo texto={titulo} qtd={lista.length} />
            <div className="flex flex-col gap-5">
              {lista.map((d) => {
                const x = situacao(d)
                const linhas = linhasDo(d.id)
                return (
                  <section key={d.id} className={d.status !== 'ativo' ? 'opacity-60' : ''}>
                    {/* Cabeçalho do disco: clique para abrir no modo unificado */}
                    <button
                      onClick={() => n.irParaDisco({ t: 'disco', id: d.id })}
                      title="Abrir este disco"
                      className="mb-2 flex w-full items-center gap-2.5 rounded-md px-1 py-1 text-left hover:bg-elevado/40"
                    >
                      <PilulaTipo tipo={d.tipo} />
                      <span className="text-[15px] font-semibold">{d.nome}</span>
                      {x.conectado && <span title="Conectado agora" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                      <span className={`truncate text-[12px] ${x.conectado ? 'text-emerald-300' : x.esquecido ? 'text-amber-300' : 'text-apagado'}`}>
                        {x.visto}
                      </span>
                      {x.lotando && <span className="text-[12px] text-red-300">lotando</span>}
                      <span className="flex-1" />
                      <span className="shrink-0 text-[12px] text-suave tabular-nums">
                        {tamanhoLegivel(d.livre_bytes)} <span className="text-apagado">livres de {tamanhoLegivel(d.capacidade_bytes)}</span>
                      </span>
                      <BarraEspaco capacidade={d.capacidade_bytes} livre={d.livre_bytes} className="h-1.5 w-24 shrink-0" />
                    </button>
                    <TabelaCopias linhas={linhas} aoAbrir={n.abrirProjeto} vazio="Nenhum projeto vinculado neste disco." />
                  </section>
                )
              })}
            </div>
          </div>
        ) : null
      )}
    </div>
  )
}

// =====================================================================
// Página de um disco conectado que o Director ainda não conhece
// =====================================================================
function PaginaVolume({ caminho }: { caminho: string }) {
  const s = useSincronizacao()
  const n = useNavegacao()
  const [registrando, setRegistrando] = useState(false)
  const v = s.volumes.find((x) => x.caminho === caminho)
  if (!v) return <div className="p-12 text-center text-suave">Este disco foi desconectado.</div>
  return (
    <div className="max-w-2xl px-7 pt-8 pb-12">
      <div className="mb-1 flex items-center gap-2">
        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">NOVO</span>
        <span className="text-[12px] text-emerald-300">conectado agora</span>
      </div>
      <h2 className="mb-5 text-[24px] font-semibold tracking-tight">{v.nome}</h2>
      <div className="mb-6 rounded-xl border border-borda bg-painel p-4">
        <div className="mb-2 flex items-baseline gap-2">
          <span className="text-[20px] font-semibold tabular-nums">{tamanhoLegivel(v.livre)}</span>
          <span className="text-suave">livres de {tamanhoLegivel(v.capacidade)}</span>
          <span className="flex-1" />
          <span className="text-[12px] text-apagado">{v.formatacao}</span>
        </div>
        <BarraEspaco capacidade={v.capacidade} livre={v.livre} className="h-2.5" />
      </div>
      <p className="mb-6 leading-relaxed text-suave">
        O Director ainda não conhece este disco. Se for da produtora, registre para ele acompanhar os projetos que estão aqui.
        Registrar grava só um arquivo oculto pequeno de identificação; nada mais é mexido.
      </p>
      <div className="flex gap-2">
        <Botao principal onClick={() => setRegistrando(true)}>
          {v.identificacao ? 'Cadastrar no Director' : 'Registrar disco'}
        </Botao>
        <Botao
          onClick={() => {
            s.ignorar(v.uuid, v.nome)
            n.abrirDisco(null)
          }}
        >
          Não é da produtora
        </Botao>
      </div>
      {registrando && <ModalRegistrar volume={v} aoFechar={() => setRegistrando(false)} />}
    </div>
  )
}

// =====================================================================
// Peças pequenas
// =====================================================================
function Numero({ valor, rotulo, cor, aoClicar }: { valor: ReactNode; rotulo: string; cor?: string; aoClicar?: () => void }) {
  return (
    <motion.button
      whileHover={aoClicar ? { y: -2 } : undefined}
      whileTap={aoClicar ? { scale: 0.97 } : undefined}
      onClick={aoClicar}
      disabled={!aoClicar}
      className="rounded-xl border border-borda bg-painel px-4 py-3 text-left enabled:hover:border-apagado/60"
    >
      <div className={`text-[20px] leading-tight font-semibold tabular-nums ${cor ?? ''}`}>{valor}</div>
      <div className="mt-0.5 text-[11px] leading-tight text-apagado">{rotulo}</div>
    </motion.button>
  )
}

function Titulo({ texto, qtd }: { texto: string; qtd: number }) {
  return (
    <h3 className="mb-3 flex items-center gap-2 px-1 text-[11px] font-semibold tracking-wide text-apagado uppercase">
      {texto} <span className="font-normal">{qtd}</span>
    </h3>
  )
}

function Etiqueta({ cor, children }: { cor: string; children: ReactNode }) {
  return <span className={`rounded-md px-1.5 py-0.5 text-[11px] ${cor}`}>{children}</span>
}

/** Abas com o fundo deslizando para a escolhida. */
function Abas<T extends string>({
  valor,
  opcoes,
  aoMudar
}: {
  valor: T
  opcoes: [T, string, number | undefined][]
  aoMudar: (v: T) => void
}) {
  return (
    <div className="mb-4 inline-flex rounded-lg border border-borda bg-painel p-0.5">
      {opcoes.map(([id, nome, qtd]) => (
        <button
          key={id}
          onClick={() => aoMudar(id)}
          className={`relative rounded-md px-3 py-1 whitespace-nowrap transition-colors ${valor === id ? 'text-texto' : 'text-apagado hover:text-texto'}`}
        >
          {valor === id && <motion.span layoutId="abas-disco" transition={MOLA.rapida} className="absolute inset-0 rounded-md bg-elevado" />}
          <span className="relative">
            {nome}
            {qtd !== undefined && <span className="ml-1.5 text-apagado tabular-nums">{qtd}</span>}
          </span>
        </button>
      ))}
    </div>
  )
}
