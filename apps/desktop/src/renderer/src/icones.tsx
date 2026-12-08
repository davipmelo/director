// Ícones simples em linha (sem biblioteca extra).
type Props = { className?: string }
const base = {
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
}

export const IconeMeuTrabalho = (p: Props) => (
  <svg {...base} className={p.className}>
    <circle cx="8" cy="8" r="6" />
    <path d="M5.5 8.2l1.8 1.8 3.2-3.6" />
  </svg>
)
export const IconeProjetos = (p: Props) => (
  <svg {...base} className={p.className}>
    <rect x="2" y="3" width="12" height="10" rx="2" />
    <path d="M2 6.5h12" />
  </svg>
)
export const IconeDiscos = (p: Props) => (
  <svg {...base} className={p.className}>
    <rect x="2" y="4" width="12" height="8" rx="2" />
    <circle cx="11" cy="8" r="0.6" fill="currentColor" />
    <path d="M4.5 8h3" />
  </svg>
)
export const IconeAlertas = (p: Props) => (
  <svg {...base} className={p.className}>
    <path d="M8 2.5l6 10.5H2L8 2.5z" />
    <path d="M8 6.5v3M8 11.2v.1" />
  </svg>
)
export const IconeEquipe = (p: Props) => (
  <svg {...base} className={p.className}>
    <circle cx="6" cy="6" r="2.3" />
    <path d="M2.2 13c.5-2.2 2-3.3 3.8-3.3S9.3 10.8 9.8 13" />
    <circle cx="11.3" cy="6.6" r="1.8" />
    <path d="M11 9.8c1.4 0 2.4.9 2.8 2.6" />
  </svg>
)
export const IconeAtualizar = (p: Props) => (
  <svg {...base} className={p.className}>
    <path d="M13 8a5 5 0 1 1-1.5-3.6" />
    <path d="M13 2.8v2.6h-2.6" />
  </svg>
)
export const IconeAjustes = (p: Props) => (
  <svg {...base} className={p.className}>
    <path d="M3 4.5h6M12 4.5h1M3 11.5h1M7 11.5h6" />
    <circle cx="10.5" cy="4.5" r="1.5" />
    <circle cx="5.5" cy="11.5" r="1.5" />
  </svg>
)
