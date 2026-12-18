// Peças de interface reutilizadas nas telas.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { FADE, janela, menu, MOLA, secao } from './movimento'
import { dataLocal, diasAte, textoPrazo, type StatusEntrega, type StatusEtapa, type StatusProjeto } from '@director/core'

export function Botao({
  children,
  onClick,
  principal,
  perigo,
  desabilitado,
  tipo = 'button',
  className = ''
}: {
  children: ReactNode
  onClick?: () => void
  principal?: boolean
  perigo?: boolean
  desabilitado?: boolean
  tipo?: 'button' | 'submit'
  className?: string
}) {
  const estilo = principal
    ? 'bg-destaque text-white hover:opacity-90'
    : perigo
      ? 'text-red-300 hover:bg-red-500/10'
      : 'border border-borda text-texto hover:bg-elevado'
  return (
    <button
      type={tipo}
      onClick={onClick}
      disabled={desabilitado}
      className={`shrink-0 rounded-md px-3 py-1.5 font-medium transition disabled:cursor-default disabled:opacity-50 ${estilo} ${className}`}
    >
      {children}
    </button>
  )
}

export function Campo({
  rotulo,
  valor,
  aoMudar,
  tipo = 'text',
  autoFocus,
  autoComplete,
  placeholder
}: {
  rotulo?: string
  valor: string
  aoMudar: (v: string) => void
  tipo?: 'text' | 'email' | 'password'
  autoFocus?: boolean
  autoComplete?: string
  placeholder?: string
}) {
  const [ver, setVer] = useState(false)
  const senha = tipo === 'password'
  return (
    <label className="flex flex-col gap-1.5">
      {rotulo && <span className="text-[12px] text-suave">{rotulo}</span>}
      <div className="relative">
        <input
          type={senha && ver ? 'text' : tipo}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          placeholder={placeholder}
          spellCheck={false}
          className={`w-full rounded-md border border-borda bg-painel py-2 pl-3 text-texto outline-none transition select-text placeholder:text-apagado focus:border-destaque/70 ${senha ? 'pr-16' : 'pr-3'}`}
        />
        {senha && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.preventDefault()
              setVer(!ver)
            }}
            title={ver ? 'Ocultar senha' : 'Mostrar senha'}
            className="absolute inset-y-0 right-1 my-1 rounded px-2 text-[12px] text-apagado hover:bg-elevado hover:text-texto"
          >
            {ver ? 'Ocultar' : 'Mostrar'}
          </button>
        )}
      </div>
    </label>
  )
}

export function Mensagem({ tipo, children }: { tipo: 'erro' | 'aviso' | 'ok'; children: ReactNode }) {
  const cor =
    tipo === 'erro'
      ? 'border-red-500/30 bg-red-500/10 text-red-200'
      : tipo === 'aviso'
        ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
  return <div className={`rounded-md border px-3 py-2 leading-snug ${cor}`}>{children}</div>
}

export function Selo({ children, cor = 'neutro' }: { children: ReactNode; cor?: 'neutro' | 'destaque' | 'apagado' }) {
  const estilo =
    cor === 'destaque'
      ? 'border-destaque/40 text-destaque'
      : cor === 'apagado'
        ? 'border-borda text-apagado'
        : 'border-borda text-suave'
  return <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] ${estilo}`}>{children}</span>
}

const CORES_AVATAR = [
  'bg-sky-500/25 text-sky-200',
  'bg-violet-500/25 text-violet-200',
  'bg-emerald-500/25 text-emerald-200',
  'bg-amber-500/25 text-amber-200',
  'bg-rose-500/25 text-rose-200',
  'bg-teal-500/25 text-teal-200',
  'bg-fuchsia-500/25 text-fuchsia-200',
  'bg-orange-500/25 text-orange-200'
]

/** Iniciais para o avatar, com uma cor fixa por pessoa. */
export function Avatar({ nome, foto, tamanho = 24 }: { nome: string; foto?: string | null; tamanho?: number }) {
  if (foto)
    return (
      <img
        src={foto}
        alt=""
        draggable={false}
        className="shrink-0 rounded-full object-cover"
        style={{ width: tamanho, height: tamanho }}
      />
    )
  const iniciais = nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
  let h = 0
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${CORES_AVATAR[h % CORES_AVATAR.length]}`}
      style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.42 }}
    >
      {iniciais || '?'}
    </span>
  )
}

