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
export const IconeLista = (p: Props) => (
  <svg {...base} className={p.className}>
    <path d="M5.5 4h8M5.5 8h8M5.5 12h8" />
    <path d="M2.5 4h.1M2.5 8h.1M2.5 12h.1" />
  </svg>
)
export const IconeCartoes = (p: Props) => (
  <svg {...base} className={p.className}>
    <rect x="2" y="2.5" width="5" height="5" rx="1.2" />
    <rect x="9" y="2.5" width="5" height="5" rx="1.2" />
    <rect x="2" y="9" width="5" height="5" rx="1.2" />
    <rect x="9" y="9" width="5" height="5" rx="1.2" />
  </svg>
)
export const IconeQuadro = (p: Props) => (
  <svg {...base} className={p.className}>
    <rect x="2" y="2.5" width="3.3" height="11" rx="1" />
    <rect x="6.4" y="2.5" width="3.3" height="7" rx="1" />
    <rect x="10.8" y="2.5" width="3.3" height="9" rx="1" />
  </svg>
)
export const IconePainel = (p: Props) => (
  <svg {...base} className={p.className}>
    <rect x="2" y="2.5" width="12" height="11" rx="2" />
    <path d="M10 2.5v11" />
  </svg>
)
export const IconeTodos = (p: Props) => (
  <svg {...base} className={p.className}>
    <rect x="2" y="2.5" width="12" height="11" rx="2" />
    <path d="M2 6h12M6 6v7.5" />
  </svg>
)
export const IconeAndamento = (p: Props) => (
  <svg {...base} className={p.className}>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 4.5V8l2.3 1.5" />
  </svg>
)
export const IconeEntregue = (p: Props) => (
  <svg {...base} className={p.className}>
    <path d="M2.5 5.5L8 2.5l5.5 3v5L8 13.5l-5.5-3v-5z" />
    <path d="M5.5 8l1.8 1.8L10.8 6.4" />
  </svg>
)
export const IconeCliente = (p: Props) => (
  <svg {...base} className={p.className}>
    <path d="M3 13.5V4.5l5-2 5 2v9" />
    <path d="M6 13.5v-3h4v3M6 6.5h.1M10 6.5h.1" />
  </svg>
)
export const IconeTipo = (p: Props) => (
  <svg {...base} className={p.className}>
    <path d="M2.5 8.6V3.2c0-.4.3-.7.7-.7h5.4l5 5-5.8 5.8-5.3-4.7z" />
    <circle cx="5.5" cy="5.5" r="0.8" fill="currentColor" />
  </svg>
)
export const IconeEngrenagem = (p: Props) => (
  <svg {...base} viewBox="0 0 24 24" strokeWidth={1.8} className={p.className}>
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)
export const IconeSeta = (p: Props) => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={p.className}>
    <path d="M3.5 2l3 3-3 3" />
  </svg>
)
export const IconeInicio = (p: Props) => (
  <svg {...base} className={p.className}>
    <path d="M2.5 7.2 8 2.8l5.5 4.4" />
    <path d="M4 6v6.5a.5.5 0 0 0 .5.5h2.5v-3.5h2V13h2.5a.5.5 0 0 0 .5-.5V6" />
  </svg>
)
export const IconeCopiar = (p: Props) => (
  <svg {...base} width={12} height={12} className={p.className}>
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
    <path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
  </svg>
)
export const IconeOk = (p: Props) => (
  <svg {...base} width={12} height={12} strokeWidth={2} className={p.className}>
    <path d="M3 8.5 6.5 12 13 4.5" />
  </svg>
)
