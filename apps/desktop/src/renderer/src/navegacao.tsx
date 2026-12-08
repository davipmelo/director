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

export type Visao = 'lista' | 'cartoes' | 'quadro'

type Navegacao = {
  fonte: Fonte
  irPara: (f: Fonte) => void
  projetoId: string | null
  selecionar: (id: string | null) => void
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
    return f.t === 'volume' ? { t: 'andamento' } : f
  })
  const [projetoId, setProjetoId] = useState<string | null>(null)
  const [visao, setVisao] = useState<Visao>(() => lerLocal('director:visao', 'lista' as Visao))
  const [abaDisco, setAbaDisco] = useState<'projetos' | 'pastas'>('projetos')
  const [painelAberto, setPainelAberto] = useState(() => lerLocal('director:painel', true))
  const [prefsAbertas, setPrefsAbertas] = useState(false)
  const [criando, setCriando] = useState(false)

  useEffect(() => localStorage.setItem('director:fonte', JSON.stringify(fonte)), [fonte])
  useEffect(() => localStorage.setItem('director:visao', JSON.stringify(visao)), [visao])
  useEffect(() => localStorage.setItem('director:painel', JSON.stringify(painelAberto)), [painelAberto])

  const valor: Navegacao = {
    fonte,
    irPara: (f) => {
      setFonte(f)
      setProjetoId(null)
      setAbaDisco('projetos')
    },
    projetoId,
    selecionar: (id) => {
      setProjetoId(id)
      if (id) setPainelAberto(true)
    },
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
