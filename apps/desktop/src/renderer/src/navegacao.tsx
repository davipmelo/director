// Estado da janela: o que está escolhido na barra da esquerda (a "fonte")
// e o que está aberto à direita da lista (um projeto ou um disco).
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

export type ChaveAtencao = 'atrasados' | 'semArquivo' | 'divergentes' | 'semCopia' | 'copiaUnica'

export type Fonte =
  | { t: 'todos' }
  | { t: 'comigo' } // tela Início (Home)
  | { t: 'atencao'; chave: ChaveAtencao }
  | { t: 'cliente'; id: string }
  | { t: 'tipo'; id: string }
  | { t: 'discos' } // lista de discos (o disco aberto fica em discoAberto)

/** Fontes que mostram a lista de projetos. */
export const ehFonteDeProjetos = (f: Fonte) => f.t !== 'comigo' && f.t !== 'discos'

/** O que está aberto na área de discos: um disco registrado ou um disco novo conectado. */
export type DiscoAberto = { t: 'disco'; id: string } | { t: 'volume'; caminho: string }

type Navegacao = {
  fonte: Fonte
  irPara: (f: Fonte) => void
  /** Projeto aberto à direita da lista. */
  projetoId: string | null
  abrir: (id: string) => void
  /** Abre um projeto vindo de fora da lista (Início, Discos): vai para "Todos". */
  abrirProjeto: (id: string) => void
  discoAberto: DiscoAberto | null
  abrirDisco: (d: DiscoAberto | null) => void
  /** Vai para Discos já com um disco aberto. */
  irParaDisco: (d: DiscoAberto) => void
  abaDisco: 'projetos' | 'pastas'
  setAbaDisco: (a: 'projetos' | 'pastas') => void
  /** Tela Discos: tudo numa lista só (com o disco aberto ao lado) ou cada disco com a sua lista de projetos. */
  modoDiscos: ModoDiscos
  setModoDiscos: (m: ModoDiscos) => void
  prefsAbertas: boolean
  setPrefsAbertas: (v: boolean) => void
  criando: boolean
  setCriando: (v: boolean) => void
}

export type ModoDiscos = 'unificado' | 'porDisco'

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
  // O app sempre abre na tela Início.
  const [fonte, setFonte] = useState<Fonte>({ t: 'comigo' })
  // Último projeto aberto em cada lista, para voltar a ele ao trocar de lista.
  const ultimos = useRef<Record<string, string>>(lerLocal('director:ultimos', {}))
  const [projetoId, setProjetoId] = useState<string | null>(() => ultimos.current[JSON.stringify(fonte)] ?? null)
  const [discoAberto, setDiscoAberto] = useState<DiscoAberto | null>(() => {
    const id = localStorage.getItem('director:ultimo-disco')
    return id ? { t: 'disco', id } : null
  })
  const [abaDisco, setAbaDisco] = useState<'projetos' | 'pastas'>('projetos')
  const [modoDiscos, setModoDiscos] = useState<ModoDiscos>(() => lerLocal('director:modo-discos', 'unificado'))
  const [prefsAbertas, setPrefsAbertas] = useState(false)
  const [criando, setCriando] = useState(false)

  useEffect(() => {
    if (!projetoId || !ehFonteDeProjetos(fonte)) return
    ultimos.current[JSON.stringify(fonte)] = projetoId
    localStorage.setItem('director:ultimos', JSON.stringify(ultimos.current))
  }, [projetoId, fonte])
  useEffect(() => {
    localStorage.setItem('director:modo-discos', JSON.stringify(modoDiscos))
  }, [modoDiscos])
  useEffect(() => {
    if (discoAberto?.t === 'disco') localStorage.setItem('director:ultimo-disco', discoAberto.id)
  }, [discoAberto])

  const irPara = (f: Fonte) => {
    setFonte(f)
    setProjetoId(ultimos.current[JSON.stringify(f)] ?? null)
    setAbaDisco('projetos')
  }

  const valor: Navegacao = {
    fonte,
    irPara,
    projetoId,
    abrir: setProjetoId,
    abrirProjeto: (id) => {
      setFonte({ t: 'todos' })
      setProjetoId(id)
    },
    discoAberto,
    abrirDisco: (d) => {
      setDiscoAberto(d)
      setAbaDisco('projetos')
    },
    irParaDisco: (d) => {
      setFonte({ t: 'discos' })
      setModoDiscos('unificado')
      setDiscoAberto(d)
      setAbaDisco('projetos')
    },
    abaDisco,
    setAbaDisco,
    modoDiscos,
    setModoDiscos,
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
