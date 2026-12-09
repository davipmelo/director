// Menu de botão direito (clique secundário) do app, no tema do Director.
// Uso: const abrirMenu = useMenuContexto()
//      <div onContextMenu={(e) => abrirMenu(e, [{ rotulo: 'Excluir', perigo: true, aoClicar: ... }])}>
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { MOLA } from './movimento'

/** Opção comum (clicável). */
type Opcao = {
  rotulo: string
  aoClicar: () => void
  perigo?: boolean
  marcado?: boolean
  desabilitado?: boolean
}

export type ItemMenu =
  | { rotulo: string; submenu: Opcao[] } // abre ao lado ao passar o mouse
  | {
      rotulo: string
      aoClicar: () => void
      /** Vermelho (ações que apagam). */
      perigo?: boolean
      /** Mostra um ✓ (ex.: o status atual). */
      marcado?: boolean
      desabilitado?: boolean
    }
  | { titulo: string } // cabeçalho pequeno de um grupo
  | 'separador'

type AbrirMenu = (e: MouseEvent, itens: (ItemMenu | false | null | undefined)[]) => void

const Contexto = createContext<AbrirMenu>(() => {})

export const useMenuContexto = () => useContext(Contexto)

export function ProvedorMenuContexto({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<{ x: number; y: number; itens: ItemMenu[] } | null>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [sub, setSub] = useState<number | null>(null)
  const fechar = () => {
    setMenu(null)
    setSub(null)
  }

  const abrir: AbrirMenu = (e, itens) => {
    e.preventDefault()
    e.stopPropagation()
    const limpos = itens.filter((i): i is ItemMenu => !!i)
    // Tira separadores sobrando no começo, no fim ou repetidos.
    const final = limpos.filter((i, k) => i !== 'separador' || (k > 0 && k < limpos.length - 1 && limpos[k - 1] !== 'separador'))
    if (!final.length) return
    setPos(null)
    setSub(null)
    setMenu({ x: e.clientX, y: e.clientY, itens: final })
  }

  // Mantém o menu dentro da janela.
  useLayoutEffect(() => {
    if (!menu || !caixa.current) return
    const r = caixa.current.getBoundingClientRect()
    setPos({
      x: Math.max(6, Math.min(menu.x, window.innerWidth - r.width - 6)),
      y: Math.max(6, Math.min(menu.y, window.innerHeight - r.height - 6))
    })
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const fora = (e: globalThis.MouseEvent) => !caixa.current?.contains(e.target as Node) && fechar()
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      fechar()
    }
    window.addEventListener('mousedown', fora, true)
    window.addEventListener('keydown', esc, true)
    window.addEventListener('scroll', fechar, true)
    window.addEventListener('resize', fechar)
    window.addEventListener('blur', fechar)
    return () => {
      window.removeEventListener('mousedown', fora, true)
      window.removeEventListener('keydown', esc, true)
      window.removeEventListener('scroll', fechar, true)
      window.removeEventListener('resize', fechar)
      window.removeEventListener('blur', fechar)
    }
  }, [menu])

  return (
    <Contexto.Provider value={abrir}>
      {children}
      {createPortal(
        <AnimatePresence>
          {menu && (
            <motion.div
              ref={caixa}
              data-menu
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1, transition: MOLA.rapida }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              style={{ position: 'fixed', left: pos?.x ?? menu.x, top: pos?.y ?? menu.y, transformOrigin: 'top left', visibility: pos ? 'visible' : 'hidden' }}
              className="z-[80] min-w-[180px] rounded-lg border border-borda bg-elevado py-1 text-[13px] shadow-2xl ring-1 ring-black/20"
              onContextMenu={(e) => e.preventDefault()}
            >
              {menu.itens.map((item, k) =>
                item === 'separador' ? (
                  <div key={k} className="my-1 border-t border-borda" />
                ) : 'titulo' in item ? (
                  <div key={k} className="px-3 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-wide text-apagado uppercase">
                    {item.titulo}
                  </div>
                ) : 'submenu' in item ? (
                  <div key={k} className="relative" onMouseEnter={() => setSub(k)}>
                    <div
                      className={`flex w-full cursor-default items-center gap-2 px-3 py-1 text-left text-texto ${sub === k ? 'bg-destaque/20' : ''}`}
                    >
                      <span className="w-3 shrink-0" />
                      <span className="flex-1">{item.rotulo}</span>
                      <span className="text-apagado">›</span>
                    </div>
                    {sub === k && (
                      <div
                        className={`absolute top-0 -mt-1 min-w-[170px] rounded-lg border border-borda bg-elevado py-1 shadow-2xl ring-1 ring-black/20 ${
                          (pos?.x ?? menu.x) + 400 > window.innerWidth ? 'right-full mr-0.5' : 'left-full ml-0.5'
                        }`}
                      >
                        {item.submenu.map((op, j) => (
                          <BotaoOpcao key={j} op={op} fechar={fechar} />
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div key={k} onMouseEnter={() => setSub(null)}>
                    <BotaoOpcao op={item} fechar={fechar} />
                  </div>
                )
              )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </Contexto.Provider>
  )
}

/** Copia um texto para a área de transferência. */
export function copiar(texto: string) {
  navigator.clipboard?.writeText(texto).catch(() => {})
}

function BotaoOpcao({ op, fechar }: { op: Opcao; fechar: () => void }) {
  return (
    <button
      disabled={op.desabilitado}
      onClick={() => {
        fechar()
        op.aoClicar()
      }}
      className={`flex w-full items-center gap-2 px-3 py-1 text-left whitespace-nowrap disabled:opacity-40 ${
        op.perigo ? 'text-red-300 enabled:hover:bg-red-500/15' : 'text-texto enabled:hover:bg-destaque/20'
      }`}
    >
      <span className="w-3 shrink-0 text-[11px] text-destaque">{op.marcado ? '✓' : ''}</span>
      {op.rotulo}
    </button>
  )
}
