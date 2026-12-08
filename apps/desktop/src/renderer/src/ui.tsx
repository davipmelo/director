// Peças de interface reutilizadas nas telas.
import type { ReactNode } from 'react'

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
  return (
    <label className="flex flex-col gap-1.5">
      {rotulo && <span className="text-[12px] text-suave">{rotulo}</span>}
      <input
        type={tipo}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        placeholder={placeholder}
        spellCheck={false}
        className="rounded-md border border-borda bg-painel px-3 py-2 text-texto outline-none transition select-text placeholder:text-apagado focus:border-destaque/70"
      />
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

/** Iniciais para o avatar. */
export function Avatar({ nome, tamanho = 24 }: { nome: string; tamanho?: number }) {
  const iniciais = nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-elevado font-medium text-suave"
      style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.42 }}
    >
      {iniciais || '?'}
    </span>
  )
}
