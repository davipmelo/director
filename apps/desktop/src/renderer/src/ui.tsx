// Peças de interface reutilizadas nas telas.
import { useEffect, useState, type ReactNode } from 'react'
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
  className = 'mb-6'
}: {
  titulo: ReactNode
  detalhe?: ReactNode
  dica?: ReactNode
  acoes?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`overflow-hidden rounded-lg border border-borda bg-painel ${className}`}>
      <div className="flex min-h-11 items-center gap-2 border-b border-borda bg-elevado/40 px-4 py-2">
        <h2 className="shrink-0 font-semibold">{titulo}</h2>
        {detalhe !== undefined && <span className="text-apagado">{detalhe}</span>}
        {dica && <span className="ml-1 truncate text-[12px] text-apagado">{dica}</span>}
        <div className="flex-1" />
        {acoes}
      </div>
      <div className="divide-y divide-borda/70">{children}</div>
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
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [aoFechar])
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-8 pt-[12vh]" onMouseDown={aoFechar}>
      <div
        className={`w-full ${largura} rounded-xl border border-borda bg-painel shadow-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="border-b border-borda px-5 py-3.5 font-medium">{titulo}</div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

export function Seletor<T extends string>({
  valor,
  opcoes,
  aoMudar,
  vazio,
  className = ''
}: {
  valor: T | null
  opcoes: { id: T; nome: string }[]
  aoMudar: (v: T | null) => void
  vazio?: string
  className?: string
}) {
  return (
    <select
      value={valor ?? ''}
      onChange={(e) => aoMudar((e.target.value || null) as T | null)}
      className={`rounded-md border px-2 py-1 outline-none hover:border-apagado focus:border-destaque/70 ${
        className.includes('bg-') ? 'border-transparent' : 'border-borda bg-painel'
      } ${className}`}
    >
      {vazio !== undefined && <option value="">{vazio}</option>}
      {opcoes.map((o) => (
        <option key={o.id} value={o.id}>
          {o.nome}
        </option>
      ))}
    </select>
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
      <div className={`h-full rounded-full ${cor}`} style={{ width: `${usado * 100}%` }} />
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
