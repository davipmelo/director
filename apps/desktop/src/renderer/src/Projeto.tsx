import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  STATUS_ENTREGA,
  STATUS_ETAPA,
  STATUS_PROJETO,
  dataLocal,
  diasAte,
  nomeDePasta,
  prazoDoProjeto,
  textoPrazo,
  type Atividade,
  type Entrega,
  type Etapa,
  type Projeto as TProjeto,
  type Referencia,
  type StatusEntrega,
  type StatusEtapa,
  type StatusProjeto
} from '@director/core'
import { supabase } from './supabase'
import { consultaMural, consultaProjeto, consultaQtdComentarios, escrever, useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { Avatar, Botao, Mensagem, Secao, SeloPrazo, Seletor, corPrazo, classeStatus } from './ui'
import { classeInput } from './Projetos'
import { Copias } from './Copias'
import { descrever, useHistorico } from './historico'
import { EscolherTipos } from './Tipos'
import { AplicarModelo } from './Modelos'
import { CaixaComentario, TextoComMencoes, acharMencoes } from './Mencoes'
import { IconeCopiar, IconeOk } from './icones'
import { copiar, useMenuContexto } from './menuContexto'

const campo = classeInput.replace('w-full ', '')

type ProjetoCompleto = TProjeto & {
  cliente: { id: string; nome: string } | null
  etapas: Etapa[]
  entregas: Entrega[]
  referencias: Referencia[]
}

/**
 * O projeto aberto no meio da janela (modo foco). Com espaço, fica em duas colunas:
 * dados, onde está, etapas, entregas e referências à esquerda; o mural à direita.
 */
export function ProjetoAberto({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const { perfil } = useSessao()
  const h = useHistorico()
  const [erro, setErro] = useState<string | null>(null)

  // Começa pelo que já está na memória (aberto antes ou adiantado pela lista) e atualiza por trás.
  const { dados: p, erro: erroCarga, recarregar } = useConsulta<ProjetoCompleto>(
    consultaProjeto(id),
    [id],
    ['projetos', 'etapas', 'entregas', 'referencias', 'clientes'],
    `projeto:${id}`
  )
  const { dados: qtdComentarios } = useConsulta<number>(consultaQtdComentarios(id), [id], ['atividades'], `comentarios:${id}`)
  // Só avisa "Carregando…" se a internet estiver lenta de verdade (senão é só um piscar).
  const [demorando, setDemorando] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => setDemorando(true), 500)
    return () => window.clearTimeout(t)
  }, [])

  // Depois de qualquer escrita, recarrega na hora (sem esperar o aviso do tempo real).
  const aposEscrever = (falha: string | null) => {
    setErro(falha)
    recarregar()
  }
  async function salvar(tabela: string, linha: { id: string; nome: string }, campos: Record<string, unknown>) {
    aposEscrever(await h.editar(tabela, linha.id, campos, descrever(campos, linha.nome)))
  }
  const salvarProjeto = (campos: Partial<TProjeto>) => p && salvar('projetos', p, campos)

  if (erroCarga)
    return (
      <div className="p-5">
        <Mensagem tipo="erro">{erroCarga}</Mensagem>
      </div>
    )
  if (!p) return demorando ? <div className="p-5 text-apagado">Carregando…</div> : null

  const etapas = [...p.etapas].sort((a, b) => a.ordem - b.ordem)
  const entregas = [...p.entregas].sort((a, b) => a.ordem - b.ordem)
  const prazo = prazoDoProjeto(entregas)
  const pasta =
    p.gravacao_inicio && p.cliente ? nomeDePasta(dataLocal(p.gravacao_inicio), p.cliente.nome, p.nome) : null

  return (
    <div className="@container h-full">
      <div className="h-full overflow-y-auto @3xl:flex @3xl:overflow-hidden">
        {/* Coluna principal */}
        <div className="min-w-0 @3xl:flex-1 @3xl:overflow-y-auto">
          <div className="mx-auto max-w-[900px] px-7 pt-6 pb-10">
            <div className="mb-1 text-[12px] text-apagado">{p.cliente?.nome}</div>
            <TextoEditavel
              valor={p.nome}
              aoSalvar={(nome) => nome.trim() && salvarProjeto({ nome: nome.trim() })}
              className="mb-3 text-[22px] leading-snug font-semibold tracking-tight"
            />
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <Seletor<StatusProjeto>
                valor={p.status}
                className={classeStatus(p.status)}
                opcoes={STATUS_PROJETO.map((s) => ({ id: s.id, nome: s.nome }))}
                aoMudar={(v) => v && salvarProjeto({ status: v })}
              />
              <SeloPrazo iso={prazo} vazio="sem prazo" />
            </div>

            {erro && (
              <div className="mb-4">
                <Mensagem tipo="erro">{erro}</Mensagem>
              </div>
            )}

            {/* Dados do projeto e, ao lado (quando cabe), onde ele está. */}
            {/* O cartão "Onde está" estica para ter a mesma altura dos dados (do Tipo até a Pasta). */}
            <div className="flex flex-wrap items-stretch gap-x-6 gap-y-5">
              <div className="min-w-[340px] flex-[2_1_380px] self-start">
                <Cabecalho p={p} pasta={pasta} salvar={salvarProjeto} />
              </div>
              <div className="flex min-w-[260px] flex-[1_1_280px] flex-col">
                <Copias projeto={{ id, nome: p.nome, status: p.status }} />
              </div>
            </div>
            <Etapas projetoId={id} etapas={etapas} salvar={(e, c) => salvar('etapas', e, c)} aoErro={aposEscrever} />
            <Entregas projetoId={id} entregas={entregas} salvar={(e, c) => salvar('entregas', e, c)} aoErro={aposEscrever} />
            <Escopo valor={p.escopo} aoSalvar={(escopo) => salvarProjeto({ escopo })} />
            <div className="mt-5">
              <Referencias projetoId={id} referencias={p.referencias} aoErro={aposEscrever} />
            </div>
            {perfil?.papel === 'admin' && (
              <div className="mt-10 flex items-center gap-4 rounded-lg border border-red-500/25 bg-red-500/[0.04] px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-medium">
                    Excluir projeto
                    <span className="rounded bg-elevado px-1.5 text-[10px] font-normal text-apagado uppercase">admin</span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-apagado">
                    Apaga para sempre, com etapas, entregas e mural. Para só tirar da lista, mude o status para Arquivado ou Cancelado.
                  </div>
                </div>
                <button
                  className="shrink-0 rounded-md border border-red-500/40 px-3 py-1.5 text-[13px] text-red-300 transition-colors hover:bg-red-500/15"
                  onClick={async () => {
                    if (!confirm(`Excluir "${p.nome}" para sempre, com etapas, entregas e mural?\n\nPara só tirar da lista, mude o status para Arquivado ou Cancelado.`)) return
                    const falha = await escrever(supabase.from('projetos').delete().eq('id', id))
                    if (falha) setErro(falha)
                    else aoFechar()
                  }}
                >
                  Excluir…
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mural ao lado */}
        <div className="border-t border-borda bg-lateral @3xl:w-[340px] @3xl:shrink-0 @3xl:overflow-y-auto @3xl:border-t-0 @3xl:border-l">
          <div className="px-5 pt-5 pb-1 text-[11px] font-semibold tracking-wide text-apagado uppercase">
            Mural {qtdComentarios ? <span className="font-normal">{qtdComentarios}</span> : null}
          </div>
          <Mural projetoId={id} />
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Cabeçalho com os campos do projeto
// ---------------------------------------------------------------------
function Cabecalho({
  p,
  pasta,
  salvar
}: {
  p: ProjetoCompleto
  pasta: string | null
  salvar: (c: Partial<TProjeto>) => void
}) {
  const [copiado, setCopiado] = useState(false)

  return (
    <div className="grid grid-cols-[96px_1fr] items-center gap-x-3 gap-y-2.5">
      <Campo nome="Tipo">
        <EscolherTipos valor={p.tipos} aoMudar={(tipos) => salvar({ tipos })} />
      </Campo>
      <Campo nome="Gravação">
        <Gravacao p={p} salvar={salvar} />
      </Campo>
      <Campo nome="Pessoas">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <EscolherPessoa papel="Gestor" id={p.gestor_id} aoMudar={(v) => salvar({ gestor_id: v })} />
          <EscolherPessoa papel="Criativo" id={p.criativo_id} aoMudar={(v) => salvar({ criativo_id: v })} />
        </div>
      </Campo>
      <Campo nome="Pasta">
        {pasta ? (
          <div className="flex min-w-0 items-center gap-2">
            <code className="min-w-0 truncate font-mono text-[11px] text-suave select-text" title={pasta}>
              {pasta}
            </code>
            <button
              title="Copiar o nome da pasta"
              className={`flex h-[22px] shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] transition-colors ${
                copiado
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-borda bg-painel text-suave hover:border-apagado hover:text-texto'
              }`}
              onClick={() => {
                navigator.clipboard.writeText(pasta)
                setCopiado(true)
                setTimeout(() => setCopiado(false), 1500)
              }}
            >
              {copiado ? <IconeOk /> : <IconeCopiar />}
              {copiado ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        ) : (
          <span className="text-[12px] text-apagado">Preencha a gravação para ver o nome</span>
        )}
      </Campo>
    </div>
  )
}

/** Datas de gravação: um dia só mostra uma data; "+ mais dias" abre o "até". */
function Gravacao({ p, salvar }: { p: ProjetoCompleto; salvar: (c: Partial<TProjeto>) => void }) {
  const variosDias = !!p.gravacao_fim && p.gravacao_fim !== p.gravacao_inicio
  const [abrindo, setAbrindo] = useState(false)
  const data = 'rounded-md border border-borda bg-fundo px-2 py-0.5 outline-none'
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <input
        type="date"
        value={p.gravacao_inicio ?? ''}
        onChange={(e) => {
          const inicio = e.target.value || null
          // Se o fim ficou antes do novo início, vira um dia só.
          salvar(p.gravacao_fim && inicio && p.gravacao_fim < inicio ? { gravacao_inicio: inicio, gravacao_fim: null } : { gravacao_inicio: inicio })
        }}
        className={data}
      />
      {variosDias || abrindo ? (
        <>
          <span className="text-apagado">até</span>
          <input
            type="date"
            autoFocus={abrindo && !variosDias}
            value={variosDias ? (p.gravacao_fim ?? '') : ''}
            min={p.gravacao_inicio ?? undefined}
            onChange={(e) => {
              setAbrindo(false)
              salvar({ gravacao_fim: e.target.value || null })
            }}
            className={data}
          />
          <button
            onClick={() => {
              setAbrindo(false)
              if (p.gravacao_fim) salvar({ gravacao_fim: null })
            }}
            title="Um dia só"
            className="rounded px-1 text-apagado hover:bg-elevado hover:text-texto"
          >
            ✕
          </button>
        </>
      ) : (
        p.gravacao_inicio && (
          <button onClick={() => setAbrindo(true)} className="rounded-md px-1.5 py-0.5 text-[12px] text-apagado hover:bg-elevado hover:text-suave">
            + mais dias
          </button>
        )
      )}
    </div>
  )
}

/** Escopo: o que o cliente passou, colado pelo comercial. Salva ao sair do campo. */
function Escopo({ valor, aoSalvar }: { valor: string | undefined; aoSalvar: (v: string) => void }) {
  const [texto, setTexto] = useState(valor ?? '')
  const [focado, setFocado] = useState(false)
  useEffect(() => {
    if (!focado) setTexto(valor ?? '')
  }, [valor, focado])
  const semColuna = valor === undefined
  // A caixa tem a altura exata do texto (no mínimo uma linha).
  const caixa = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [texto])
  return (
    <Secao className="mt-5" titulo="Escopo">
      {semColuna ? (
        <div className="px-4 py-3 text-[12px] text-apagado">
          Para usar este campo, rode a migração 0006 no Supabase (arquivo supabase/migrations/0006_escopo_e_etapas_manuais.sql).
        </div>
      ) : (
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onFocus={() => setFocado(true)}
          onBlur={() => {
            setFocado(false)
            if (texto !== (valor ?? '')) aoSalvar(texto)
          }}
          ref={caixa}
          placeholder="Cole aqui o que o cliente passou…"
          rows={1}
          className="block w-full resize-none overflow-hidden bg-transparent px-4 py-2.5 leading-relaxed outline-none select-text placeholder:text-apagado"
        />
      )}
    </Secao>
  )
}

function Campo({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <>
      <div className="text-suave">{nome}</div>
      <div className="min-w-0">{children}</div>
    </>
  )
}

// ---------------------------------------------------------------------
// Etapas
// ---------------------------------------------------------------------
function Etapas({
  projetoId,
  etapas,
  salvar,
  aoErro
}: {
  projetoId: string
  etapas: Etapa[]
  salvar: (e: Etapa, c: Partial<Etapa>) => void
  aoErro: (e: string | null) => void
}) {
  const h = useHistorico()
  const abrirMenu = useMenuContexto()
  const [aplicando, setAplicando] = useState(false)
  const feitas = etapas.filter((e) => e.status === 'feito').length
  const menuEtapa = (ev: React.MouseEvent, e: Etapa) =>
    abrirMenu(ev, [
      { rotulo: e.status === 'feito' ? 'Desmarcar feito' : 'Marcar como feito', aoClicar: () => salvar(e, { status: e.status === 'feito' ? 'a_fazer' : 'feito' }) },
      { rotulo: 'Mudar status', submenu: STATUS_ETAPA.map((st) => ({ rotulo: st.nome, marcado: e.status === st.id, aoClicar: () => salvar(e, { status: st.id }) })) },
      'separador',
      {
        rotulo: 'Duplicar',
        aoClicar: async () =>
          aoErro(
            await h.criar(
              'etapas',
              { projeto_id: projetoId, nome: `${e.nome} (cópia)`, responsavel_id: e.responsavel_id, ordem: (etapas.at(-1)?.ordem ?? -1) + 1 },
              `etapa “${e.nome}” duplicada`
            )
          )
      },
      { rotulo: 'Excluir etapa', perigo: true, aoClicar: async () => aoErro(await h.apagar('etapas', e.id, `etapa “${e.nome}” removida`)) }
    ])
  return (
    <Secao
      className="mt-5"
      titulo="Etapas"
      detalhe={etapas.length ? `${feitas} de ${etapas.length}` : undefined}
      acoes={<Botao onClick={() => setAplicando(true)} className="px-2 py-0.5 text-[12px]">+ Modelo</Botao>}
    >
      {etapas.length === 0 && (
        <div className="px-4 py-3 text-suave">Nenhuma etapa ainda. Use “+ Modelo” ou escreva abaixo.</div>
      )}
      {etapas.map((e) => (
        <div key={e.id} onContextMenu={(ev) => menuEtapa(ev, e)} className="group flex items-center gap-3 px-3 py-2">
          <button
            onClick={() => salvar(e, { status: e.status === 'feito' ? 'a_fazer' : 'feito' })}
            title={e.status === 'feito' ? 'Desmarcar' : 'Marcar como feito'}
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              e.status === 'feito' ? 'border-emerald-400 bg-emerald-400/20 text-emerald-300' : 'border-apagado hover:border-texto'
            }`}
          >
            {e.status === 'feito' && <span className="text-[10px]">✓</span>}
          </button>
          <div className={`min-w-0 flex-1 ${e.status === 'feito' ? 'text-apagado line-through' : ''}`}>
            <TextoEditavel valor={e.nome} aoSalvar={(nome) => nome.trim() && salvar(e, { nome: nome.trim() })} />
          </div>
          <Seletor<StatusEtapa>
            valor={e.status}
            opcoes={STATUS_ETAPA.map((s) => ({ id: s.id, nome: s.nome }))}
            aoMudar={(v) => v && salvar(e, { status: v })}
            alinhar="direita"
            className={`w-[96px] shrink-0 py-0.5 text-[12px] ${classeStatus(e.status)}`}
          />
          <Responsavel id={e.responsavel_id} aoMudar={(v) => salvar(e, { responsavel_id: v })} />
          <Remover aoRemover={async () => aoErro(await h.apagar('etapas', e.id, `etapa “${e.nome}” removida`))} />
        </div>
      ))}
      <Adicionar
        placeholder="Nova etapa…"
        aoAdicionar={async (nome) =>
          aoErro(
            await h.criar(
              'etapas',
              { projeto_id: projetoId, nome, ordem: (etapas.at(-1)?.ordem ?? -1) + 1 },
              `etapa “${nome}” criada`
            )
          )
        }
      />
      {aplicando && (
        <AplicarModelo
          projetoId={projetoId}
          proximaOrdem={(etapas.at(-1)?.ordem ?? -1) + 1}
          aoFechar={(falha) => {
            setAplicando(false)
            aoErro(falha)
          }}
        />
      )}
    </Secao>
  )
}

// ---------------------------------------------------------------------
// Entregas
// ---------------------------------------------------------------------
function Entregas({
  projetoId,
  entregas,
  salvar,
  aoErro
}: {
  projetoId: string
  entregas: Entrega[]
  salvar: (e: Entrega, c: Partial<Entrega>) => void
  aoErro: (e: string | null) => void
}) {
  const h = useHistorico()
  const abrirMenu = useMenuContexto()
  const aprovadas = entregas.filter((e) => e.status === 'aprovada').length
  const menuEntrega = (ev: React.MouseEvent, e: Entrega) =>
    abrirMenu(ev, [
      {
        rotulo: e.status === 'aprovada' ? 'Desmarcar aprovada' : 'Marcar como aprovada',
        aoClicar: () => salvar(e, { status: e.status === 'aprovada' ? 'em_edicao' : 'aprovada' })
      },
      { rotulo: 'Mudar status', submenu: STATUS_ENTREGA.map((st) => ({ rotulo: st.nome, marcado: e.status === st.id, aoClicar: () => salvar(e, { status: st.id }) })) },
      'separador',
      !!e.prazo && { rotulo: 'Tirar data de entrega', aoClicar: () => salvar(e, { prazo: null }) },
      {
        rotulo: 'Duplicar',
        aoClicar: async () =>
          aoErro(
            await h.criar(
              'entregas',
              { projeto_id: projetoId, nome: `${e.nome} (cópia)`, prazo: e.prazo, responsavel_id: e.responsavel_id, ordem: (entregas.at(-1)?.ordem ?? -1) + 1 },
              `entrega “${e.nome}” duplicada`
            )
          )
      },
      { rotulo: 'Excluir entrega', perigo: true, aoClicar: async () => aoErro(await h.apagar('entregas', e.id, `entrega “${e.nome}” removida`)) }
    ])
  return (
    <Secao className="mt-5" titulo="Entregas" detalhe={entregas.length ? `${aprovadas} de ${entregas.length}` : undefined}>
      {entregas.length === 0 && <div className="px-4 py-3 text-suave">Nenhuma entrega ainda. Escreva abaixo.</div>}
      {entregas.map((e) => {
        const aprovada = e.status === 'aprovada'
        return (
          <div key={e.id} onContextMenu={(ev) => menuEntrega(ev, e)} className="group flex items-center gap-3 px-3 py-2">
            <button
              onClick={() => salvar(e, { status: aprovada ? 'em_edicao' : 'aprovada' })}
              title={aprovada ? 'Desmarcar' : 'Marcar como aprovada'}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                aprovada ? 'border-emerald-400 bg-emerald-400/20 text-emerald-300' : 'border-apagado hover:border-texto'
              }`}
            >
              {aprovada && <span className="text-[10px]">✓</span>}
            </button>
            {/* Nome e, ao lado, as rodadas de alteração (quando existem). O formato vai no próprio nome. */}
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className={`min-w-0 shrink ${aprovada ? 'text-apagado line-through' : ''}`}>
                <TextoEditavel valor={e.nome} aoSalvar={(v) => v.trim() && salvar(e, { nome: v.trim() })} />
              </div>
              {e.rodadas_alteracao > 0 && (
                <span className="shrink-0 rounded bg-orange-500/15 px-1.5 text-[11px] text-orange-300" title="Rodadas de alteração">
                  {e.rodadas_alteracao} alt.
                </span>
              )}
            </div>
            <PrazoEntrega iso={e.prazo} apagado={aprovada} aoMudar={(prazo) => salvar(e, { prazo })} />
            <Seletor<StatusEntrega>
              valor={e.status}
              opcoes={STATUS_ENTREGA.map((s) => ({ id: s.id, nome: s.nome }))}
              aoMudar={(v) => v && salvar(e, { status: v })}
              alinhar="direita"
              className={`w-[118px] shrink-0 py-0.5 text-[12px] ${classeStatus(e.status)}`}
            />
            <Responsavel id={e.responsavel_id} aoMudar={(v) => salvar(e, { responsavel_id: v })} discreto />
            <Remover aoRemover={async () => aoErro(await h.apagar('entregas', e.id, `entrega “${e.nome}” removida`))} />
          </div>
        )
      })}
      <NovaEntrega
        aoAdicionar={async (campos) => {
          const falha = await h.criar(
            'entregas',
            { projeto_id: projetoId, ordem: (entregas.at(-1)?.ordem ?? -1) + 1, ...campos },
            `entrega “${campos.nome}” criada`
          )
          aoErro(
            falha && /a_fazer/.test(falha)
              ? 'O status “A fazer” ainda não existe no banco. Rode a migração 0007 no Supabase (supabase/migrations/0007_entrega_a_fazer.sql).'
              : falha
          )
          return !falha
        }}
      />
    </Secao>
  )
}

