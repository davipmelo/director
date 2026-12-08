// Tema claro/escuro. Fica guardado neste Mac.
import { useEffect, useState } from 'react'

export type ModoTema = 'escuro' | 'claro' | 'sistema'
const CHAVE = 'director:tema'
const EVENTO = 'director:tema'

export const lerTema = (): ModoTema => (localStorage.getItem(CHAVE) as ModoTema) || 'escuro'

/** Aplica o tema na página e nos controles nativos (calendário, menus). */
export function aplicarTema(modo: ModoTema = lerTema()) {
  const escuroSistema = window.matchMedia('(prefers-color-scheme: dark)').matches
  const claro = modo === 'claro' || (modo === 'sistema' && !escuroSistema)
  document.documentElement.dataset.tema = claro ? 'claro' : 'escuro'
  window.director.definirTema?.(modo)
}

export function useTema(): [ModoTema, (m: ModoTema) => void] {
  const [modo, setModo] = useState<ModoTema>(lerTema)
  useEffect(() => {
    const aoMudar = () => setModo(lerTema())
    window.addEventListener(EVENTO, aoMudar)
    return () => window.removeEventListener(EVENTO, aoMudar)
  }, [])
  return [
    modo,
    (m) => {
      localStorage.setItem(CHAVE, m)
      aplicarTema(m)
      window.dispatchEvent(new Event(EVENTO))
    }
  ]
}

/** Chame uma vez ao abrir o app: aplica o tema e acompanha o Mac quando estiver em "sistema". */
export function iniciarTema() {
  aplicarTema()
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (lerTema() === 'sistema') aplicarTema('sistema')
  })
}
