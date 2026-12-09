import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Profile } from '@director/core'
import { supabase } from './supabase'

type Sessao = {
  carregando: boolean
  sessao: Session | null
  perfil: Profile | null
  /** Nível da sessão: 'aal1' = só senha; 'aal2' = senha + código do celular. */
  nivel: { atual: string | null; proximo: string | null } | null
  recarregarNivel: () => Promise<void>
  recarregarPerfil: () => Promise<void>
  sair: () => Promise<void>
}

const Contexto = createContext<Sessao | null>(null)

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [carregando, setCarregando] = useState(true)
  const [sessao, setSessao] = useState<Session | null>(null)
  const [perfil, setPerfil] = useState<Profile | null>(null)
  const [nivel, setNivel] = useState<Sessao['nivel']>(null)

  const buscarNivel = useCallback(async (s: Session | null) => {
    if (!s) return setNivel(null)
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    setNivel(data ? { atual: data.currentLevel, proximo: data.nextLevel } : null)
  }, [])

  const buscarPerfil = useCallback(async (s: Session | null) => {
    if (!s) {
      setPerfil(null)
      return
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle()
    setPerfil((data as Profile) ?? null)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSessao(data.session)
      await Promise.all([buscarPerfil(data.session), buscarNivel(data.session)])
      setCarregando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => {
      setSessao(s)
      // Fora do callback, como recomenda o Supabase.
      setTimeout(() => {
        buscarPerfil(s)
        buscarNivel(s)
      }, 0)
    })
    return () => data.subscription.unsubscribe()
  }, [buscarPerfil, buscarNivel])

  const valor: Sessao = {
    carregando,
    sessao,
    perfil,
    nivel,
    recarregarNivel: async () => {
      // O código do celular gera uma sessão nova: pega a atual antes de conferir.
      const { data } = await supabase.auth.getSession()
      await Promise.all([buscarNivel(data.session), buscarPerfil(data.session)])
    },
    recarregarPerfil: () => buscarPerfil(sessao),
    sair: async () => {
      await supabase.auth.signOut()
    }
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSessao(): Sessao {
  const s = useContext(Contexto)
  if (!s) throw new Error('useSessao fora do ProvedorSessao')
  return s
}