/**
 * Linha para criar uma entrega: nome e, nas mesmas colunas das entregas de cima,
 * prazo, status e quem faz. Enter (ou "Adicionar") cria; os campos voltam ao padrão.
 */
function NovaEntrega({
  aoAdicionar
}: {
  aoAdicionar: (c: { nome: string; prazo: string | null; status: StatusEntrega; responsavel_id: string | null }) => Promise<boolean>
}) {
  const [nome, setNome] = useState('')
  const [prazo, setPrazo] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusEntrega>('a_fazer')
  const [responsavel, setResponsavel] = useState<string | null>(null)
  const escrevendo = nome.trim().length > 0
  async function enviar(ev: FormEvent) {
    ev.preventDefault()
    if (!escrevendo) return
    if (await aoAdicionar({ nome: nome.trim(), prazo, status, responsavel_id: responsavel })) {
      setNome('')
      setPrazo(null)
      setStatus('a_fazer')
      setResponsavel(null)
    }
  }
  return (
    <form onSubmit={enviar} className="group flex items-center gap-3 px-3 py-2">
      <span className="h-4 w-4 shrink-0 rounded-full border border-dashed border-apagado/60" />
      <input
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        placeholder="Nova entrega… (ex.: Reels 30s vertical)"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent py-0.5 outline-none select-text placeholder:text-apagado"
      />
      <div className={`flex shrink-0 items-center gap-3 transition-opacity ${escrevendo ? '' : 'opacity-40 group-focus-within:opacity-100 group-hover:opacity-100'}`}>
        <PrazoEntrega iso={prazo} apagado={false} aoMudar={setPrazo} sempreVisivel />
        <Seletor<StatusEntrega>
          valor={status}
          opcoes={STATUS_ENTREGA.map((s) => ({ id: s.id, nome: s.nome }))}
          aoMudar={(v) => v && setStatus(v)}
          alinhar="direita"
          className={`w-[118px] shrink-0 py-0.5 text-[12px] ${classeStatus(status)}`}
        />
        <Responsavel id={responsavel} aoMudar={setResponsavel} />
        <button type="submit" title="Adicionar (Enter)" className="text-destaque disabled:text-apagado" disabled={!escrevendo}>
          ↵
        </button>
      </div>
    </form>
  )
}

