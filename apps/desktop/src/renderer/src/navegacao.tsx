// Estado da janela: qual das três páginas está aberta (Início, Projetos, Discos),
// o que está aberto nela (um projeto ou um disco), os filtros da lista de projetos
// e o caminho de volta ("← Discos") quando se pula de uma página para outra.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { StatusProjeto } from '@director/core'

/** Avisos do app que viram filtro na lista de projetos. */
export type ChaveAtencao = 'atrasados' | 'semArquivo' | 'divergentes' | 'semCopia' | 'copiaUnica'

export const TITULOS_ATENCAO: Record<ChaveAtencao, string> = {
  atrasados: 'Com entrega atrasada',
  semArquivo: 'Falta guardar no HD',
  divergentes: 'Cópias que não batem',
  semCopia: 'Sem pasta vinculada',
  copiaUnica: 'Cópia única'
}

export type Prazo = 'atrasado' | 'semana' | 'sem'
export type Backup = 'sem' | 'falta' | 'unica' | 'ok'

export type Filtros = {
  status: StatusProjeto | null
  cliente: string | null
  tipo: string | null
  pessoa: string | null
  prazo: Prazo | null
  disco: string | null
  backup: Backup | null
  aviso: ChaveAtencao | null
}

export const FILTROS_VAZIOS: Filtros = {
  status: null,
  cliente: null,
  tipo: null,
  pessoa: null,
  prazo: null,
  disco: null,
  backup: null,
  aviso: null
}

/** As três páginas do app. "todos" é a página Projetos. */
export type Fonte = { t: 'todos' } | { t: 'comigo' } | { t: 'discos' }

export const TITULOS_FONTE: Record<Fonte['t'], string> = { comigo: 'Início', todos: 'Projetos', discos: 'Discos' }

/** Fontes que mostram a lista de projetos. */
export const ehFonteDeProjetos = (f: Fonte) => f.t === 'todos'

/** O que está aberto na área de discos: um disco registrado ou um disco novo conectado. */
export type DiscoAberto = { t: 'disco'; id: string } | { t: 'volume'; caminho: string }

/** Uma "foto" de onde a pessoa estava, para o botão voltar. */
type Lugar = { fonte: Fonte; projetoId: string | null; discoAberto: DiscoAberto | null; filtros: Filtros }

type Navegacao = {
  fonte: Fonte
  /** Vai para uma das páginas pela barra da esquerda (ou ⌘1–3): começa um caminho novo, sem "voltar". */
  irPara: (f: Fonte) => void
  /** Vai para outra página a partir de um atalho dentro do app (guarda o "voltar"). */
  navegar: (f: Fonte) => void
  /** Projeto aberto à direita da lista. */
  projetoId: string | null
  abrir: (id: string) => void
  /** Abre um projeto vindo de fora da lista (Início, Discos): vai para "Projetos", sem filtros. */
  abrirProjeto: (id: string) => void
  /** Abre "Projetos" já com um filtro ligado (ex.: o aviso "Cópia única"). */
  abrirComFiltro: (f: Partial<Filtros>) => void
  filtros: Filtros
  setFiltros: (f: Filtros) => void
  /** De onde a pessoa veio (para "← Discos"); null se não há para onde voltar. */
  voltarPara: Fonte | null
  voltar: () => void
  discoAberto: DiscoAberto | null
  abrirDisco: (d: DiscoAberto | null) => void
  /** Vai para Discos já com um disco aberto. */
  irParaDisco: (d: DiscoAberto) => void
  abaDisco: 'projetos' | 'pastas'
  setAbaDisco: (a: 'projetos' | 'pastas') => void
  prefsAbertas: boolean
  setPrefsAbertas: (v: boolean) => void
  criando: boolean
  setCriando: (v: boolean) => void
}

const Contexto = createContext<Navegacao | null>(null)

