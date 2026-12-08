import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  STATUS_ATIVOS,
  STATUS_PROJETO,
  nomeDePasta,
  prazoDoProjeto,
  dataLocal,
  type Cliente,
  type Copia,
  type Entrega,
  type Etapa,
  type Modelo,
  type Projeto,
  type StatusProjeto
} from '@director/core'
import { supabase } from './supabase'
import { useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { useSincronizacao } from './sincronizacao'
import { useHistorico } from './historico'
import { EscolherTipos, useNomesTipos } from './Tipos'
import { criarEtapasDoModelo } from './Modelos'
import { Avatar, BARRA_STATUS, Botao, Mensagem, Modal, Pilula, PilulaTipo, SeloPrazo, Seletor, situacaoPrazo } from './ui'

export type ProjetoLista = Projeto & {
  cliente: { nome: string } | null
  entregas: Pick<Entrega, 'prazo' | 'status'>[]
  etapas: Pick<Etapa, 'status'>[]
}

const nomeStatus = (s: StatusProjeto) => STATUS_PROJETO.find((x) => x.id === s)?.nome ?? s

type Aba = 'todos' | 'ativos' | 'entregues'
const ABAS: [Aba, string][] = [
  ['todos', 'Todos'],
  ['ativos', 'Em andamento'],
  ['entregues', 'Entregues']
]

// ---------------------------------------------------------------------
// Colunas
// ---------------------------------------------------------------------
type ColunaId =
  | 'cliente'
  | 'tipo'
  | 'status'
  | 'prazo'
  | 'gravacao'
  | 'gestor'
  | 'criativo'
  | 'etapas'
  | 'entregas'
  | 'onde'
  | 'backup'
  | 'criado'

const COLUNAS: { id: ColunaId; nome: string; padrao: boolean; largura: string }[] = [
  { id: 'cliente', nome: 'Cliente', padrao: false, largura: 'w-40' },
  { id: 'tipo', nome: 'Tipo', padrao: false, largura: 'w-32' },
  { id: 'status', nome: 'Status', padrao: true, largura: 'w-28' },
  { id: 'prazo', nome: 'Próximo prazo', padrao: true, largura: 'w-28' },
  { id: 'gravacao', nome: 'Gravação', padrao: true, largura: 'w-24' },
  { id: 'gestor', nome: 'Gestor', padrao: true, largura: 'w-32' },
  { id: 'criativo', nome: 'Resp. criativo', padrao: false, largura: 'w-36' },
  { id: 'etapas', nome: 'Etapas', padrao: true, largura: 'w-24' },
  { id: 'entregas', nome: 'Entregas', padrao: false, largura: 'w-24' },
  { id: 'onde', nome: 'Onde está', padrao: true, largura: 'w-40' },
  { id: 'backup', nome: 'Backup', padrao: false, largura: 'w-36' },
  { id: 'criado', nome: 'Criado em', padrao: false, largura: 'w-28' }
]

type Ordem = { por: 'nome' | ColunaId; sobe: boolean }

const CHAVE_COLUNAS = 'director:projetos-colunas'
const CHAVE_ORDEM = 'director:projetos-ordem'

function lerLocal<T>(chave: string, padrao: T): T {
  try {
    const v = localStorage.getItem(chave)
    return v ? (JSON.parse(v) as T) : padrao
  } catch {
    return padrao
  }
}

type Backup = { texto: string; cor: string; peso: number; dica: string }

function situacaoBackup(p: ProjetoLista, copias: Copia[]): Backup {
  const presentes = copias.filter((c) => c.presente)
  const discos = new Set(presentes.map((c) => c.disco_id)).size
  const temArquivo = presentes.some((c) => c.papel === 'arquivo' && c.estado === 'completo')
  if (discos === 0) return { texto: 'Sem cópia', cor: 'text-apagado', peso: 0, dica: 'Nenhum disco tem este projeto.' }
  if (['entregue', 'arquivado'].includes(p.status) && !temArquivo)
    return {
      texto: 'Falta guardar no HD',
      cor: 'text-orange-300',
      peso: 1,
      dica: 'Projeto entregue, mas ainda sem uma cópia completa num HD de arquivamento.'
    }
  if (discos === 1) return { texto: 'Cópia única', cor: 'text-amber-300', peso: 2, dica: 'Está em um disco só: se ele falhar, o projeto se perde.' }
  return { texto: `${discos} cópias`, cor: 'text-emerald-300', peso: 3, dica: `Está em ${discos} discos.` }
}

/** Lista de projetos com busca, filtros, ordenação e colunas escolhidas por quem usa. */
export function Projetos({ aoAbrir }: { aoAbrir: (id: string) => void }) {
  const { porId, pessoas, tipos } = useEquipe()
  const s = useSincronizacao()
  const nomesTipos = useNomesTipos()
  const [busca, setBusca] = useState('')
  const [aba, setAba] = useState<Aba>('todos')
  const [criando, setCriando] = useState(false)
  const [filtroCliente, setFiltroCliente] = useState<string | null>(null)
  const [filtroTipo, setFiltroTipo] = useState<string | null>(null)
  const [filtroStatus, setFiltroStatus] = useState<StatusProjeto | null>(null)
  const [filtroPessoa, setFiltroPessoa] = useState<string | null>(null)
  const [filtroDisco, setFiltroDisco] = useState<string | null>(null)
  const [filtroPrazo, setFiltroPrazo] = useState<'atrasado' | 'semana' | null>(null)
  const [mostrarFiltros, setMostrarFiltros] = useState(false)
  const [colunas, setColunas] = useState<ColunaId[]>(() =>
    lerLocal(CHAVE_COLUNAS, COLUNAS.filter((c) => c.padrao).map((c) => c.id))
  )
  const [ordem, setOrdem] = useState<Ordem>(() => lerLocal(CHAVE_ORDEM, { por: 'prazo', sobe: true }))

  useEffect(() => localStorage.setItem(CHAVE_COLUNAS, JSON.stringify(colunas)), [colunas])
  useEffect(() => localStorage.setItem(CHAVE_ORDEM, JSON.stringify(ordem)), [ordem])

  const { dados, erro } = useConsulta<ProjetoLista[]>(
    () =>
      supabase
        .from('projetos')
        .select('*, cliente:clientes(nome), entregas(prazo,status), etapas(status)')
        .eq('acervo', false),
    [],
    ['projetos', 'clientes', 'entregas', 'etapas']
  )

  const copiasDe = useMemo(() => {
    const m = new Map<string, Copia[]>()
    for (const c of s.copias) m.set(c.projeto_id, [...(m.get(c.projeto_id) ?? []), c])
    return m
  }, [s.copias])
  const discoPorId = useMemo(() => new Map(s.discos.map((d) => [d.id, d])), [s.discos])

  const clientes = useMemo(
    () =>
      [...new Map((dados ?? []).filter((p) => p.cliente).map((p) => [p.cliente_id, p.cliente!.nome])).entries()]
        .map(([id, nome]) => ({ id, nome }))
        .sort((a, b) => a.nome.localeCompare(b.nome)),
    [dados]
  )

  const filtrosAtivos = [filtroCliente, filtroTipo, filtroStatus, filtroPessoa, filtroDisco, filtroPrazo].filter(Boolean).length

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    const linhas = (dados ?? [])
      .filter((p) =>
        aba === 'ativos' ? STATUS_ATIVOS.includes(p.status) : aba === 'entregues' ? p.status === 'entregue' : true
      )
      .filter((p) => !termo || `${p.nome} ${p.cliente?.nome ?? ''}`.toLowerCase().includes(termo))
      .filter((p) => !filtroCliente || p.cliente_id === filtroCliente)
      .filter((p) => !filtroTipo || p.tipos.includes(filtroTipo))
      .filter((p) => !filtroStatus || p.status === filtroStatus)
      .filter((p) => !filtroPessoa || p.gestor_id === filtroPessoa || p.criativo_id === filtroPessoa)
      .filter((p) => !filtroDisco || (copiasDe.get(p.id) ?? []).some((c) => c.disco_id === filtroDisco && c.presente))
      .map((p) => {
        const cs = copiasDe.get(p.id) ?? []
        return {
          ...p,
          prazo: prazoDoProjeto(p.entregas as Entrega[]),
          copiasP: cs.filter((c) => c.presente),
          backup: situacaoBackup(p, cs)
        }
      })
      .filter((p) => {
        if (!filtroPrazo) return true
        const sit = situacaoPrazo(p.prazo)
        return filtroPrazo === 'atrasado' ? sit === 'atrasado' : sit === 'atrasado' || sit === 'semana'
      })

    type L = (typeof linhas)[number]
    const valor = (p: L): string | number => {
      switch (ordem.por) {
        case 'nome':
          return p.nome.toLowerCase()
        case 'cliente':
          return (p.cliente?.nome ?? '').toLowerCase()
        case 'tipo':
          return nomesTipos(p.tipos)
        case 'status':
          return STATUS_PROJETO.findIndex((x) => x.id === p.status)
        case 'prazo':
          return p.prazo ?? '9999'
        case 'gravacao':
          return p.gravacao_inicio ?? '0000'
        case 'gestor':
          return (p.gestor_id ? porId.get(p.gestor_id)?.nome : '~') ?? '~'
        case 'criativo':
          return (p.criativo_id ? porId.get(p.criativo_id)?.nome : '~') ?? '~'
        case 'etapas':
          return p.etapas.length ? p.etapas.filter((e) => e.status === 'feito').length / p.etapas.length : -1
        case 'entregas':
          return p.entregas.length ? p.entregas.filter((e) => e.status === 'aprovada').length / p.entregas.length : -1
        case 'onde':
          return p.copiasP.length
        case 'backup':
          return p.backup.peso
        case 'criado':
          return p.criado_em
      }
    }
    return linhas.sort((a, b) => {
      const va = valor(a)
      const vb = valor(b)
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))
      return ordem.sobe ? r : -r
    })
  }, [dados, busca, aba, filtroCliente, filtroTipo, filtroStatus, filtroPessoa, filtroDisco, filtroPrazo, copiasDe, ordem, porId, nomesTipos])

  const visiveis = COLUNAS.filter((c) => colunas.includes(c.id))
  const ordenarPor = (por: Ordem['por']) => setOrdem((o) => (o.por === por ? { por, sobe: !o.sobe } : { por, sobe: true }))
  const seta = (por: Ordem['por']) => (ordem.por === por ? (ordem.sobe ? ' ↑' : ' ↓') : '')

  const celula = (p: (typeof lista)[number], c: ColunaId): ReactNode => {
    switch (c) {
      case 'cliente':
        return <span className="text-suave">{p.cliente?.nome}</span>
      case 'tipo':
        return <span className="text-suave">{nomesTipos(p.tipos) || '—'}</span>
      case 'status':
        return <Pilula status={p.status}>{nomeStatus(p.status)}</Pilula>
      case 'prazo':
        return <SeloPrazo iso={p.prazo} />
      case 'gravacao':
        return (
          <span className="text-suave">
            {p.gravacao_inicio ? dataLocal(p.gravacao_inicio).toLocaleDateString('pt-BR') : '—'}
          </span>
        )
      case 'gestor':
      case 'criativo': {
        const pessoa = (c === 'gestor' ? p.gestor_id : p.criativo_id) ? porId.get((c === 'gestor' ? p.gestor_id : p.criativo_id)!) : null
        return pessoa ? (
          <span className="flex min-w-0 items-center gap-2 text-suave">
            <Avatar nome={pessoa.nome} foto={pessoa.foto} tamanho={20} />
            <span className="truncate">{pessoa.nome}</span>
          </span>
        ) : (
          <span className="text-apagado">—</span>
        )
      }
      case 'etapas': {
        const total = p.etapas.length
        const feitas = p.etapas.filter((e) => e.status === 'feito').length
        if (!total) return <span className="text-apagado">—</span>
        return (
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-12 overflow-hidden rounded-full bg-elevado">
              <span className="block h-full rounded-full bg-emerald-400" style={{ width: `${(feitas / total) * 100}%` }} />
            </span>
            <span className="text-[12px] whitespace-nowrap text-suave">
              {feitas}/{total}
            </span>
          </span>
        )
      }
      case 'entregas': {
        const total = p.entregas.length
        if (!total) return <span className="text-apagado">—</span>
        return (
          <span className="text-[12px] whitespace-nowrap text-suave">
            {p.entregas.filter((e) => e.status === 'aprovada').length}/{total} aprov.
          </span>
        )
      }
      case 'onde':
        if (!p.copiasP.length) return <span className="text-apagado">—</span>
        return (
          <span className="flex flex-wrap gap-1">
            {[...new Set(p.copiasP.map((x) => x.disco_id))].map((id) => {
              const d = discoPorId.get(id)
              return d ? (
                <span key={id} className="flex items-center gap-1 rounded bg-elevado px-1.5 py-0.5 text-[11px] whitespace-nowrap text-suave">
                  <PilulaTipo tipo={d.tipo} mini />
                  {d.nome}
                </span>
              ) : null
            })}
          </span>
        )
      case 'backup':
        return <span title={p.backup.dica} className={`text-[12px] whitespace-nowrap ${p.backup.cor}`}>{p.backup.texto}</span>
      case 'criado':
        return <span className="text-suave">{new Date(p.criado_em).toLocaleDateString('pt-BR')}</span>
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-borda px-6 py-2.5">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar projeto ou cliente…"
          spellCheck={false}
          className="w-64 rounded-md border border-borda bg-painel px-3 py-1.5 outline-none select-text placeholder:text-apagado focus:border-destaque/70"
        />
        <div className="flex rounded-md border border-borda p-0.5">
          {ABAS.map(([id, nome]) => (
            <button
              key={id}
              onClick={() => setAba(id)}
              className={`rounded px-2.5 py-1 ${aba === id ? 'bg-elevado text-texto' : 'text-suave hover:text-texto'}`}
            >
              {nome}
            </button>
          ))}
        </div>
        <Botao onClick={() => setMostrarFiltros(!mostrarFiltros)} className={filtrosAtivos ? 'border-destaque/60 text-destaque' : ''}>
          Filtros{filtrosAtivos ? ` (${filtrosAtivos})` : ''}
        </Botao>
        <EscolherColunas colunas={colunas} aoMudar={setColunas} />
        <div className="flex-1" />
        <span className="text-[12px] whitespace-nowrap text-apagado">
          {!dados ? 'Carregando…' : `${lista.length} ${lista.length === 1 ? 'projeto' : 'projetos'}`}
        </span>
        <Botao principal onClick={() => setCriando(true)}>
          Novo projeto
        </Botao>
      </div>

      {mostrarFiltros && (
        <div className="flex flex-wrap items-center gap-2 border-b border-borda bg-painel px-6 py-2">
          <Seletor valor={filtroCliente} opcoes={clientes} aoMudar={setFiltroCliente} vazio="Clientes" className="max-w-48" />
          <Seletor valor={filtroTipo} opcoes={tipos.map((t) => ({ id: t.id, nome: t.nome }))} aoMudar={setFiltroTipo} vazio="Tipos" />
          <Seletor<StatusProjeto>
            valor={filtroStatus}
            opcoes={STATUS_PROJETO.map((x) => ({ id: x.id, nome: x.nome }))}
            aoMudar={setFiltroStatus}
            vazio="Status"
          />
          <Seletor
            valor={filtroPessoa}
            opcoes={pessoas.map((p) => ({ id: p.id, nome: p.nome }))}
            aoMudar={setFiltroPessoa}
            vazio="Pessoas"
          />
          <Seletor
            valor={filtroDisco}
            opcoes={s.discos.map((d) => ({ id: d.id, nome: d.nome }))}
            aoMudar={setFiltroDisco}
            vazio="Discos"
          />
          <Seletor<'atrasado' | 'semana'>
            valor={filtroPrazo}
            opcoes={[
              { id: 'atrasado', nome: 'Atrasados' },
              { id: 'semana', nome: 'Vencem em até 7 dias' }
            ]}
            aoMudar={setFiltroPrazo}
            vazio="Prazo"
          />
          {filtrosAtivos > 0 && (
            <button
              className="text-[12px] text-suave hover:text-texto"
              onClick={() => {
                setFiltroCliente(null)
                setFiltroTipo(null)
                setFiltroStatus(null)
                setFiltroPessoa(null)
                setFiltroDisco(null)
                setFiltroPrazo(null)
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>
      )}

      {erro && (
        <div className="p-6">
          <Mensagem tipo="erro">{erro}</Mensagem>
        </div>
      )}

      <div className="flex-1 overflow-auto">
        {dados && lista.length === 0 && (
          <div className="p-12 text-center text-suave">
            {dados.length === 0 ? 'Nenhum projeto ainda. Crie o primeiro em "Novo projeto".' : 'Nenhum projeto com esses filtros.'}
          </div>
        )}
        {lista.length > 0 && (
          <table className="w-full table-fixed">
            <thead className="sticky top-0 z-10 bg-fundo text-left text-[12px] text-apagado">
              <tr className="border-b border-borda">
                <Cabeca onClick={() => ordenarPor('nome')} className="min-w-64 pl-6">
                  Projeto{seta('nome')}
                </Cabeca>
                {visiveis.map((c) => (
                  <Cabeca key={c.id} onClick={() => ordenarPor(c.id)} className={c.largura}>
                    {c.nome}
                    {seta(c.id)}
                  </Cabeca>
                ))}
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} onClick={() => aoAbrir(p.id)} className="cursor-pointer border-b border-borda/60 hover:bg-elevado/60">
                  <td className="relative py-2.5 pr-3 pl-6">
                    <span className={`absolute top-2 bottom-2 left-2 w-1 rounded-full ${BARRA_STATUS[p.status]}`} />
                    <div className="truncate font-medium" title={p.nome}>{p.nome}</div>
                    {!colunas.includes('cliente') && <div className="truncate text-[12px] text-apagado">{p.cliente?.nome}</div>}
                  </td>
                  {visiveis.map((c) => (
                    <td key={c.id} className="truncate px-3 py-2.5">
                      {celula(p, c.id)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {criando && (
        <NovoProjeto
          aoFechar={() => setCriando(false)}
          aoCriar={(id) => {
            setCriando(false)
            aoAbrir(id)
          }}
        />
      )}
    </div>
  )
}

function Cabeca({ children, onClick, className = '' }: { children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <th className={`px-3 py-2 font-normal whitespace-nowrap ${className}`}>
      <button onClick={onClick} className="hover:text-texto">
        {children}
      </button>
    </th>
  )
}

/** Botão "Colunas" com a lista para marcar o que aparece. */
function EscolherColunas({ colunas, aoMudar }: { colunas: ColunaId[]; aoMudar: (c: ColunaId[]) => void }) {
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAberto(false)
    window.addEventListener('mousedown', fora)
    return () => window.removeEventListener('mousedown', fora)
  }, [aberto])
  return (
    <div ref={ref} className="relative">
      <Botao onClick={() => setAberto(!aberto)}>Colunas</Botao>
      {aberto && (
        <div className="absolute top-full left-0 z-30 mt-1 w-52 rounded-lg border border-borda bg-elevado p-1.5 shadow-2xl">
          {COLUNAS.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded px-2 py-1 hover:bg-painel">
              <input
                type="checkbox"
                checked={colunas.includes(c.id)}
                onChange={(e) =>
                  aoMudar(e.target.checked ? COLUNAS.filter((x) => x.id === c.id || colunas.includes(x.id)).map((x) => x.id) : colunas.filter((x) => x !== c.id))
                }
              />
              {c.nome}
            </label>
          ))}
          <button
            className="mt-1 w-full rounded px-2 py-1 text-left text-[12px] text-apagado hover:bg-painel hover:text-texto"
            onClick={() => aoMudar(COLUNAS.filter((c) => c.padrao).map((c) => c.id))}
          >
            Voltar ao padrão
          </button>
        </div>
      )}
    </div>
  )
}


/** Formulário de novo projeto. */
function NovoProjeto({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: (id: string) => void }) {
  const { perfil } = useSessao()
  const { pessoas, tipos: todosTipos } = useEquipe()
  const h = useHistorico()
  const ativos = pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))
  const { dados: clientes } = useConsulta<Cliente[]>(() => supabase.from('clientes').select('id,nome').order('nome'), [], ['clientes'])
  const { dados: modelos } = useConsulta<Modelo[]>(() => supabase.from('modelos').select('*').order('nome'), [], [])

  const [cliente, setCliente] = useState('')
  const [nome, setNome] = useState('')
  const [tipos, setTipos] = useState<string[]>([])
  // Começa com "Vídeo" marcado, se existir.
  useEffect(() => {
    const video = todosTipos.find((t) => t.nome.toLowerCase().startsWith('v'))
    if (video) setTipos((t) => (t.length ? t : [video.id]))
  }, [todosTipos])
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [gestor, setGestor] = useState<string | null>(perfil?.id ?? null)
  const [criativo, setCriativo] = useState<string | null>(null)
  const [modeloId, setModeloId] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [copiado, setCopiado] = useState(false)

  const pasta =
    inicio && cliente.trim() && nome.trim() ? nomeDePasta(dataLocal(inicio), cliente, nome) : null

  async function criar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    if (!cliente.trim() || !nome.trim()) return setErro('Preencha cliente e nome do projeto.')
    setSalvando(true)
    let projetoId: string | null = null
    const falha = await h.fazer(`projeto “${nome.trim()}” criado`, async (e) => {
      // Cliente: usa o existente (sem diferenciar maiúsculas) ou cria um novo.
      let clienteId = clientes?.find((c) => c.nome.toLowerCase() === cliente.trim().toLowerCase())?.id
      if (!clienteId) clienteId = (await e.criar<{ id: string }>('clientes', { nome: cliente.trim() }))[0].id
      const [novo] = await e.criar<{ id: string }>('projetos', {
        cliente_id: clienteId,
        nome: nome.trim(),
        tipos,
        gravacao_inicio: inicio || null,
        gravacao_fim: fim || null,
        gestor_id: gestor,
        criativo_id: criativo
      })
      projetoId = novo.id
      const modelo = modelos?.find((m) => m.id === modeloId)
      if (modelo) await criarEtapasDoModelo(e, novo.id, modelo, 0)
    })
    if (falha) {
      setErro(falha)
      setSalvando(false)
    } else if (projetoId) aoCriar(projetoId)
  }

  return (
    <Modal titulo="Novo projeto" aoFechar={aoFechar}>
      <form onSubmit={criar} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Rotulo texto="Cliente">
            <input
              list="lista-clientes"
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              autoFocus
              spellCheck={false}
              placeholder="Escolha ou digite um novo"
              className={classeInput}
            />
            <datalist id="lista-clientes">
              {clientes?.map((c) => <option key={c.id} value={c.nome} />)}
            </datalist>
          </Rotulo>
          <Rotulo texto="Nome do projeto">
            <input value={nome} onChange={(e) => setNome(e.target.value)} spellCheck={false} className={classeInput} />
          </Rotulo>
        </div>

        <Rotulo texto="Tipo de trabalho" grupo>
          <EscolherTipos valor={tipos} aoMudar={setTipos} />
        </Rotulo>

        <div className="grid grid-cols-2 gap-3">
          <Rotulo texto="Gravação: primeiro dia">
            <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className={classeInput} />
          </Rotulo>
          <Rotulo texto="Último dia (se mais de um)">
            <input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} className={classeInput} />
          </Rotulo>
          <Rotulo texto="Gestor do projeto">
            <Seletor valor={gestor} opcoes={ativos} aoMudar={setGestor} vazio="—" className="py-1.5" />
          </Rotulo>
          <Rotulo texto="Responsável criativo">
            <Seletor valor={criativo} opcoes={ativos} aoMudar={setCriativo} vazio="—" className="py-1.5" />
          </Rotulo>
        </div>

        <Rotulo texto="Etapas a partir do modelo">
          <Seletor
            valor={modeloId}
            opcoes={(modelos ?? []).map((m) => ({ id: m.id, nome: `${m.nome} (${m.etapas.length} etapas)` }))}
            aoMudar={setModeloId}
            vazio="Nenhum (começar vazio)"
            className="py-1.5"
          />
        </Rotulo>

        {pasta && (
          <div className="flex items-center gap-2 rounded-md border border-borda bg-fundo px-3 py-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-apagado">Nome da pasta</div>
              <div className="truncate font-mono text-[12px]">{pasta}</div>
            </div>
            <Botao
              onClick={() => {
                navigator.clipboard.writeText(pasta)
                setCopiado(true)
              }}
            >
              {copiado ? 'Copiado ✓' : 'Copiar nome'}
            </Botao>
          </div>
        )}

        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}

        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao tipo="submit" principal desabilitado={salvando}>
            {salvando ? 'Criando…' : 'Criar projeto'}
          </Botao>
        </div>
      </form>
    </Modal>
  )
}

export const classeInput =
  'w-full rounded-md border border-borda bg-fundo px-3 py-1.5 outline-none select-text placeholder:text-apagado focus:border-destaque/70'

/** Título pequeno em cima de um campo. Use `grupo` quando dentro houver botões (não um campo só). */
export function Rotulo({ texto, grupo, children }: { texto: string; grupo?: boolean; children: React.ReactNode }) {
  const Tag = grupo ? 'div' : 'label'
  return (
    <Tag className="flex flex-col gap-1.5">
      <span className="text-[12px] text-suave">{texto}</span>
      {children}
    </Tag>
  )
}