/** Prazo de uma entrega em "dd/mm", com a cor do prazo; clique abre o calendário. Sem prazo, "Data de entrega" só ao passar o mouse. */
function PrazoEntrega({
  iso,
  apagado,
  aoMudar,
  sempreVisivel
}: {
  iso: string | null
  apagado: boolean
  aoMudar: (v: string | null) => void
  sempreVisivel?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const abrir = () => {
    try {
      ref.current?.showPicker()
    } catch {
      ref.current?.focus()
    }
  }
  return (
    <div className="relative min-w-[64px] shrink-0 text-right">
      {iso ? (
        <button
          type="button"
          onClick={abrir}
          title={`${dataLocal(iso).toLocaleDateString('pt-BR')} · ${textoPrazo(iso)}`}
          className={`rounded-md px-1.5 py-0.5 text-[12px] tabular-nums hover:bg-elevado ${apagado ? 'text-apagado' : corPrazo(diasAte(iso)) || 'text-suave'}`}
        >
          {dataLocal(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
        </button>
      ) : (
        <button
          type="button"
          onClick={abrir}
          className={`rounded-md px-1.5 py-0.5 text-[12px] whitespace-nowrap text-apagado hover:bg-elevado hover:text-suave ${sempreVisivel ? '' : 'opacity-0 group-hover:opacity-100'}`}
        >
          Data de entrega
        </button>
      )}
      <input
        ref={ref}
        type="date"
        tabIndex={-1}
        value={iso ?? ''}
        onChange={(ev) => aoMudar(ev.target.value || null)}
        className="pointer-events-none absolute right-0 bottom-0 h-0 w-0 opacity-0"
      />
    </div>
  )
}

// ---------------------------------------------------------------------
// Referências
// ---------------------------------------------------------------------
function Referencias({
  projetoId,
  referencias,
  aoErro
}: {
  projetoId: string
  referencias: Referencia[]
  aoErro: (e: string | null) => void
}) {
  const h = useHistorico()
  const abrirMenu = useMenuContexto()
  const [url, setUrl] = useState('')
  const [titulo, setTitulo] = useState('')

  async function adicionar(ev: FormEvent) {
    ev.preventDefault()
    let link = url.trim()
    if (!link) return
    if (!/^https?:\/\//i.test(link)) link = `https://${link}`
    const falha = await h.criar(
      'referencias',
      { projeto_id: projetoId, url: link, titulo: titulo.trim() },
      `referência “${titulo.trim() || link}” adicionada`
    )
    aoErro(falha)
    if (!falha) {
      setUrl('')
      setTitulo('')
    }
  }

  return (
    <Secao titulo="Referências" detalhe={referencias.length ? String(referencias.length) : undefined} className="">
      {referencias.length === 0 && <div className="px-4 py-3 text-suave">Links de inspiração, roteiro, moodboard, pastas do Drive…</div>}
      {referencias.map((r) => (
        <div
          key={r.id}
          onContextMenu={(ev) =>
            abrirMenu(ev, [
              { rotulo: 'Abrir link', aoClicar: () => window.open(r.url, '_blank') },
              { rotulo: 'Copiar link', aoClicar: () => copiar(r.url) },
              'separador',
              {
                rotulo: 'Excluir referência',
                perigo: true,
                aoClicar: async () => aoErro(await h.apagar('referencias', r.id, `referência “${r.titulo || r.url}” removida`))
              }
            ])
          }
          className="group flex items-center gap-3 px-3 py-2"
        >
          <div className="min-w-0 flex-1">
            <a href={r.url} target="_blank" rel="noreferrer" className="block truncate text-destaque hover:underline">
              {r.titulo || r.url}
            </a>
            {r.titulo && <div className="truncate text-[11px] text-apagado">{new URL(r.url).hostname}</div>}
          </div>
          <Remover aoRemover={async () => aoErro(await h.apagar('referencias', r.id, `referência “${r.titulo || r.url}” removida`))} />
        </div>
      ))}
      <form onSubmit={adicionar} className="flex flex-col gap-2 px-3 py-2.5">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Cole um link (Drive, YouTube, Pinterest…)" className={`${campo} w-full`} spellCheck={false} />
        {url.trim() && (
          <div className="flex gap-2">
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Título (opcional)" className={`${campo} min-w-0 flex-1`} spellCheck={false} />
            <Botao tipo="submit">Adicionar</Botao>
          </div>
        )}
      </form>
    </Secao>
  )
}

// ---------------------------------------------------------------------
// Mural de atividade
// ---------------------------------------------------------------------
function Mural({ projetoId }: { projetoId: string }) {
  const { perfil } = useSessao()
  const abrirMenu = useMenuContexto()
  const { porId, pessoas } = useEquipe()
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const { dados } = useConsulta<Atividade[]>(consultaMural(projetoId), [projetoId], ['atividades'], `mural:${projetoId}`)

  async function comentar(ev: FormEvent) {
    ev.preventDefault()
    if (!texto.trim()) return
    const falha = await escrever(
      supabase.from('atividades').insert({
        projeto_id: projetoId,
        tipo: 'comentario',
        texto: texto.trim(),
        dados: { mencoes: acharMencoes(texto, pessoas, perfil!.id) }
      })
    )
    setErro(falha)
    if (!falha) setTexto('')
  }

  return (
    <div className="flex flex-col">
      <form onSubmit={comentar} className="border-b border-borda px-5 py-3">
        <CaixaComentario
          valor={texto}
          aoMudar={setTexto}
          aoEnviar={comentar}
          placeholder="Escreva um comentário… Use @ para chamar alguém. (⌘↵ envia)"
        />
        {erro && <div className="mt-2"><Mensagem tipo="erro">{erro}</Mensagem></div>}
        <div className="mt-2 flex justify-end">
          <Botao tipo="submit" principal desabilitado={!texto.trim()}>
            Comentar
          </Botao>
        </div>
      </form>
      <div className="px-5 py-3">
        {dados && dados.length === 0 && <div className="py-6 text-center text-suave">Nada no mural ainda.</div>}
        {(dados ?? []).map((a) => {
          const autor = a.autor_id ? porId.get(a.autor_id) : null
          const nome = autor?.nome ?? 'Alguém'
          return a.tipo === 'comentario' ? (
            <div
              key={a.id}
              onContextMenu={(ev) => {
                // Com texto selecionado, deixa o menu normal (copiar) do sistema.
                if (window.getSelection()?.toString()) return
                abrirMenu(ev, [
                  { rotulo: 'Copiar texto', aoClicar: () => copiar(a.texto) },
                  (a.autor_id === perfil?.id || perfil?.papel === 'admin') && 'separador',
                  (a.autor_id === perfil?.id || perfil?.papel === 'admin') && {
                    rotulo: 'Apagar comentário',
                    perigo: true,
                    aoClicar: async () =>
                      confirm('Apagar este comentário?') && setErro(await escrever(supabase.from('atividades').delete().eq('id', a.id)))
                  }
                ])
              }}
              className="group mb-3 rounded-md border border-borda bg-fundo p-3"
            >
              <div className="mb-1 flex items-center gap-2 text-[12px]">
                <Avatar nome={nome} foto={autor?.foto} tamanho={18} />
                <span className="font-medium">{nome}</span>
                <span className="text-apagado">{quando(a.criado_em)}</span>
                {(a.autor_id === perfil?.id || perfil?.papel === 'admin') && (
                  <button
                    onClick={async () => confirm('Apagar este comentário?') && setErro(await escrever(supabase.from('atividades').delete().eq('id', a.id)))}
                    className="ml-auto text-apagado opacity-0 hover:text-red-300 group-hover:opacity-100"
                  >
                    apagar
                  </button>
                )}
              </div>
              <div className="min-w-0 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere] select-text">
                <TextoComMencoes texto={a.texto} />
              </div>
            </div>
          ) : (
            <div key={a.id} className="mb-3 px-1 text-[12px] leading-snug text-apagado">
              <span className="text-suave">{nome}</span> {a.texto} · {quando(a.criado_em)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** "agora", "há 5 min", "há 3 h", "ontem", "8 dez". */
function quando(iso: string): string {
  const d = new Date(iso)
  const seg = (Date.now() - d.getTime()) / 1000
  if (seg < 60) return 'agora'
  if (seg < 3600) return `há ${Math.floor(seg / 60)} min`
  if (seg < 86400) return `há ${Math.floor(seg / 3600)} h`
  if (seg < 172800) return 'ontem'
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
}

// ---------------------------------------------------------------------
// Peças pequenas
// ---------------------------------------------------------------------
/**
 * Responsável de uma etapa ou entrega, sempre no mesmo lugar (largura fixa):
 * foto e primeiro nome; clique para trocar. Sem dono, ao passar o mouse na linha
 * aparece "Eu faço" no lugar de "sem dono", sem empurrar nada.
 */
function Responsavel({ id, aoMudar, discreto }: { id: string | null; aoMudar: (v: string | null) => void; discreto?: boolean }) {
  const { perfil } = useSessao()
  const { porId, pessoas } = useEquipe()
  const pessoa = id ? porId.get(id) : null
  return (
    <div className={`relative w-[112px] shrink-0 ${discreto && !id ? 'opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100' : ''}`}>
      <Seletor
        valor={id}
        opcoes={opcoesDePessoas(pessoas, perfil?.id)}
        vazio="Sem dono"
        aoMudar={aoMudar}
        alinhar="direita"
        titulo={pessoa ? `${pessoa.nome} (clique para trocar)` : 'Escolher quem faz'}
        className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-[12px] hover:bg-elevado"
        gatilho={
          <>
            {pessoa ? (
              <Avatar nome={pessoa.nome} foto={pessoa.foto} tamanho={18} />
            ) : (
              <span className="h-[18px] w-[18px] shrink-0 rounded-full border border-dashed border-apagado" />
            )}
            <span className={`min-w-0 truncate ${pessoa ? 'text-suave' : 'text-apagado'}`}>{pessoa ? pessoa.nome.split(' ')[0] : 'sem dono'}</span>
          </>
        }
      />
      {!id && perfil && (
        <button
          type="button"
          onClick={() => aoMudar(perfil.id)}
          className="absolute inset-y-0 right-0 left-[30px] my-auto flex h-[22px] items-center rounded-md bg-painel px-1.5 text-[12px] text-destaque opacity-0 transition-opacity group-hover:opacity-100 hover:bg-elevado"
        >
          Eu faço
        </button>
      )}
    </div>
  )
}

function opcoesDePessoas(pessoas: { id: string; nome: string; foto: string | null; ativo: boolean }[], eu?: string) {
  return pessoas
    .filter((x) => x.ativo)
    .sort((x, y) => (x.id === eu ? -1 : y.id === eu ? 1 : x.nome.localeCompare(y.nome)))
    .map((x) => ({ id: x.id, nome: x.id === eu ? `${x.nome} (eu)` : x.nome, antes: <Avatar nome={x.nome} foto={x.foto} tamanho={16} /> }))
}

/** Gestor / criativo do projeto: papel, foto e nome, com o menu do app. */
function EscolherPessoa({ papel, id, aoMudar }: { papel: string; id: string | null; aoMudar: (v: string | null) => void }) {
  const { perfil } = useSessao()
  const { porId, pessoas } = useEquipe()
  const pessoa = id ? porId.get(id) : null
  return (
    <Seletor
      valor={id}
      opcoes={opcoesDePessoas(pessoas, perfil?.id)}
      vazio="Ninguém"
      aoMudar={aoMudar}
      className="flex items-center gap-2 rounded-md py-0.5 pr-2 pl-1 text-left hover:bg-elevado"
      gatilho={
        <>
          {pessoa ? (
            <Avatar nome={pessoa.nome} foto={pessoa.foto} tamanho={22} />
          ) : (
            <span className="h-[22px] w-[22px] shrink-0 rounded-full border border-dashed border-apagado" />
          )}
          <span className="leading-tight">
            <span className="block text-[11px] text-apagado">{papel}</span>
            <span className={pessoa ? '' : 'text-apagado'}>{pessoa?.nome ?? 'escolher…'}</span>
          </span>
        </>
      }
    />
  )
}

function Remover({ aoRemover }: { aoRemover: () => void }) {
  return (
    <button
      onClick={() => confirm('Remover este item?') && aoRemover()}
      title="Remover"
      className="text-apagado opacity-0 hover:text-red-300 group-hover:opacity-100"
    >
      ✕
    </button>
  )
}

function Adicionar({ placeholder, aoAdicionar }: { placeholder: string; aoAdicionar: (nome: string) => void }) {
  const [valor, setValor] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!valor.trim()) return
        aoAdicionar(valor.trim())
        setValor('')
      }}
      className="px-3 py-2"
    >
      <input
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        className="w-full bg-transparent py-0.5 outline-none select-text placeholder:text-apagado"
      />
    </form>
  )
}

/** Texto que vira campo de edição ao clicar. Salva ao sair do campo ou com Enter. */
function TextoEditavel({
  valor,
  aoSalvar,
  className = '',
  vazio
}: {
  valor: string
  aoSalvar: (v: string) => void
  className?: string
  vazio?: string
}) {
  const [editando, setEditando] = useState(false)
  const [rascunho, setRascunho] = useState(valor)
  if (!editando)
    return (
      <div
        onClick={() => {
          setRascunho(valor)
          setEditando(true)
        }}
        className={`cursor-text truncate rounded hover:bg-elevado/60 ${className}`}
        title="Clique para editar"
      >
        {valor || <span className="text-apagado">{vazio ?? '—'}</span>}
      </div>
    )
  const terminar = (salvar: boolean) => {
    setEditando(false)
    if (salvar && rascunho !== valor) aoSalvar(rascunho)
  }
  return (
    <input
      autoFocus
      value={rascunho}
      onChange={(e) => setRascunho(e.target.value)}
      onBlur={() => terminar(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') terminar(true)
        if (e.key === 'Escape') terminar(false)
      }}
      spellCheck={false}
      className={`w-full rounded bg-fundo outline outline-1 outline-destaque/60 select-text ${className}`}
    />
  )
}