function lerLocal<T>(chave: string, padrao: T): T {
  try {
    const v = localStorage.getItem(chave)
    return v ? (JSON.parse(v) as T) : padrao
  } catch {
    return padrao
  }
}

export const mesmaFonte = (a: Fonte, b: Fonte) => a.t === b.t

export function ProvedorNavegacao({ children }: { children: ReactNode }) {
  // O app sempre abre na tela Início.
  const [fonte, setFonte] = useState<Fonte>({ t: 'comigo' })
  // Último projeto aberto em cada lista, para voltar a ele ao trocar de lista.
  const ultimos = useRef<Record<string, string>>(lerLocal('director:ultimos', {}))
  const [projetoId, setProjetoId] = useState<string | null>(() => ultimos.current[JSON.stringify(fonte)] ?? null)
  const [discoAberto, setDiscoAberto] = useState<DiscoAberto | null>(() => {
    const id = localStorage.getItem('director:ultimo-disco')
    return id ? { t: 'disco', id } : null
  })
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS)
  const [historico, setHistorico] = useState<Lugar[]>([])
  const [abaDisco, setAbaDisco] = useState<'projetos' | 'pastas'>('projetos')
  const [prefsAbertas, setPrefsAbertas] = useState(false)
  const [criando, setCriando] = useState(false)

  useEffect(() => {
    if (!projetoId || !ehFonteDeProjetos(fonte)) return
    ultimos.current[JSON.stringify(fonte)] = projetoId
    localStorage.setItem('director:ultimos', JSON.stringify(ultimos.current))
  }, [projetoId, fonte])
  useEffect(() => {
    if (discoAberto?.t === 'disco') localStorage.setItem('director:ultimo-disco', discoAberto.id)
  }, [discoAberto])

  /** Guarda onde a pessoa está antes de pular para outra página. */
  const guardar = () => setHistorico((h) => [...h.slice(-19), { fonte, projetoId, discoAberto, filtros }])

  const trocarFonte = (f: Fonte) => {
    setFonte(f)
    setProjetoId(ultimos.current[JSON.stringify(f)] ?? null)
    setAbaDisco('projetos')
  }

  const valor: Navegacao = {
    fonte,
    irPara: (f) => {
      setHistorico([])
      setFiltros(FILTROS_VAZIOS)
      trocarFonte(f)
    },
    navegar: (f) => {
      if (f.t === fonte.t) return
      guardar()
      trocarFonte(f)
    },
    projetoId,
    abrir: setProjetoId,
    abrirProjeto: (id) => {
      if (fonte.t !== 'todos') guardar()
      setFonte({ t: 'todos' })
      setFiltros(FILTROS_VAZIOS)
      setProjetoId(id)
    },
    abrirComFiltro: (f) => {
      guardar()
      setFonte({ t: 'todos' })
      setFiltros({ ...FILTROS_VAZIOS, ...f })
      setProjetoId(null)
    },
    filtros,
    setFiltros,
    voltarPara: historico.at(-1)?.fonte ?? null,
    voltar: () => {
      const l = historico.at(-1)
      if (!l) return
      setHistorico((h) => h.slice(0, -1))
      setFonte(l.fonte)
      setProjetoId(l.projetoId)
      setDiscoAberto(l.discoAberto)
      setFiltros(l.filtros)
    },
    discoAberto,
    abrirDisco: (d) => {
      setDiscoAberto(d)
      setAbaDisco('projetos')
    },
    irParaDisco: (d) => {
      if (fonte.t !== 'discos') guardar()
      setFonte({ t: 'discos' })
      setDiscoAberto(d)
      setAbaDisco('projetos')
    },
    abaDisco,
    setAbaDisco,
    prefsAbertas,
    setPrefsAbertas,
    criando,
    setCriando
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useNavegacao(): Navegacao {
  const n = useContext(Contexto)
  if (!n) throw new Error('useNavegacao fora do provedor')
  return n
}