/** Bloco com cabeçalho colorido: título, detalhe, ações à direita e o conteúdo em lista. */
export function Secao({
  titulo,
  detalhe,
  dica,
  acoes,
  children,
  className = 'mb-6',
  retratil
}: {
  titulo: ReactNode
  detalhe?: ReactNode
  dica?: ReactNode
  acoes?: ReactNode
  children: ReactNode
  className?: string
  /** Seção que abre e fecha clicando no título. A escolha fica guardada neste computador (pela chave). */
  retratil?: { chave: string; aberta: boolean }
}) {
  const [aberta, setAberta] = useState(() => {
    if (!retratil) return true
    try {
      const v = localStorage.getItem(`director:secao:${retratil.chave}`)
      return v === null ? retratil.aberta : v === '1'
    } catch {
      return retratil.aberta
    }
  })
  const alternar = () => {
    const nova = !aberta
    setAberta(nova)
    try {
      localStorage.setItem(`director:secao:${retratil!.chave}`, nova ? '1' : '0')
    } catch {
      /* sem problema: só não lembra */
    }
  }
  return (
    <section className={`overflow-hidden rounded-lg border border-borda bg-painel ${className}`}>
      <div className={`flex min-h-11 items-center gap-2 bg-elevado/40 px-4 py-2 ${aberta ? 'border-b border-borda' : ''}`}>
        {retratil ? (
          <button onClick={alternar} aria-expanded={aberta} className="-my-1 -ml-1.5 flex min-w-0 items-center gap-2 rounded-md py-1 pr-2 pl-1.5 hover:bg-elevado">
            <motion.svg
              animate={{ rotate: aberta ? 90 : 0 }}
              transition={MOLA.rapida}
              width="10"
              height="10"
              viewBox="0 0 10 10"
              className="shrink-0 text-apagado"
            >
              <path d="M3.5 1.5 7 5l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </motion.svg>
            <h2 className="shrink-0 font-semibold">{titulo}</h2>
            {detalhe !== undefined && <span className="text-apagado tabular-nums">{detalhe}</span>}
          </button>
        ) : (
          <>
            <h2 className="shrink-0 font-semibold">{titulo}</h2>
            {detalhe !== undefined && <span className="text-apagado">{detalhe}</span>}
          </>
        )}
        {dica && <span className="ml-1 truncate text-[12px] text-apagado">{dica}</span>}
        <div className="flex-1" />
        {acoes}
      </div>
      {!retratil ? (
        <div className="divide-y divide-borda/70">{children}</div>
      ) : (
      <AnimatePresence initial={false}>
        {aberta && (
          <motion.div
            key="conteudo"
            {...secao}
            className="overflow-hidden"
          >
            <div className="divide-y divide-borda/70">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------
// Fase 2
// ---------------------------------------------------------------------

export function Modal({
  titulo,
  aoFechar,
  children,
  largura = 'max-w-lg'
}: {
  titulo: string
  aoFechar: () => void
  children: ReactNode
  largura?: string
}) {
  return (
    <Camada aoFechar={aoFechar} className="items-start pt-[12vh]" painel={`w-full ${largura} rounded-xl border border-borda bg-painel shadow-2xl`}>
      <div className="border-b border-borda px-5 py-3.5 font-medium">{titulo}</div>
      <div className="p-5">{children}</div>
    </Camada>
  )
}

/**
 * Fundo escuro + janela por cima, com animação de entrada e de saída (fade no fundo,
 * mola na janela). Esc e clique fora fecham com animação.
 */
export function Camada({
  aoFechar,
  children,
  className = 'items-center',
  painel,
  z = 'z-50',
  escFechaDigitando = true
}: {
  aoFechar: () => void
  children: ReactNode
  className?: string
  painel: string
  z?: string
  escFechaDigitando?: boolean
}) {
  const [aberta, setAberta] = useState(true)
  const fechar = () => setAberta(false)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (!escFechaDigitando && (e.target as HTMLElement).closest('input,textarea')) return
      setAberta(false)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [escFechaDigitando])
  return (
    <AnimatePresence onExitComplete={aoFechar}>
      {aberta && (
        <motion.div
          key="camada"
          data-camada
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: FADE }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          className={`fixed inset-0 ${z} flex justify-center bg-black/55 p-8 ${className}`}
          onMouseDown={fechar}
        >
          <motion.div
            {...janela}
            className={painel}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export type OpcaoMenu<T extends string> = { id: T; nome: string; antes?: ReactNode }

/**
 * Menu suspenso no tema do app (substitui o <select> do sistema).
 * Teclado: ↑ ↓ andam, Enter escolhe, Esc fecha, digitar uma letra pula para a opção.
 */
export function Seletor<T extends string>({
  valor,
  opcoes,
  aoMudar,
  vazio,
  className = '',
  icone,
  gatilho,
  titulo,
  alinhar = 'esquerda',
  discreto = false,
  rodape
}: {
  valor: T | null
  opcoes: OpcaoMenu<T>[]
  aoMudar: (v: T | null) => void
  vazio?: string
  className?: string
  /** Ícone fixo antes do texto do botão. */
  icone?: ReactNode
  /** Conteúdo próprio do botão (no lugar do texto + seta). */
  gatilho?: ReactNode
  titulo?: string
  alinhar?: 'esquerda' | 'direita'
  /** Sem borda nem seta; elas aparecem só ao passar o mouse (como um campo de texto editável). */
  discreto?: boolean
  /** Itens extras no fim do menu, depois de uma divisória (ex.: sentido da ordenação). */
  rodape?: (fechar: () => void) => ReactNode
}) {
  const [aberto, setAberto] = useState(false)
  const botao = useRef<HTMLButtonElement>(null)
  const atual = opcoes.find((o) => o.id === valor)
  const todas: { id: T | null; nome: string; antes?: ReactNode }[] = [...(vazio !== undefined ? [{ id: null, nome: vazio }] : []), ...opcoes]
  const comFundo = className.includes('bg-')
  return (
    <>
      <button
        type="button"
        ref={botao}
        title={titulo}
        onClick={() => setAberto(!aberto)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            e.stopPropagation()
            setAberto(true)
          }
        }}
        className={
          gatilho
            ? `outline-none ${className}`
            : `flex min-w-0 items-center gap-1.5 rounded-md border px-2 py-1 text-left outline-none transition-colors focus-visible:border-destaque/70 ${
                discreto
                  ? `group/sel border-transparent hover:border-borda ${aberto ? 'border-borda' : ''}`
                  : comFundo
                    ? 'border-transparent hover:brightness-110'
                    : `border-borda bg-painel hover:border-apagado ${aberto ? 'border-apagado' : ''}`
              } ${className}`
        }
      >
        {gatilho ?? (
          <>
            {icone && <span className="shrink-0 opacity-70">{icone}</span>}
            {atual?.antes}
            <span className="min-w-0 flex-1 truncate">{atual?.nome ?? vazio ?? ''}</span>
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              className={`shrink-0 transition-[transform,opacity] duration-200 ${aberto ? 'rotate-180' : ''} ${
                discreto ? (aberto ? 'opacity-50' : 'opacity-0 group-hover/sel:opacity-50') : 'opacity-50'
              }`}
            >
              <path d="M2.5 3.75 5 6.25l2.5-2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </>
        )}
      </button>
      <MenuFlutuante ancora={botao} aberto={aberto} aoFechar={() => setAberto(false)} alinhar={alinhar}>
        {(fechar) => (
          <>
            <ListaOpcoes
              opcoes={todas}
              valor={valor}
              aoEscolher={(v) => {
                fechar()
                if (v !== valor) aoMudar(v as T | null)
                botao.current?.focus()
              }}
            />
            {rodape && <div className="border-t border-borda p-1">{rodape(fechar)}</div>}
          </>
        )}
      </MenuFlutuante>
    </>
  )
}

/** Item do rodapé de um menu (Seletor), com ✓ quando escolhido. */
export function OpcaoRodape({ marcada, aoClicar, children }: { marcada: boolean; aoClicar: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-destaque/20 hover:text-texto ${marcada ? 'text-texto' : 'text-suave'}`}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <span className={`w-3 shrink-0 text-[11px] text-destaque ${marcada ? '' : 'invisible'}`}>✓</span>
    </button>
  )
}

function ListaOpcoes<T extends string>({
  opcoes,
  valor,
  aoEscolher
}: {
  opcoes: { id: T | null; nome: string; antes?: ReactNode }[]
  valor: T | null
  aoEscolher: (v: T | null) => void
}) {
  const [ativo, setAtivo] = useState(() => Math.max(0, opcoes.findIndex((o) => o.id === valor)))
  const lista = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        e.stopPropagation()
        setAtivo((i) => (e.key === 'ArrowDown' ? Math.min(opcoes.length - 1, i + 1) : Math.max(0, i - 1)))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        aoEscolher(opcoes[ativo]?.id ?? null)
      } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
        const letra = e.key.toLowerCase()
        const i = opcoes.findIndex((o, j) => j > ativo && o.nome.toLowerCase().startsWith(letra))
        const j = i >= 0 ? i : opcoes.findIndex((o) => o.nome.toLowerCase().startsWith(letra))
        if (j >= 0) setAtivo(j)
      }
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [opcoes, ativo, aoEscolher])
  useEffect(() => {
    lista.current?.querySelector(`[data-i="${ativo}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [ativo])
  return (
    <div ref={lista} className="max-h-72 overflow-y-auto p-1">
      {opcoes.map((o, i) => {
        const escolhida = o.id === valor
        return (
          <button
            type="button"
            key={o.id ?? '__vazio'}
            data-i={i}
            onMouseEnter={() => setAtivo(i)}
            onClick={() => aoEscolher(o.id)}
            className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] ${i === ativo ? 'bg-destaque/20 text-texto' : 'text-suave'} ${
              o.id === null ? 'text-apagado' : ''
            }`}
          >
            {o.antes}
            <span className="min-w-0 flex-1 truncate" title={o.nome}>{o.nome}</span>
            <span className={`w-3 shrink-0 text-[11px] text-destaque ${escolhida ? '' : 'invisible'}`}>✓</span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * Caixinha flutuante presa a um botão (menus, sugestões). Fica por cima de tudo, no tema do app,
 * abre com animação e fecha ao clicar fora, apertar Esc, rolar a página ou mudar o tamanho da janela.
 */
export function MenuFlutuante({
  ancora,
  aberto,
  aoFechar,
  alinhar = 'esquerda',
  largura,
  children
}: {
  ancora: React.RefObject<HTMLElement | null>
  aberto: boolean
  aoFechar: () => void
  alinhar?: 'esquerda' | 'direita'
  largura?: number
  children: (fechar: () => void) => ReactNode
}) {
  const caixa = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number; w: number; cima: boolean } | null>(null)
  useLayoutEffect(() => {
    if (!aberto || !ancora.current) return setPos(null)
    const r = ancora.current.getBoundingClientRect()
    const w = Math.max(largura ?? 0, r.width, 160)
    const cima = window.innerHeight - r.bottom < 300 && r.top > window.innerHeight - r.bottom
    const x = alinhar === 'direita' ? r.right - w : r.left
    setPos({ x: Math.max(8, Math.min(x, window.innerWidth - w - 8)), y: cima ? window.innerHeight - r.top + 4 : r.bottom + 4, w, cima })
  }, [aberto, ancora, alinhar, largura])
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      if (caixa.current?.contains(e.target as Node) || ancora.current?.contains(e.target as Node)) return
      aoFechar()
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      aoFechar()
    }
    const rolar = (e: Event) => !caixa.current?.contains(e.target as Node) && aoFechar()
    window.addEventListener('mousedown', fora, true)
    window.addEventListener('keydown', esc, true)
    window.addEventListener('scroll', rolar, true)
    window.addEventListener('resize', aoFechar)
    return () => {
      window.removeEventListener('mousedown', fora, true)
      window.removeEventListener('keydown', esc, true)
      window.removeEventListener('scroll', rolar, true)
      window.removeEventListener('resize', aoFechar)
    }
  }, [aberto, aoFechar, ancora])
  return createPortal(
    <AnimatePresence>
      {aberto && pos && (
        <motion.div
          ref={caixa}
          data-menu
          {...menu}
          style={{
            position: 'fixed',
            left: pos.x,
            width: pos.w,
            ...(pos.cima ? { bottom: pos.y } : { top: pos.y }),
            transformOrigin: pos.cima ? 'bottom' : 'top'
          }}
          className="z-[70] overflow-hidden rounded-lg border border-borda bg-elevado shadow-2xl ring-1 ring-black/20"
        >
          {children(aoFechar)}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

/** Dica no tema do app: aparece ao parar o mouse em cima (no lugar do aviso cinza do sistema). */
export function Dica({ texto, children, className = '' }: { texto: ReactNode; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  return (
    <span
      ref={ref}
      className={`inline-flex ${className}`}
      onMouseEnter={() => {
        timer.current = window.setTimeout(() => {
          const r = ref.current?.getBoundingClientRect()
          if (r) setPos({ x: r.left + r.width / 2, y: r.top })
        }, 250)
      }}
      onMouseLeave={() => {
        window.clearTimeout(timer.current)
        setPos(null)
      }}
    >
      {children}
      {createPortal(
        <AnimatePresence>
          {pos && (
            <motion.div
              initial={false}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              style={{ position: 'fixed', left: Math.max(130, Math.min(pos.x, window.innerWidth - 130)), bottom: window.innerHeight - pos.y + 6, translateX: '-50%' }}
              className="pointer-events-none z-[80] max-w-64 rounded-md border border-borda bg-elevado px-2.5 py-1.5 text-[12px] leading-snug text-texto shadow-xl"
            >
              {texto}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </span>
  )
}

/** Ícone de alerta pequeno com a explicação ao passar o mouse (no lugar de faixas grandes). */
export function Alerta({ texto, cor = 'amber' }: { texto: ReactNode; cor?: 'amber' | 'red' }) {
  return (
    <Dica texto={texto}>
      <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-full text-[11px] font-bold ${cor === 'red' ? 'bg-red-500/15 text-red-300' : 'bg-amber-500/15 text-amber-300'}`}>
        !
      </span>
    </Dica>
  )
}

/**
 * "!" amarelo com uma lista numerada de avisos. Passar o mouse mostra a lista;
 * clicar deixa ela aberta (para clicar em algo dentro dela). Fecha clicando fora ou com Esc.
 */
export function AlertaLista({ itens }: { itens: ReactNode[] }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [aberto, setAberto] = useState(false)
  const [fixo, setFixo] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  if (!itens.length) return null
  const abrir = () => {
    window.clearTimeout(timer.current)
    setAberto(true)
  }
  const fecharLogo = () => {
    if (fixo) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAberto(false), 200)
  }
  return (
    <>
      {/* span (e não button) para poder ficar dentro de itens clicáveis, como a lista de discos */}
      <span
        ref={ref}
        role="button"
        tabIndex={0}
        onMouseEnter={abrir}
        onMouseLeave={fecharLogo}
        onClick={(e) => {
          e.stopPropagation()
          setFixo(true)
          abrir()
        }}
        className="flex h-[18px] w-[18px] shrink-0 cursor-default items-center justify-center rounded-full bg-amber-500/15 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
      >
        !
      </span>
      <MenuFlutuante
        ancora={ref}
        aberto={aberto}
        aoFechar={() => {
          setAberto(false)
          setFixo(false)
        }}
        largura={300}
      >
        {() => (
          <div onMouseEnter={abrir} onMouseLeave={fecharLogo} className="px-3 py-2.5 text-[12px] leading-snug">
            <ol className="flex flex-col gap-1.5">
              {itens.map((t, i) => (
                <li key={i} className="flex gap-1.5">
                  <span className="shrink-0 text-apagado tabular-nums">{i + 1}.</span>
                  <div className="min-w-0">{t}</div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </MenuFlutuante>
    </>
  )
}

export const COR_STATUS: Record<StatusProjeto | StatusEtapa | StatusEntrega, string> = {
  planejamento: 'bg-sky-500/15 text-sky-300',
  producao: 'bg-amber-500/15 text-amber-300',
  pos: 'bg-orange-500/15 text-orange-300',
  entregue: 'bg-emerald-500/15 text-emerald-300',
  arquivado: 'bg-zinc-500/15 text-zinc-400',
  cancelado: 'bg-zinc-500/10 text-zinc-500 line-through',
  a_fazer: 'bg-zinc-500/15 text-zinc-400',
  fazendo: 'bg-amber-500/15 text-amber-300',
  feito: 'bg-emerald-500/15 text-emerald-300',
  em_edicao: 'bg-amber-500/15 text-amber-300',
  revisao_interna: 'bg-violet-500/15 text-violet-300',
  com_cliente: 'bg-rose-500/15 text-rose-300',
  alteracao: 'bg-orange-500/15 text-orange-300',
  aprovada: 'bg-emerald-500/15 text-emerald-300'
}

/** Classes para um seletor de status pintado com a cor do status. */
export function classeStatus(status: keyof typeof COR_STATUS): string {
  return COR_STATUS[status]
}

/** Cor da faixinha de status do projeto (listas de projetos e discos). */
export const BARRA_STATUS: Record<string, string> = {
  planejamento: 'bg-sky-400',
  producao: 'bg-amber-400',
  pos: 'bg-orange-400',
  entregue: 'bg-emerald-400',
  arquivado: 'bg-zinc-500',
  cancelado: 'bg-zinc-700'
}

export function Pilula({ status, children }: { status: keyof typeof COR_STATUS; children: ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${COR_STATUS[status]}`}>
      {children}
    </span>
  )
}

/** Cor do texto de prazo: vermelho atrasado, amarelo nos próximos 7 dias. */
export function corPrazo(dias: number | null): string {
  if (dias === null) return 'text-apagado'
  if (dias < 0) return 'text-red-300'
  if (dias <= 7) return 'text-amber-300'
  return 'text-suave'
}

/** Situação de um prazo: atrasado, vence nos próximos 7 dias ou tranquilo. */
export function situacaoPrazo(iso: string | null): 'atrasado' | 'semana' | 'ok' | null {
  if (!iso) return null
  const dias = diasAte(iso)
  return dias < 0 ? 'atrasado' : dias <= 7 ? 'semana' : 'ok'
}

/** Prazo como selo: vermelho se atrasado, amarelo se vence em até 7 dias, texto simples se não. */
export function SeloPrazo({ iso, vazio = '—' }: { iso: string | null; vazio?: string }) {
  const sit = situacaoPrazo(iso)
  if (!iso || !sit) return <span className="text-[12px] text-apagado">{vazio}</span>
  const titulo = dataLocal(iso).toLocaleDateString('pt-BR')
  if (sit === 'ok') return <span title={titulo} className="text-[12px] whitespace-nowrap text-suave">{textoPrazo(iso)}</span>
  return (
    <span
      title={titulo}
      className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${
        sit === 'atrasado' ? 'bg-red-500/15 text-red-300' : 'bg-amber-500/15 text-amber-300'
      }`}
    >
      {textoPrazo(iso)}
    </span>
  )
}

// ---------------------------------------------------------------------
// Fase 3
// ---------------------------------------------------------------------
export function PilulaTipo({ tipo, mini }: { tipo: 'HD' | 'SSD'; mini?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 rounded font-semibold tracking-wide ${mini ? 'px-1 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'} ${
        tipo === 'SSD' ? 'bg-teal-500/15 text-teal-300' : 'bg-amber-500/15 text-amber-300'
      }`}
    >
      {tipo}
    </span>
  )
}

/** Barra de uso do disco: verde com folga, laranja apertado, vermelho lotando. */
export function BarraEspaco({
  capacidade,
  livre,
  className = ''
}: {
  capacidade: number | null
  livre: number | null
  className?: string
}) {
  if (!capacidade || livre === null) return <div className={`h-1.5 rounded-full bg-elevado ${className}`} />
  const usado = Math.min(1, Math.max(0, 1 - livre / capacidade))
  const cor = livre / capacidade < 0.15 ? 'bg-red-400' : livre / capacidade < 0.3 ? 'bg-amber-400' : 'bg-emerald-400'
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-elevado ${className}`}>
      <motion.div className={`h-full rounded-full ${cor}`} initial={{ width: 0 }} animate={{ width: `${usado * 100}%` }} transition={MOLA.macia} />
    </div>
  )
}

/** "agora", "há 5 min", "há 3 h", "ontem", "8 dez". */
export function quando(iso: string | null): string {
  if (!iso) return 'nunca'
  const d = new Date(iso)
  const seg = (Date.now() - d.getTime()) / 1000
  if (seg < 60) return 'agora'
  if (seg < 3600) return `há ${Math.floor(seg / 60)} min`
  if (seg < 86400) return `há ${Math.floor(seg / 3600)} h`
  if (seg < 172800) return 'ontem'
  const outroAno = d.getFullYear() !== new Date().getFullYear()
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(outroAno ? { year: 'numeric' } : {}) })
}

/**
 * Campo de texto com sugestões no tema do app (no lugar da lista do sistema).
 * Dá para escolher uma sugestão ou digitar algo novo.
 */
export function CampoSugestoes({
  valor,
  aoMudar,
  sugestoes,
  className = '',
  placeholder,
  autoFocus
}: {
  valor: string
  aoMudar: (v: string) => void
  sugestoes: string[]
  className?: string
  placeholder?: string
  autoFocus?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [aberto, setAberto] = useState(false)
  const [ativo, setAtivo] = useState(0)
  const simples = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const termo = simples(valor.trim())
  const lista = sugestoes.filter((x) => !termo || simples(x).includes(termo)).filter((x) => simples(x) !== termo).slice(0, 8)
  const mostrar = aberto && lista.length > 0
  const escolher = (v: string) => {
    aoMudar(v)
    setAberto(false)
  }
  return (
    <>
      <input
        ref={ref}
        value={valor}
        autoFocus={autoFocus}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => {
          aoMudar(e.target.value)
          setAberto(true)
          setAtivo(0)
        }}
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 120)}
        onKeyDown={(e) => {
          if (!mostrar) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setAtivo((i) => (e.key === 'ArrowDown' ? Math.min(lista.length - 1, i + 1) : Math.max(0, i - 1)))
          } else if (e.key === 'Enter' || e.key === 'Tab') {
            if (lista[ativo]) {
              e.preventDefault()
              escolher(lista[ativo])
            }
          }
        }}
        className={className}
      />
      <MenuFlutuante ancora={ref} aberto={mostrar} aoFechar={() => setAberto(false)}>
        {() => (
          <div className="max-h-64 overflow-y-auto p-1">
            {lista.map((x, i) => (
              <button
                type="button"
                key={x}
                onMouseDown={(e) => {
                  e.preventDefault()
                  escolher(x)
                }}
                onMouseEnter={() => setAtivo(i)}
                className={`block w-full truncate rounded-md px-2 py-1.5 text-left text-[13px] ${i === ativo ? 'bg-destaque/20 text-texto' : 'text-suave'}`}
              >
                {x}
              </button>
            ))}
          </div>
        )}
      </MenuFlutuante>
    </>
  )
}
