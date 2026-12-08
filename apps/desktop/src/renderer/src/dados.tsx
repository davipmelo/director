// Leitura de dados do Supabase + atualização em tempo real.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { traduzirErro, type Profile, type Tipo } from '@director/core'
import { supabase } from './supabase'

let contadorCanal = 0

/** Evento que pede a todas as telas para recarregar os dados. */
export const EVENTO_RECARREGAR = 'director:recarregar'

/** Chama `aoMudar` sempre que qualquer uma das tabelas mudar no banco (por qualquer pessoa). */
export function useTempoReal(tabelas: string[], aoMudar: () => void): void {
  const ref = useRef(aoMudar)
  ref.current = aoMudar
  const chave = tabelas.join(',')

  useEffect(() => {
    let espera: number | undefined
    // Agrupa várias mudanças seguidas numa recarga só.
    const disparar = () => {
      window.clearTimeout(espera)
      espera = window.setTimeout(() => ref.current(), 150)
    }
    const canal = supabase.channel(`tr-${++contadorCanal}`)
    for (const tabela of chave.split(',')) {
      canal.on('postgres_changes', { event: '*', schema: 'public', table: tabela }, disparar)
    }
    canal.subscribe()
    return () => {
      window.clearTimeout(espera)
      supabase.removeChannel(canal)
    }
  }, [chave])
}

/** Executa uma consulta, recarrega quando as tabelas mudam e expõe o resultado. */
export function useConsulta<T>(
  consulta: () => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  dependencias: unknown[],
  tabelas: string[]
): { dados: T | null; erro: string | null; recarregar: () => void } {
  const [dados, setDados] = useState<T | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recarregar = useCallback(async () => {
    const { data, error } = await consulta()
    if (error) setErro(traduzirErro(error.message))
    else {
      setErro(null)
      setDados(data as T)
    }
  }, dependencias)

  useEffect(() => {
    recarregar()
  }, [recarregar])
  useTempoReal(tabelas, recarregar)
  // Depois de desfazer/refazer, recarrega na hora (sem esperar o aviso do tempo real).
  useEffect(() => {
    if (!tabelas.length) return
    window.addEventListener(EVENTO_RECARREGAR, recarregar)
    return () => window.removeEventListener(EVENTO_RECARREGAR, recarregar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recarregar, tabelas.join(',')])

  return { dados, erro, recarregar }
}

// ---------------------------------------------------------------------
// Equipe (lista de pessoas), carregada uma vez e mantida em tempo real
// ---------------------------------------------------------------------
type DadosEquipe = {
  pessoas: Profile[]
  porId: Map<string, Profile>
  tipos: Tipo[]
  tipoPorId: Map<string, Tipo>
  recarregarTipos: () => void
}
const ContextoEquipe = createContext<DadosEquipe>({
  pessoas: [],
  porId: new Map(),
  tipos: [],
  tipoPorId: new Map(),
  recarregarTipos: () => {}
})

/** Dados pequenos usados no app todo: pessoas da equipe e tipos de trabalho. */
export function ProvedorEquipe({ children }: { children: ReactNode }) {
  const { dados } = useConsulta<Profile[]>(() => supabase.from('profiles').select('*').order('nome'), [], ['profiles'])
  const { dados: dadosTipos, recarregar: recarregarTipos } = useConsulta<Tipo[]>(
    () => supabase.from('tipos').select('*').order('ordem').order('nome'),
    [],
    ['tipos']
  )
  const pessoas = dados ?? []
  const tipos = dadosTipos ?? []
  const valor = {
    pessoas,
    porId: new Map(pessoas.map((p) => [p.id, p])),
    tipos,
    tipoPorId: new Map(tipos.map((t) => [t.id, t])),
    recarregarTipos
  }
  return <ContextoEquipe.Provider value={valor}>{children}</ContextoEquipe.Provider>
}

export function useEquipe(): DadosEquipe {
  return useContext(ContextoEquipe)
}

/** Executa uma escrita no banco e devolve a mensagem de erro (ou null). */
export async function escrever(
  acao: PromiseLike<{ error: { message: string } | null }>
): Promise<string | null> {
  const { error } = await acao
  return error ? traduzirErro(error.message) : null
}
