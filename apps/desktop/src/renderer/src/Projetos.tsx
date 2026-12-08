// Projetos: dados compartilhados e as formas de ver no meio da janela (lista, cartões e quadro).
import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  STATUS_PROJETO,
  STATUS_ETAPA,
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
import { descrever, useHistorico } from './historico'
import { EscolherTipos, useNomesTipos } from './Tipos'
import { criarEtapasDoModelo } from './Modelos'
import { Avatar, BARRA_STATUS, Botao, Mensagem, Modal, Pilula, PilulaTipo, SeloPrazo, Seletor } from './ui'
import { IconeAjustes } from './icones'

export type ProjetoBruto = Projeto & {
  cliente: { nome: string } | null
  entregas: Pick<Entrega, 'id' | 'nome' | 'prazo' | 'status' | 'responsavel_id'>[]
  etapas: Pick<Etapa, 'id' | 'nome' | 'status' | 'ordem' | 'responsavel_id'>[]
}
export type ProjetoLista = ProjetoBruto & { prazo: string | null; copiasP: Copia[]; backup: Backup }

export const nomeStatus = (s: StatusProjeto) => STATUS_PROJETO.find((x) => x.id === s)?.nome ?? s

// ---------------------------------------------------------------------
// Dados: todos os projetos, carregados uma vez e usados pela janela toda
// ---------------------------------------------------------------------
type DadosProjetos = { projetos: ProjetoLista[] | null; erro: string | null; recarregar: () => void }
const ContextoProjetos = createContext<DadosProjetos>({ projetos: null, erro: null, recarregar: () => {} })

export function ProvedorProjetos({ children }: { children: ReactNode }) {
  const s = useSincronizacao()
  const { dados, erro, recarregar } = useConsulta<ProjetoBruto[]>(
    () =>
      supabase
        .from('projetos')
        .select(
          '*, cliente:clientes(nome), entregas(id,nome,prazo,status,responsavel_id), etapas(id,nome,status,ordem,responsavel_id)'
        ),
    [],
    ['projetos', 'clientes', 'entregas', 'etapas']
  )
  const projetos = useMemo(() => {
    if (!dados) return null
    const copiasDe = new Map<string, Copia[]>()
    for (const c of s.copias) copiasDe.set(c.projeto_id, [...(copiasDe.get(c.projeto_id) ?? []), c])
    return dados.map((p) => {
      const cs = copiasDe.get(p.id) ?? []
      return {
        ...p,
        etapas: [...p.etapas].sort((a, b) => a.ordem - b.ordem),
        prazo: prazoDoProjeto(p.entregas as Entrega[]),
        copiasP: cs.filter((c) => c.presente),
        backup: situacaoBackup(p, cs)
      }
    })
  }, [dados, s.copias])
  return <ContextoProjetos.Provider value={{ projetos, erro, recarregar }}>{children}</ContextoProjetos.Provider>
}

export const useProjetos = () => useContext(ContextoProjetos)

// ---------------------------------------------------------------------
// Situação do backup
// ---------------------------------------------------------------------
export type Backup = { texto: string; cor: string; peso: number; dica: string }

function situacaoBackup(p: Projeto, copias: Copia[]): Backup {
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

// ---------------------------------------------------------------------
// Etapas em quadradinhos (o "bater o olho" do Monday)
// ---------------------------------------------------------------------
const COR_ETAPA = {
  feito: 'bg-emerald-400',
  fazendo: 'bg-amber-400',
  a_fazer: 'bg-elevado ring-1 ring-inset ring-apagado/40'
}
const nomeEtapa = (s: string) => STATUS_ETAPA.find((x) => x.id === s)?.nome ?? s

export function QuadradosEtapas({ etapas, contagem = true }: { etapas: ProjetoLista['etapas']; contagem?: boolean }) {
  if (!etapas.length) return <span className="text-[12px] text-apagado">sem etapas</span>
  const feitas = etapas.filter((e) => e.status === 'feito').length
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="flex flex-wrap gap-[3px]">
        {etapas.map((e) => (
          <span key={e.id} title={`${e.nome}: ${nomeEtapa(e.status)}`} className={`h-2.5 w-2.5 rounded-[3px] ${COR_ETAPA[e.status]}`} />
        ))}
      </span>
      {contagem && (
        <span className="shrink-0 text-[11px] text-apagado">
          {feitas}/{etapas.length}
        </span>
      )}
    </span>
  )
}

