// Estado da janela: o que está escolhido na barra da esquerda (a "fonte"),
// o projeto selecionado (painel da direita) e como o meio mostra os projetos.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type ChaveAtencao = 'atrasados' | 'semArquivo' | 'divergentes' | 'semCopia' | 'copiaUnica'

export type Fonte =
  | { t: 'todos' }
  | { t: 'andamento' }
  | { t: 'entregues' }
  | { t: 'comigo' }
  | { t: 'atencao'; chave: ChaveAtencao }
  | { t: 'cliente'; id: string }
  | { t: 'tipo'; id: string }
  | { t: 'disco'; id: string }
  | { t: 'volume'; caminho: string } // disco conectado que ainda não foi registrado

export type Visao = 'lista' | 'quadro'

type Navegacao = {
  fonte: Fonte
  irPara: (f: Fonte) => void
  projetoId: string | null
  selecionar: (id: string | null) => void
  /** Modo foco: o projeto selecionado ocupa o meio da janela. */
  foco: boolean
  abrir: (id: string) => void
  sairDoFoco: () => void
  visao: Visao
  setVisao: (v: Visao) => void
  abaDisco: 'projetos' | 'pastas'
  setAbaDisco: (a: 'projetos' | 'pastas') => void
  painelAberto: boolean
  setPainelAberto: (v: boolean) => void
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

export const mesmaFonte = (a: Fonte, b: Fonte) => JSON.stringify(a) === JSON.stringify(b)

export function ProvedorNavegacao({ children }: { children: ReactNode }) {
  const [fonte, setFonte] = useState<Fonte>(() => {
    const f = lerLocal<Fonte>('director:fonte', { t: 'todos' })
    return ['volume', 'cliente', 'tipo'].includes(f.t) ? { t: 'todos' } : f
  })
  const [projetoId, setProjetoId] = useState<string | null>(null)
  const [foco, setFoco] = useState(false)
  const [visao, setVisao] = useState<Visao>(() => (lerLocal<string>('director:visao', 'quadro') === 'lista' ? 'lista' : 'quadro'))
  const [abaDisco, setAbaDisco] = useState<'projetos' | 'pastas'>('projetos')
  // O painel da direita lembra se fica aberto separado para a lista e para o quadro
  // (no quadro ele começa fechado, para sobrar espaço para as colunas).
  const [paineis, setPaineis] = useState<Record<Visao, boolean>>(() => lerLocal('director:paineis', { lista: true, quadro: false }))
  const painelAberto = paineis[visao]
  const setPainelAberto = (v: boolean) => setPaineis((x) => ({ ...x, [visao]: v }))
  const [prefsAbertas, setPrefsAbertas] = useState(false)
  const [criando, setCriando] = useState(false)

  useEffect(() => localStorage.setItem('director:fonte', JSON.stringify(fonte)), [fonte])
  useEffect(() => localStorage.setItem('director:visao', JSON.stringify(visao)), [visao])
  useEffect(() => localStorage.setItem('director:paineis', JSON.stringify(paineis)), [paineis])

  const valor: Navegacao = {
    fonte,
    irPara: (f) => {
      setFonte(f)
      setProjetoId(null)
      setFoco(false)
      setAbaDisco('projetos')
    },
    projetoId,
    selecionar: (id) => {
      setProjetoId(id)
      if (!id) setFoco(false)
      else if (!foco) setPainelAberto(true)
    },
    foco: foco && !!projetoId,
    abrir: (id) => {
      setProjetoId(id)
      setFoco(true)
    },
    sairDoFoco: () => setFoco(false),
    visao,
    setVisao,
    abaDisco,
    setAbaDisco,
    painelAberto,
    setPainelAberto,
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
