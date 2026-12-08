import { useState, type FormEvent, type ReactNode } from 'react'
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
import { escrever, useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { Avatar, Botao, Mensagem, Secao, SeloPrazo, Seletor, corPrazo, classeStatus } from './ui'
import { classeInput } from './Projetos'
import { Copias } from './Copias'
import { descrever, useHistorico } from './historico'
import { EscolherTipos } from './Tipos'
import { AplicarModelo } from './Modelos'
import { CaixaComentario, TextoComMencoes, acharMencoes } from './Mencoes'

const campo = classeInput.replace('w-full ', '')

type ProjetoCompleto = TProjeto & {
  cliente: { id: string; nome: string } | null
  etapas: Etapa[]
  entregas: Entrega[]
  referencias: Referencia[]
}

type AbaPainel = 'geral' | 'mural' | 'referencias'

/** Painel da direita com um projeto: cabeçalho, campos, onde está, etapas, entregas, mural e referências. */
export function PainelProjeto({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const { perfil } = useSessao()
  const h = useHistorico()
  const [erro, setErro] = useState<string | null>(null)
  const [aba, setAba] = useState<AbaPainel>('geral')

  const { dados: p, erro: erroCarga, recarregar } = useConsulta<ProjetoCompleto>(
    () =>
      supabase
        .from('projetos')
        .select('*, cliente:clientes(id,nome), etapas(*), entregas(*), referencias(*)')
        .eq('id', id)
        .single(),
    [id],
    ['projetos', 'etapas', 'entregas', 'referencias', 'clientes']
  )
  const { dados: qtdComentarios } = useConsulta<number>(
    async () => {
      const { count, error } = await supabase
        .from('atividades')
        .select('id', { count: 'exact', head: true })
        .eq('projeto_id', id)
        .eq('tipo', 'comentario')
      return { data: count ?? 0, error }
    },
    [id],
    ['atividades']
  )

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
  if (!p) return <div className="p-5 text-apagado">Carregando…</div>

  const etapas = [...p.etapas].sort((a, b) => a.ordem - b.ordem)
  const entregas = [...p.entregas].sort((a, b) => a.ordem - b.ordem)
  const prazo = prazoDoProjeto(entregas)
  const pasta =
    p.gravacao_inicio && p.cliente ? nomeDePasta(dataLocal(p.gravacao_inicio), p.cliente.nome, p.nome) : null

  const abas: [AbaPainel, string, number | null][] = [
    ['geral', 'Geral', null],
    ['mural', 'Mural', qtdComentarios ?? null],
    ['referencias', 'Referências', p.referencias.length]
  ]

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Cabeçalho */}
      <div className="shrink-0 px-5 pt-4">
        <div className="mb-1 flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[12px] text-apagado">{p.cliente?.nome}</span>
          <button onClick={aoFechar} title="Fechar (Esc)" className="rounded px-1 text-apagado hover:bg-elevado hover:text-texto">
            ✕
          </button>
        </div>
        <TextoEditavel
          valor={p.nome}
          aoSalvar={(nome) => nome.trim() && salvarProjeto({ nome: nome.trim() })}
          className="mb-3 text-[18px] leading-snug font-semibold tracking-tight"
        />
        <div className="mb-3 flex items-center gap-2">
          <Seletor<StatusProjeto>
            valor={p.status}
            className={classeStatus(p.status)}
            opcoes={STATUS_PROJETO.map((s) => ({ id: s.id, nome: s.nome }))}
            aoMudar={(v) => v && salvarProjeto({ status: v })}
          />
          <SeloPrazo iso={prazo} vazio="sem prazo" />
        </div>
        <div className="flex gap-4 border-b border-borda">
          {abas.map(([idAba, nome, qtd]) => (
            <button
              key={idAba}
              onClick={() => setAba(idAba)}
              className={`-mb-px border-b-2 pb-2 ${aba === idAba ? 'border-destaque text-texto' : 'border-transparent text-suave hover:text-texto'}`}
            >
              {nome}
              {qtd ? <span className="ml-1 text-apagado">{qtd}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {erro && (
        <div className="px-5 pt-3">
          <Mensagem tipo="erro">{erro}</Mensagem>
        </div>
      )}

      {/* Conteúdo da aba */}
      <div className="min-h-0 flex-1 overflow-auto">
        {aba === 'geral' && (
          <div className="px-5 pt-4 pb-8">
            <Cabecalho p={p} pasta={pasta} salvar={salvarProjeto} />
            <Copias projeto={{ id, nome: p.nome, status: p.status }} />
            <Etapas projetoId={id} etapas={etapas} salvar={(e, c) => salvar('etapas', e, c)} aoErro={aposEscrever} />
            <Entregas projetoId={id} entregas={entregas} salvar={(e, c) => salvar('entregas', e, c)} aoErro={aposEscrever} />
            {perfil?.papel === 'admin' && (
              <div className="mt-10 border-t border-borda pt-3 text-[12px] text-apagado">
                Admin:{' '}
                <button
                  className="text-red-300 hover:underline"
                  onClick={async () => {
                    if (!confirm(`Excluir "${p.nome}" para sempre, com etapas, entregas e mural?\n\nPara só tirar da lista, mude o status para Arquivado ou Cancelado.`)) return
                    const falha = await escrever(supabase.from('projetos').delete().eq('id', id))
                    if (falha) setErro(falha)
                    else aoFechar()
                  }}
                >
                  excluir projeto
                </button>
              </div>
            )}
          </div>
        )}
        {aba === 'mural' && <Mural projetoId={id} />}
        {aba === 'referencias' && (
          <div className="px-5 pt-4 pb-8">
            <Referencias projetoId={id} referencias={p.referencias} aoErro={aposEscrever} />
          </div>
        )}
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
  const { pessoas } = useEquipe()
  const opcoesPessoas = pessoas.filter((x) => x.ativo).map((x) => ({ id: x.id, nome: x.nome }))
  const [copiado, setCopiado] = useState(false)

  return (
    <div className="grid grid-cols-[96px_1fr] items-center gap-x-3 gap-y-2.5">
      <Campo nome="Tipo">
        <EscolherTipos valor={p.tipos} aoMudar={(tipos) => salvar({ tipos })} />
      </Campo>
      <Campo nome="Gravação">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="date"
            value={p.gravacao_inicio ?? ''}
            onChange={(e) => salvar({ gravacao_inicio: e.target.value || null })}
            className="rounded-md border border-borda bg-fundo px-2 py-0.5 outline-none"
          />
          <span className="text-apagado">até</span>
          <input
            type="date"
            value={p.gravacao_fim ?? ''}
            min={p.gravacao_inicio ?? undefined}
            onChange={(e) => salvar({ gravacao_fim: e.target.value || null })}
            className="rounded-md border border-borda bg-fundo px-2 py-0.5 outline-none"
          />
        </div>
      </Campo>
      <Campo nome="Gestor">
        <Seletor valor={p.gestor_id} opcoes={opcoesPessoas} aoMudar={(v) => salvar({ gestor_id: v })} vazio="—" className="w-full" />
      </Campo>
      <Campo nome="Resp. criativo">
        <Seletor valor={p.criativo_id} opcoes={opcoesPessoas} aoMudar={(v) => salvar({ criativo_id: v })} vazio="—" className="w-full" />
      </Campo>
      <Campo nome="Pasta">
        {pasta ? (
          <div className="flex min-w-0 items-center gap-2">
            <code className="min-w-0 truncate font-mono text-[11px] text-suave" title={pasta}>
              {pasta}
            </code>
            <button
              className="shrink-0 text-[12px] text-destaque hover:underline"
              onClick={() => {
                navigator.clipboard.writeText(pasta)
                setCopiado(true)
                setTimeout(() => setCopiado(false), 1500)
              }}
            >
              {copiado ? 'copiado ✓' : 'copiar'}
            </button>
          </div>
        ) : (
          <span className="text-[12px] text-apagado">Preencha a gravação para ver o nome</span>
        )}
      </Campo>
    </div>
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
  const [aplicando, setAplicando] = useState(false)
  const feitas = etapas.filter((e) => e.status === 'feito').length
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
        <div key={e.id} className="group flex items-center gap-3 px-3 py-2">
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
          {e.automatica && (
            <span
              className="text-[11px] text-apagado"
              title="O Director marca esta etapa sozinho quando encontra a cópia certa num disco."
            >
              automática
            </span>
          )}
          <Seletor<StatusEtapa>
            valor={e.status}
            opcoes={STATUS_ETAPA.map((s) => ({ id: s.id, nome: s.nome }))}
            aoMudar={(v) => v && salvar(e, { status: v })}
            className={`text-[12px] ${classeStatus(e.status)}`}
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
  const [nome, setNome] = useState('')
  const [formato, setFormato] = useState('')
  const [prazo, setPrazo] = useState('')

  async function adicionar(ev: FormEvent) {
    ev.preventDefault()
    if (!nome.trim()) return
    const falha = await h.criar(
      'entregas',
      {
        projeto_id: projetoId,
        nome: nome.trim(),
        formato: formato.trim(),
        prazo: prazo || null,
        ordem: (entregas.at(-1)?.ordem ?? -1) + 1
      },
      `entrega “${nome.trim()}” criada`
    )
    aoErro(falha)
    if (!falha) {
      setNome('')
      setFormato('')
    }
  }

  const aprovadas = entregas.filter((e) => e.status === 'aprovada').length
  return (
    <Secao className="mt-5" titulo="Entregas" detalhe={entregas.length ? `${aprovadas} de ${entregas.length} aprovadas` : undefined}>
      {entregas.map((e) => (
        <div key={e.id} className="group px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <TextoEditavel
                valor={e.nome}
                aoSalvar={(v) => v.trim() && salvar(e, { nome: v.trim() })}
                className={e.status === 'aprovada' ? 'text-apagado' : ''}
              />
            </div>
            <Seletor<StatusEntrega>
              valor={e.status}
              opcoes={STATUS_ENTREGA.map((s) => ({ id: s.id, nome: s.nome }))}
              aoMudar={(v) => v && salvar(e, { status: v })}
              className={`text-[12px] ${classeStatus(e.status)}`}
            />
            <Remover aoRemover={async () => aoErro(await h.apagar('entregas', e.id, `entrega “${e.nome}” removida`))} />
          </div>
          <div className="mt-1 flex items-center gap-2 text-[12px] text-apagado">
            <div className="min-w-0 flex-1">
              <TextoEditavel valor={e.formato} vazio="+ formato/duração" aoSalvar={(v) => salvar(e, { formato: v.trim() })} />
            </div>
            {e.rodadas_alteracao > 0 && (
              <span className="shrink-0 text-orange-300">
                {e.rodadas_alteracao} {e.rodadas_alteracao === 1 ? 'alteração' : 'alterações'}
              </span>
            )}
            <input
              type="date"
              value={e.prazo ?? ''}
              onChange={(ev) => salvar(e, { prazo: ev.target.value || null })}
              title={e.prazo ? textoPrazo(e.prazo) : 'Sem prazo'}
              className={`shrink-0 rounded-md border border-borda bg-painel px-1.5 py-0.5 text-[12px] outline-none ${
                e.status !== 'aprovada' ? corPrazo(e.prazo ? diasAte(e.prazo) : null) : 'text-apagado'
              }`}
            />
            <Responsavel id={e.responsavel_id} aoMudar={(v) => salvar(e, { responsavel_id: v })} />
          </div>
        </div>
      ))}
      <form onSubmit={adicionar} className="flex flex-col gap-2 px-3 py-2.5">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nova entrega (ex.: Vídeo principal)" className={`${campo} w-full`} spellCheck={false} />
        {nome.trim() && (
          <div className="flex items-center gap-2">
            <input value={formato} onChange={(e) => setFormato(e.target.value)} placeholder="Formato (ex.: 15 min)" className={`${campo} min-w-0 flex-1`} spellCheck={false} />
            <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} className={`${campo} w-36 shrink-0`} />
            <Botao tipo="submit">Adicionar</Botao>
          </div>
        )}
      </form>
    </Secao>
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
        <div key={r.id} className="group flex items-center gap-3 px-3 py-2">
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
  const { porId, pessoas } = useEquipe()
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const { dados } = useConsulta<Atividade[]>(
    () =>
      supabase.from('atividades').select('*').eq('projeto_id', projetoId).order('criado_em', { ascending: false }).limit(200),
    [projetoId],
    ['atividades']
  )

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
            <div key={a.id} className="group mb-3 rounded-md border border-borda bg-fundo p-3">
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
              <div className="whitespace-pre-wrap leading-relaxed select-text">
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
/** Mostra a pessoa responsável; se não houver, oferece "Eu faço". */
export function Responsavel({ id, aoMudar }: { id: string | null; aoMudar: (v: string | null) => void }) {
  const { perfil } = useSessao()
  const { pessoas } = useEquipe()
  const opcoes = pessoas.filter((p) => p.ativo || p.id === id).map((p) => ({ id: p.id, nome: p.nome }))
  if (!id)
    return (
      <div className="flex items-center gap-1">
        <button
          onClick={() => perfil && aoMudar(perfil.id)}
          className="rounded-md border border-dashed border-apagado px-2 py-0.5 text-[12px] text-suave hover:border-destaque hover:text-texto"
        >
          Eu faço
        </button>
        <Seletor valor={null} opcoes={opcoes} aoMudar={aoMudar} vazio="…" className="w-8 text-[12px]" />
      </div>
    )
  return <Seletor valor={id} opcoes={opcoes} aoMudar={aoMudar} vazio="Sem dono" className="max-w-36 text-[12px]" />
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