/** Discos onde o projeto está, em etiquetas pequenas. */
export function EtiquetasDiscos({ copias }: { copias: Copia[] }) {
  const s = useSincronizacao()
  if (!copias.length) return <span className="text-apagado">—</span>
  return (
    <span className="flex flex-wrap gap-1">
      {[...new Set(copias.map((x) => x.disco_id))].map((id) => {
        const d = s.discos.find((x) => x.id === id)
        return d ? (
          <span key={id} className="flex items-center gap-1 rounded bg-elevado px-1.5 py-0.5 text-[11px] whitespace-nowrap text-suave">
            <PilulaTipo tipo={d.tipo} mini />
            {d.nome}
          </span>
        ) : null
      })}
    </span>
  )
}

// ---------------------------------------------------------------------
// Colunas da lista
// ---------------------------------------------------------------------
export type ColunaId =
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

export const COLUNAS: { id: ColunaId; nome: string; padrao: boolean; largura: string }[] = [
  { id: 'cliente', nome: 'Cliente', padrao: true, largura: 'w-40' },
  { id: 'status', nome: 'Status', padrao: true, largura: 'w-28' },
  { id: 'etapas', nome: 'Etapas', padrao: true, largura: 'w-48' },
  { id: 'prazo', nome: 'Próximo prazo', padrao: true, largura: 'w-28' },
  { id: 'tipo', nome: 'Tipo', padrao: false, largura: 'w-28' },
  { id: 'gravacao', nome: 'Gravação', padrao: false, largura: 'w-24' },
  { id: 'gestor', nome: 'Gestor', padrao: false, largura: 'w-36' },
  { id: 'criativo', nome: 'Resp. criativo', padrao: false, largura: 'w-36' },
  { id: 'entregas', nome: 'Entregas', padrao: false, largura: 'w-24' },
  { id: 'onde', nome: 'Onde está', padrao: false, largura: 'w-40' },
  { id: 'backup', nome: 'Backup', padrao: false, largura: 'w-36' },
  { id: 'criado', nome: 'Criado em', padrao: false, largura: 'w-28' }
]

export type Ordem = { por: 'nome' | ColunaId; sobe: boolean }
export const OPCOES_ORDEM: { id: Ordem['por']; nome: string }[] = [
  { id: 'prazo', nome: 'Prazo' },
  { id: 'nome', nome: 'Nome' },
  { id: 'cliente', nome: 'Cliente' },
  { id: 'status', nome: 'Status' },
  { id: 'gravacao', nome: 'Gravação' },
  { id: 'etapas', nome: 'Andamento das etapas' },
  { id: 'criado', nome: 'Mais recentes' }
]

/** Ordena projetos por uma coluna. */
export function ordenar(lista: ProjetoLista[], ordem: Ordem, nomesTipos: (ids: string[]) => string, nomePessoa: (id: string | null) => string) {
  const valor = (p: ProjetoLista): string | number => {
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
        return nomePessoa(p.gestor_id)
      case 'criativo':
        return nomePessoa(p.criativo_id)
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
  return [...lista].sort((a, b) => {
    const va = valor(a)
    const vb = valor(b)
    const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))
    return ordem.sobe ? r : -r
  })
}

function Pessoa({ id }: { id: string | null }) {
  const { porId } = useEquipe()
  const pessoa = id ? porId.get(id) : null
  return pessoa ? (
    <span className="flex min-w-0 items-center gap-2 text-suave">
      <Avatar nome={pessoa.nome} foto={pessoa.foto} tamanho={20} />
      <span className="truncate">{pessoa.nome}</span>
    </span>
  ) : (
    <span className="text-apagado">—</span>
  )
}

