// Animações do app num lugar só, inspiradas no macOS: molas curtas, slides e fades.
// Mude aqui para ajustar o "jeito" de todas as animações de uma vez.
import { MotionConfig, type Transition } from 'motion/react'
import type { ReactNode } from 'react'

/** Molas: rápida (cliques, botões), suave (painéis, páginas), macia (cartões trocando de lugar). */
export const MOLA = {
  rapida: { type: 'spring', stiffness: 520, damping: 38, mass: 0.8 },
  suave: { type: 'spring', stiffness: 340, damping: 34, mass: 0.9 },
  macia: { type: 'spring', stiffness: 260, damping: 30, mass: 1 }
} satisfies Record<string, Transition>

const CURVA: [number, number, number, number] = [0.25, 0.1, 0.25, 1]
export const FADE: Transition = { duration: 0.16, ease: CURVA }

/** Entra/sai com fade e um leve deslize para cima (troca de tela pela barra da esquerda). */
export const trocaTela = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: MOLA.suave },
  exit: { opacity: 0, transition: { duration: 0.1 } }
}

/** Página que abre deslizando da direita (projeto, disco). */
export const vemDaDireita = {
  initial: { opacity: 0, x: 56 },
  animate: { opacity: 1, x: 0, transition: MOLA.suave },
  exit: { opacity: 0, x: 40, transition: { duration: 0.14 } }
}

/**
 * Página virando: a nova entra pela direita e a antiga sai pela esquerda.
 * Deslize curto e rápido, para não cansar quando se pula de item em item.
 */
export const virarPagina = {
  initial: { opacity: 0, x: 40 },
  animate: { opacity: 1, x: 0, transition: MOLA.suave },
  exit: { opacity: 0, x: -40, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] as [number, number, number, number] } }
}

/** Sem animação (ex.: segurando ↑ ↓ para correr a lista). */
export const instantaneo = {
  initial: { opacity: 1, x: 0 },
  animate: { opacity: 1, x: 0, transition: { duration: 0 } },
  exit: { opacity: 0, transition: { duration: 0 } }
}

/** Coluna estreita que aparece pela esquerda quando uma página abre. */
export const vemDaEsquerda = {
  initial: { opacity: 0, x: -24 },
  animate: { opacity: 1, x: 0, transition: MOLA.suave },
  exit: { opacity: 0, x: -24, transition: { duration: 0.12 } }
}

/** Quadro/visão geral saindo quando uma página abre por cima. */
export const recua = {
  initial: { opacity: 0, scale: 0.985 },
  animate: { opacity: 1, scale: 1, transition: MOLA.suave },
  exit: { opacity: 0, scale: 0.985, transition: { duration: 0.12 } }
}

/** Troca rápida de conteúdo (ex.: pular de um projeto para outro). */
export const troca = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.18, ease: CURVA } },
  exit: { opacity: 0, transition: { duration: 0.08 } }
}

/** Menus e popovers: crescem um pouco a partir do botão. */
export const popover = {
  initial: { opacity: 0, scale: 0.96, y: -4 },
  animate: { opacity: 1, scale: 1, y: 0, transition: MOLA.rapida },
  exit: { opacity: 0, scale: 0.97, transition: { duration: 0.1 } }
}

/** Listas que aparecem em cascata (cada item um pouquinho depois do outro). */
export const cascata = {
  pai: { animate: { transition: { staggerChildren: 0.025 } } },
  filho: {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0, transition: MOLA.suave }
  }
}

/**
 * Envolve o app: respeita o "Reduzir movimento" dos Ajustes do Mac/Windows
 * (com ele ligado, só ficam os fades) e usa a mola suave como padrão.
 */
export function ProvedorMovimento({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={MOLA.suave}>
      {children}
    </MotionConfig>
  )
}
