import { useState, type FormEvent, type ReactNode } from 'react'
import {
  STATUS_ENTREGA,
  STATUS_ETAPA,
  STATUS_PROJETO,
  TIPOS_TRABALHO,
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
  type StatusProjeto,
  type TipoTrabalho
} from '@director/core'
import { supabase } from './supabase'
import { escrever, useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { Avatar, Botao, Mensagem, Pilula, Seletor, corPrazo } from './ui'
import { classeInput } from './Projetos'
import { Copias } from './Copias'

const campo = classeInput.replace('w-full ', '')

type ProjetoCompleto = TProjeto & {
  cliente: { id: string; nome: string } | null
  etapas: Etapa[]
  entregas: Entrega[]
  referencias: Referencia[]
}

/** Tela de um projeto: cabeçalho, etapas, entregas, referências e mural. */
export function Projeto({ id, aoVoltar }: { id: string; aoVoltar: () => void }) {
  const { perfil } = useSessao()
  const [erro, setErro] = useState<string | null>(null)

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

  // Depois de qualquer escrita, recarrega na hora (sem esperar o aviso do tempo real).
  const aposEscrever = (falha: string | null) => {
    setErro(falha)
    recarregar()
  }
  async function salvar(tabela: string, linhaId: string, campos: Record<string, unknown>) {
    aposEscrever(await escrever(supabase.from(tabela).update(campos).eq('id', linhaId)))
  }
  const salvarProjeto = (campos: Partial<TProjeto>) => salvar('projetos', id, campos)

  if (erroCarga)
    return (
      <div className="p-8">
        <Mensagem tipo="erro">{erroCarga}</Mensagem>
      </div>
    )
  if (!p) return null

  const etapas = [...p.etapas].sort((a, b) => a.ordem - b.ordem)
  const entregas = [...p.entregas].sort((a, b) => a.ordem - b.ordem)
  const prazo = prazoDoProjeto(entregas)
  const pasta =
    p.gravacao_inicio && p.cliente ? nomeDePasta(dataLocal(p.gravacao_inicio), p.cliente.nome, p.nome) : null

  return (
    <div className="flex h-full min-h-0">
      {/* Coluna principal */}
      <div className="min-w-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl px-8 py-6">
          <button onClick={aoVoltar} className="mb-4 text-suave hover:text-texto">
            ← Projetos
          </button>

          <div className="mb-1 text-suave">{p.cliente?.nome}</div>
          <TextoEditavel
            valor={p.nome}
            aoSalvar={(nome) => nome.trim() && salvarProjeto({ nome: nome.trim() })}
            className="mb-4 text-[22px] font-semibold tracking-tight"
          />

          <Cabecalho p={p} prazo={prazo} pasta={pasta} salvar={salvarProjeto} />

          {erro && (
            <div className="mt-4">
              <Mensagem tipo="erro">{erro}</Mensagem>
            </div>
          )}

          <Copias projeto={{ id, nome: p.nome, status: p.status }} />
          <Etapas projetoId={id} etapas={etapas} salvar={(eid, c) => salvar('etapas', eid, c)} aoErro={aposEscrever} />
          <Entregas projetoId={id} entregas={entregas} salvar={(eid, c) => salvar('entregas', eid, c)} aoErro={aposEscrever} />
          <Referencias projetoId={id} referencias={p.referencias} aoErro={aposEscrever} />

          {perfil?.papel === 'admin' && (
            <div className="mt-12 border-t border-borda pt-4 text-[12px] text-apagado">
              Admin:{' '}
              <button
                className="text-red-300 hover:underline"
                onClick={async () => {
                  if (!confirm(`Excluir "${p.nome}" para sempre, com etapas, entregas e mural?\n\nPara só tirar da lista, mude o status para Arquivado ou Cancelado.`)) return
                  const falha = await escrever(supabase.from('projetos').delete().eq('id', id))
                  if (falha) setErro(falha)
                  else aoVoltar()
                }}
              >
                excluir projeto
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mural */}
      <Mural projetoId={id} />
    </div>
  )
}

// ---------------------------------------------------------------------
// Cabeçalho com os campos do projeto
// ---------------------------------------------------------------------
function Cabecalho({
  p,
  prazo,
  pasta,
  salvar
}: {
  p: ProjetoCompleto
  prazo: string | null
  pasta: string | null
  salvar: (c: Partial<TProjeto>) => void
}) {
  const { pessoas } = useEquipe()
  const opcoesPessoas = pessoas.filter((x) => x.ativo).map((x) => ({ id: x.id, nome: x.nome }))
  const [copiado, setCopiado] = useState(false)

  return (
    <div className="grid grid-cols-[140px_1fr] items-center gap-x-4 gap-y-2.5 rounded-lg border border-borda bg-painel p-4">
      <Campo nome="Status">
        <Seletor<StatusProjeto>
          valor={p.status}
          opcoes={STATUS_PROJETO.map((s) => ({ id: s.id, nome: s.nome }))}
          aoMudar={(v) => v && salvar({ status: v })}
        />
      </Campo>
      <Campo nome="Próximo prazo">
        <span className={corPrazo(prazo ? diasAte(prazo) : null)}>
          {prazo ? `${textoPrazo(prazo)} (${dataLocal(prazo).toLocaleDateString('pt-BR')})` : 'Sem entregas com prazo'}
        </span>
      </Campo>
      <Campo nome="Tipo">
        <div className="flex gap-1">
          {TIPOS_TRABALHO.map((t) => {
            const marcado = p.tipos.includes(t.id)
            return (
              <button
                key={t.id}
                onClick={() =>
                  salvar({ tipos: (marcado ? p.tipos.filter((x) => x !== t.id) : [...p.tipos, t.id]) as TipoTrabalho[] })
                }
                className={`rounded border px-2 py-0.5 text-[12px] ${
                  marcado ? 'border-destaque/60 bg-destaque/15' : 'border-borda text-apagado hover:text-texto'
                }`}
              >
                {t.nome}
              </button>
            )
          })}
        </div>
      </Campo>
      <Campo nome="Gravação">
        <div className="flex items-center gap-2">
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
        <Seletor valor={p.gestor_id} opcoes={opcoesPessoas} aoMudar={(v) => salvar({ gestor_id: v })} vazio="—" />
      </Campo>
      <Campo nome="Resp. criativo">
        <Seletor valor={p.criativo_id} opcoes={opcoesPessoas} aoMudar={(v) => salvar({ criativo_id: v })} vazio="—" />
      </Campo>
      <Campo nome="Pasta">
        {pasta ? (
          <div className="flex items-center gap-2">
            <code className="truncate font-mono text-[12px] text-suave">{pasta}</code>
            <button
              className="shrink-0 text-[12px] text-destaque hover:underline"
              onClick={() => {
                navigator.clipboard.writeText(pasta)
                setCopiado(true)
                setTimeout(() => setCopiado(false), 1500)
              }}
            >
              {copiado ? 'copiado ✓' : 'copiar nome'}
            </button>
          </div>
        ) : (
          <span className="text-apagado">Preencha a data de gravação para ver o nome da pasta</span>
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
  salvar: (id: string, c: Partial<Etapa>) => void
  aoErro: (e: string | null) => void
}) {
  const feitas = etapas.filter((e) => e.status === 'feito').length
  return (
    <Secao titulo="Etapas" detalhe={etapas.length ? `${feitas} de ${etapas.length}` : undefined}>
      {etapas.map((e) => (
        <div key={e.id} className="group flex items-center gap-3 px-3 py-2">
          <button
            onClick={() => salvar(e.id, { status: e.status === 'feito' ? 'a_fazer' : 'feito' })}
            title={e.status === 'feito' ? 'Desmarcar' : 'Marcar como feito'}
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              e.status === 'feito' ? 'border-emerald-400 bg-emerald-400/20 text-emerald-300' : 'border-apagado hover:border-texto'
            }`}
          >
            {e.status === 'feito' && <span className="text-[10px]">✓</span>}
          </button>
          <div className={`min-w-0 flex-1 ${e.status === 'feito' ? 'text-apagado line-through' : ''}`}>
            <TextoEditavel valor={e.nome} aoSalvar={(nome) => nome.trim() && salvar(e.id, { nome: nome.trim() })} />
          </div>
          {e.automatica && (
            <span
              className="text-[11px] text-apagado"
              title="Na fase 3 o Director marca esta etapa sozinho, olhando os discos. Por enquanto, marque à mão."
            >
              automática
            </span>
          )}
          <Seletor<StatusEtapa>
            valor={e.status}
            opcoes={STATUS_ETAPA.map((s) => ({ id: s.id, nome: s.nome }))}
            aoMudar={(v) => v && salvar(e.id, { status: v })}
            className="text-[12px]"
          />
          <Responsavel id={e.responsavel_id} aoMudar={(v) => salvar(e.id, { responsavel_id: v })} />
          <Remover aoRemover={async () => aoErro(await escrever(supabase.from('etapas').delete().eq('id', e.id)))} />
        </div>
      ))}
      <Adicionar
        placeholder="Nova etapa…"
        aoAdicionar={async (nome) =>
          aoErro(
            await escrever(
              supabase.from('etapas').insert({
                projeto_id: projetoId,
                nome,
                ordem: (etapas.at(-1)?.ordem ?? -1) + 1
              })
            )
          )
        }
      />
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
  salvar: (id: string, c: Partial<Entrega>) => void
  aoErro: (e: string | null) => void
}) {
  const [nome, setNome] = useState('')
  const [formato, setFormato] = useState('')
  const [prazo, setPrazo] = useState('')

  async function adicionar(ev: FormEvent) {
    ev.preventDefault()
    if (!nome.trim()) return
    const falha = await escrever(
      supabase.from('entregas').insert({
        projeto_id: projetoId,
        nome: nome.trim(),
        formato: formato.trim(),
        prazo: prazo || null,
        ordem: (entregas.at(-1)?.ordem ?? -1) + 1
      })
    )
    aoErro(falha)
    if (!falha) {
      setNome('')
      setFormato('')
    }
  }

  const aprovadas = entregas.filter((e) => e.status === 'aprovada').length
  return (
    <Secao titulo="Entregas" detalhe={entregas.length ? `${aprovadas} de ${entregas.length} aprovadas` : undefined}>
      {entregas.map((e) => (
        <div key={e.id} className="group flex items-center gap-3 px-3 py-2">
          <div className="min-w-0 flex-1">
            <TextoEditavel
              valor={e.nome}
              aoSalvar={(v) => v.trim() && salvar(e.id, { nome: v.trim() })}
              className={e.status === 'aprovada' ? 'text-apagado' : ''}
            />
            <div className="flex items-center gap-2 text-[12px] text-apagado">
              <TextoEditavel
                valor={e.formato}
                vazio="+ formato/duração"
                aoSalvar={(v) => salvar(e.id, { formato: v.trim() })}
              />
              {e.rodadas_alteracao > 0 && (
                <span className="text-orange-300">
                  · {e.rodadas_alteracao} {e.rodadas_alteracao === 1 ? 'alteração' : 'alterações'}
                </span>
              )}
            </div>
          </div>
          <input
            type="date"
            value={e.prazo ?? ''}
            onChange={(ev) => salvar(e.id, { prazo: ev.target.value || null })}
            title={e.prazo ? textoPrazo(e.prazo) : 'Sem prazo'}
            className={`rounded-md border border-borda bg-painel px-2 py-0.5 text-[12px] outline-none ${
              e.status !== 'aprovada' ? corPrazo(e.prazo ? diasAte(e.prazo) : null) : 'text-apagado'
            }`}
          />
          <Seletor<StatusEntrega>
            valor={e.status}
            opcoes={STATUS_ENTREGA.map((s) => ({ id: s.id, nome: s.nome }))}
            aoMudar={(v) => v && salvar(e.id, { status: v })}
            className="text-[12px]"
          />
          <Responsavel id={e.responsavel_id} aoMudar={(v) => salvar(e.id, { responsavel_id: v })} />
          <Remover aoRemover={async () => aoErro(await escrever(supabase.from('entregas').delete().eq('id', e.id)))} />
        </div>
      ))}
      <form onSubmit={adicionar} className="flex items-center gap-2 px-3 py-2">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nova entrega (ex.: Vídeo principal)" className={`${campo} min-w-0 flex-1`} spellCheck={false} />
        <input value={formato} onChange={(e) => setFormato(e.target.value)} placeholder="Formato (ex.: 15 min)" className={`${campo} w-40 shrink-0`} spellCheck={false} />
        <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} className={`${campo} w-36 shrink-0`} />
        <Botao tipo="submit" desabilitado={!nome.trim()}>
          Adicionar
        </Botao>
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
  const [url, setUrl] = useState('')
  const [titulo, setTitulo] = useState('')

  async function adicionar(ev: FormEvent) {
    ev.preventDefault()
    let link = url.trim()
    if (!link) return
    if (!/^https?:\/\//i.test(link)) link = `https://${link}`
    const falha = await escrever(supabase.from('referencias').insert({ projeto_id: projetoId, url: link, titulo: titulo.trim() }))
    aoErro(falha)
    if (!falha) {
      setUrl('')
      setTitulo('')
    }
  }

  return (
    <Secao titulo="Referências" detalhe={referencias.length ? String(referencias.length) : undefined}>
      {referencias.map((r) => (
        <div key={r.id} className="group flex items-center gap-3 px-3 py-2">
          <a href={r.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-destaque hover:underline">
            {r.titulo || r.url}
          </a>
          {r.titulo && <span className="max-w-[40%] truncate text-[12px] text-apagado">{new URL(r.url).hostname}</span>}
          <Remover aoRemover={async () => aoErro(await escrever(supabase.from('referencias').delete().eq('id', r.id)))} />
        </div>
      ))}
      <form onSubmit={adicionar} className="flex items-center gap-2 px-3 py-2">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Cole um link (Drive, YouTube, Pinterest…)" className={`${campo} min-w-0 flex-1`} spellCheck={false} />
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Título (opcional)" className={`${campo} w-52 shrink-0`} spellCheck={false} />
        <Botao tipo="submit" desabilitado={!url.trim()}>
          Adicionar
        </Botao>
      </form>
    </Secao>
  )
}

// ---------------------------------------------------------------------
// Mural de atividade
// ---------------------------------------------------------------------
function Mural({ projetoId }: { projetoId: string }) {
  const { perfil } = useSessao()
  const { porId } = useEquipe()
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
      supabase.from('atividades').insert({ projeto_id: projetoId, tipo: 'comentario', texto: texto.trim() })
    )
    setErro(falha)
    if (!falha) setTexto('')
  }

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-borda bg-painel">
      <div className="border-b border-borda px-4 py-3 font-medium">Mural</div>
      <form onSubmit={comentar} className="border-b border-borda p-3">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) comentar(e)
          }}
          rows={3}
          placeholder="Escreva um comentário… (⌘↵ para enviar)"
          className="w-full resize-none rounded-md border border-borda bg-fundo px-3 py-2 outline-none select-text placeholder:text-apagado focus:border-destaque/70"
        />
        {erro && <div className="mt-2"><Mensagem tipo="erro">{erro}</Mensagem></div>}
        <div className="mt-2 flex justify-end">
          <Botao tipo="submit" principal desabilitado={!texto.trim()}>
            Comentar
          </Botao>
        </div>
      </form>
      <div className="flex-1 overflow-auto p-3">
        {(dados ?? []).map((a) => {
          const autor = a.autor_id ? porId.get(a.autor_id) : null
          const nome = autor?.nome ?? 'Alguém'
          return a.tipo === 'comentario' ? (
            <div key={a.id} className="group mb-3 rounded-md border border-borda bg-fundo p-3">
              <div className="mb-1 flex items-center gap-2 text-[12px]">
                <Avatar nome={nome} tamanho={18} />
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
              <div className="whitespace-pre-wrap leading-relaxed select-text">{a.texto}</div>
            </div>
          ) : (
            <div key={a.id} className="mb-3 px-1 text-[12px] leading-snug text-apagado">
              <span className="text-suave">{nome}</span> {a.texto} · {quando(a.criado_em)}
            </div>
          )
        })}
      </div>
    </aside>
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
function Secao({ titulo, detalhe, children }: { titulo: string; detalhe?: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <div className="mb-2 flex items-baseline gap-2">
        <h2 className="font-medium">{titulo}</h2>
        {detalhe && <span className="text-apagado">{detalhe}</span>}
      </div>
      <div className="divide-y divide-borda/70 rounded-lg border border-borda bg-painel">{children}</div>
    </section>
  )
}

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