// ---------------------------------------------------------------------
// Lista (tabela)
// ---------------------------------------------------------------------
export function TabelaProjetos({
  lista,
  colunas,
  ordem,
  aoOrdenar,
  selecionado,
  aoSelecionar,
  aoAbrir
}: {
  lista: ProjetoLista[]
  colunas: ColunaId[]
  ordem: Ordem
  aoOrdenar: (por: Ordem['por']) => void
  selecionado: string | null
  aoSelecionar: (id: string) => void
  aoAbrir: (id: string) => void
}) {
  const nomesTipos = useNomesTipos()
  const visiveis = COLUNAS.filter((c) => colunas.includes(c.id))
  const seta = (por: Ordem['por']) => (ordem.por === por ? (ordem.sobe ? ' ↑' : ' ↓') : '')

  const celula = (p: ProjetoLista, c: ColunaId): ReactNode => {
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
        return <span className="text-suave">{p.gravacao_inicio ? dataLocal(p.gravacao_inicio).toLocaleDateString('pt-BR') : '—'}</span>
      case 'gestor':
        return <Pessoa id={p.gestor_id} />
      case 'criativo':
        return <Pessoa id={p.criativo_id} />
      case 'etapas':
        return <QuadradosEtapas etapas={p.etapas} />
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
        return <EtiquetasDiscos copias={p.copiasP} />
      case 'backup':
        return (
          <span title={p.backup.dica} className={`text-[12px] whitespace-nowrap ${p.backup.cor}`}>
            {p.backup.texto}
          </span>
        )
      case 'criado':
        return <span className="text-suave">{new Date(p.criado_em).toLocaleDateString('pt-BR')}</span>
    }
  }

  // Largura mínima: a coluna do nome fica com pelo menos 240 px; se não couber, a lista rola para o lado.
  const larguraPx = (w: string) => Number(w.replace('w-', '')) * 4
  const minimo = 240 + visiveis.reduce((t, c) => t + larguraPx(c.largura), 0)
  return (
    <table className="w-full table-fixed" style={{ minWidth: minimo }}>
      <thead className="sticky top-0 z-10 bg-fundo text-left text-[12px] text-apagado">
        <tr className="border-b border-borda">
          <Cabeca onClick={() => aoOrdenar('nome')} className="pl-6">
            Projeto{seta('nome')}
          </Cabeca>
          {visiveis.map((c) => (
            <Cabeca key={c.id} onClick={() => aoOrdenar(c.id)} className={c.largura}>
              {c.nome}
              {seta(c.id)}
            </Cabeca>
          ))}
        </tr>
      </thead>
      <tbody>
        {lista.map((p) => {
          const sel = p.id === selecionado
          return (
            <tr
              key={p.id}
              data-projeto={p.id}
              onClick={() => aoSelecionar(p.id)}
              onDoubleClick={() => aoAbrir(p.id)}
              title="Clique para ver o resumo; clique duas vezes para abrir"
              className={`border-b border-borda/60 ${sel ? 'bg-destaque/15' : 'hover:bg-elevado/50'}`}
            >
              <td className="relative py-2.5 pr-3 pl-6">
                <span className={`absolute top-2 bottom-2 left-2 w-1 rounded-full ${BARRA_STATUS[p.status]}`} />
                <div className="truncate font-medium" title={p.nome}>
                  {p.nome}
                </div>
                {!colunas.includes('cliente') && <div className="truncate text-[12px] text-apagado">{p.cliente?.nome}</div>}
              </td>
              {visiveis.map((c) => (
                <td key={c.id} className="truncate px-3 py-2.5">
                  {celula(p, c.id)}
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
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

// ---------------------------------------------------------------------
// Cartão do quadro
// ---------------------------------------------------------------------
function Cartao({ p, sel, aoSelecionar, aoAbrir }: { p: ProjetoLista; sel: boolean; aoSelecionar: () => void; aoAbrir: () => void }) {
  const { porId } = useEquipe()
  const pessoas = [p.gestor_id, p.criativo_id].filter((x, i, a): x is string => !!x && a.indexOf(x) === i)
  return (
    <button
      data-projeto={p.id}
      onClick={aoSelecionar}
      onDoubleClick={aoAbrir}
      draggable
      onDragStart={(e) => e.dataTransfer.setData('text/projeto', p.id)}
      className={`group relative flex w-full flex-col gap-2 overflow-hidden rounded-lg border bg-painel p-3 pl-4 text-left transition ${
        sel ? 'border-destaque ring-1 ring-destaque' : 'border-borda hover:border-apagado/60'
      }`}
    >
      <span className={`absolute top-0 bottom-0 left-0 w-1 ${BARRA_STATUS[p.status]}`} />
      <div className="flex items-center gap-2 text-[12px]">
        <span className="min-w-0 flex-1 truncate text-apagado">{p.cliente?.nome}</span>
        <SeloPrazo iso={p.prazo} vazio="" />
      </div>
      <div className="line-clamp-2 min-h-[2.5em] leading-tight font-medium" title={p.nome}>
        {p.nome}
      </div>
      <QuadradosEtapas etapas={p.etapas} />
      <div className="flex items-center gap-2">
        <Pilula status={p.status}>{nomeStatus(p.status)}</Pilula>
        <span className="flex-1" />
        {p.copiasP.length > 0 && (
          <span title={p.backup.dica} className={`text-[11px] ${p.backup.cor}`}>
            {new Set(p.copiasP.map((c) => c.disco_id)).size} {new Set(p.copiasP.map((c) => c.disco_id)).size === 1 ? 'disco' : 'discos'}
          </span>
        )}
        <span className="flex -space-x-1.5">
          {pessoas.map((id) => {
            const x = porId.get(id)
            return x ? <Avatar key={id} nome={x.nome} foto={x.foto} tamanho={20} /> : null
          })}
        </span>
      </div>
    </button>
  )
}

// ---------------------------------------------------------------------
// Quadro por status (arraste para mudar o status)
// ---------------------------------------------------------------------
const RECOLHIVEIS: StatusProjeto[] = ['arquivado', 'cancelado']

export function QuadroProjetos({
  lista,
  selecionado,
  aoSelecionar,
  aoAbrir
}: {
  lista: ProjetoLista[]
  selecionado: string | null
  aoSelecionar: (id: string) => void
  aoAbrir: (id: string) => void
}) {
  const h = useHistorico()
  const { recarregar } = useProjetos()
  const [sobre, setSobre] = useState<StatusProjeto | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  // Arquivado e Cancelado ficam recolhidos numa faixa fina até você abrir.
  const [abertas, setAbertas] = useState<StatusProjeto[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('director:quadro-abertas') ?? '[]')
    } catch {
      return []
    }
  })
  const alternar = (st: StatusProjeto) => {
    const novo = abertas.includes(st) ? abertas.filter((x) => x !== st) : [...abertas, st]
    setAbertas(novo)
    localStorage.setItem('director:quadro-abertas', JSON.stringify(novo))
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      {erro && (
        <div className="px-5 pt-4">
          <Mensagem tipo="erro">{erro}</Mensagem>
        </div>
      )}
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-4">
        {STATUS_PROJETO.map((st) => {
          const daColuna = lista.filter((p) => p.status === st.id)
          const recolhida = RECOLHIVEIS.includes(st.id) && !abertas.includes(st.id)
          const soltar = {
            onDragOver: (e: React.DragEvent) => {
              e.preventDefault()
              setSobre(st.id)
            },
            onDragLeave: () => setSobre(null),
            onDrop: async (e: React.DragEvent) => {
              setSobre(null)
              const id = e.dataTransfer.getData('text/projeto')
              const p = lista.find((x) => x.id === id)
              if (!p || p.status === st.id) return
              setErro(await h.editar('projetos', p.id, { status: st.id }, descrever({ status: st.id }, p.nome)))
              recarregar()
            }
          }
          if (recolhida)
            return (
              <button
                key={st.id}
                {...soltar}
                onClick={() => alternar(st.id)}
                title={`Mostrar ${st.nome.toLowerCase()}`}
                className={`flex w-10 shrink-0 flex-col items-center gap-2 rounded-lg border py-3 transition ${
                  sobre === st.id ? 'border-destaque bg-destaque/5' : 'border-transparent bg-lateral hover:bg-elevado/60'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${BARRA_STATUS[st.id]}`} />
                <span className="text-apagado">{daColuna.length}</span>
                <span className="text-suave [writing-mode:vertical-rl]">{st.nome}</span>
              </button>
            )
          return (
            <div
              key={st.id}
              {...soltar}
              className={`flex max-w-80 min-w-52 flex-1 flex-col rounded-lg border transition ${
                sobre === st.id ? 'border-destaque bg-destaque/5' : 'border-transparent bg-lateral'
              }`}
            >
              <div className="flex items-center gap-2 px-3 py-2.5">
                <span className={`h-2 w-2 rounded-full ${BARRA_STATUS[st.id]}`} />
                <span className="font-medium">{st.nome}</span>
                <span className="flex-1 text-apagado">{daColuna.length}</span>
                {RECOLHIVEIS.includes(st.id) && (
                  <button onClick={() => alternar(st.id)} title="Recolher" className="rounded px-1 text-apagado hover:bg-elevado hover:text-texto">
                    ‹
                  </button>
                )}
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
                {daColuna.map((p) => (
                  <Cartao key={p.id} p={p} sel={p.id === selecionado} aoSelecionar={() => aoSelecionar(p.id)} aoAbrir={() => aoAbrir(p.id)} />
                ))}
                {daColuna.length === 0 && <div className="rounded-lg border border-dashed border-borda px-3 py-4 text-center text-[12px] text-apagado">Arraste um projeto para cá</div>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Botão "Colunas" com a lista para marcar o que aparece. */
export function EscolherColunas({ colunas, aoMudar }: { colunas: ColunaId[]; aoMudar: (c: ColunaId[]) => void }) {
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
      <button
        onClick={() => setAberto(!aberto)}
        title="Escolher colunas"
        className={`flex h-[30px] items-center rounded-md border border-borda px-2 hover:bg-elevado ${aberto ? 'bg-elevado text-texto' : 'text-suave'}`}
      >
        <IconeAjustes />
      </button>
      {aberto && (
        <div className="absolute top-full right-0 z-30 mt-1 w-52 rounded-lg border border-borda bg-elevado p-1.5 shadow-2xl">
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
export function NovoProjeto({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: (id: string) => void }) {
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
