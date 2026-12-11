// Animações do app num lugar só, no jeito dos apps de Mac da Apple (Finder, Mail, Notas).
// Mude aqui para ajustar o "jeito" de todas as animações de uma vez.
//
// As regras (desde a 0.3.1):
// 1. Resposta imediata. Clicar num item, numa aba ou na barra da esquerda troca o
//    conteúdo NA HORA. Nada de esperar animação, e nada de duas telas meio
//    transparentes ao mesmo tempo (era isso que parecia "piscar").
// 2. Movimento só quando explica algo. Seções que abrem e fecham esticam (mostram de
//    onde o conteúdo vem). Janelas e popovers surgem a partir de onde foram chamados.
// 3. Molas sem quique (como o ".smooth" e o ".snappy" da Apple): começam rápido e
//    assentam suave. Sempre podem ser interrompidas no meio.
// 4. Sair é mais rápido que entrar. Menus abrem na hora e somem com um fade curto.
// 5. Com "Reduzir movimento" ligado nos Ajustes do Mac, só ficam os fades.
import { MotionConfig, type Transition } from 'motion/react'
import type { ReactNode } from 'react'

/**
 * Molas sem quique, definidas por quanto tempo parecem durar (como na Apple):
 * rápida (menus, popovers, indicadores), suave (janelas, seções), macia (barras de progresso).
 */
export const MOLA = {
  rapida: { type: 'spring', visualDuration: 0.2, bounce: 0 },
  suave: { type: 'spring', visualDuration: 0.3, bounce: 0 },
  macia: { type: 'spring', visualDuration: 0.5, bounce: 0 }
} satisfies Record<string, Transition>

const CURVA_SAIDA: [number, number, number, number] = [0.4, 0, 1, 1]
/** Fade curto, para o que aparece por cima (fundo escuro das janelas, dicas). */
export const FADE: Transition = { duration: 0.15, ease: 'easeOut' as const }
/** Saída: sempre mais curta que a entrada. */
const SAIDA: Transition = { duration: 0.12, ease: CURVA_SAIDA }

/** Algo que aparece no meio do conteúdo (ex.: uma mensagem de erro). Só fade. */
export const aparece = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: FADE },
  exit: { opacity: 0, transition: SAIDA }
}

/** Menus (botão direito, listas de opções): abrem na hora e somem com um fade curto, como no Mac. */
export const menu = {
  initial: false as const,
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: { duration: 0.15, ease: 'easeOut' as const } }
}

/** Popovers (ex.: Filtros): surgem do botão que os abriu, crescendo bem pouco. */
export const popover = {
  initial: { opacity: 0, scale: 0.97 },
  animate: { opacity: 1, scale: 1, transition: MOLA.rapida },
  exit: { opacity: 0, transition: SAIDA }
}

/** Janelas por cima (Preferências, confirmações): surgem no centro, crescendo bem pouco. */
export const janela = {
  initial: { opacity: 0, scale: 0.97 },
  animate: { opacity: 1, scale: 1, transition: MOLA.suave },
  exit: { opacity: 0, scale: 0.98, transition: SAIDA }
}

/** Conteúdo de uma seção que abre e fecha: estica e encolhe, sem quique. */
export const secao = {
  initial: { height: 0, opacity: 0 },
  animate: { height: 'auto', opacity: 1, transition: { height: MOLA.suave, opacity: { duration: 0.2, delay: 0.05 } } },
  exit: { height: 0, opacity: 0, transition: { height: { ...MOLA.suave, visualDuration: 0.22 }, opacity: { duration: 0.1 } } }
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
