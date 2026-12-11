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

type Consulta = () => PromiseLike<{ data: unknown; error: { message: string } | null }>

// Memória das consultas: guarda o último resultado de cada uma (pela chave).
// Assim, abrir de novo algo que já foi visto é instantâneo, como no Mail:
// mostra o que está guardado e atualiza por trás, sem "Carregando…" piscando.
const memoria = new Map<string, unknown>()
const buscando = new Set<string>()

/** Busca uma consulta antes de ela ser pedida (ex.: mouse em cima de um item da lista). */
export function preCarregar(chave: string, consulta: Consulta): void {
  if (memoria.has(chave) || buscando.has(chave)) return
  buscando.add(chave)
  Promise.resolve(consulta())
    .then(({ data, error }) => {
      if (!error && !memoria.has(chave)) memoria.set(chave, data)
    })
    .catch(() => {})
    .finally(() => buscando.delete(chave))
}

/**
 * Executa uma consulta, recarrega quando as tabelas mudam e expõe o resultado.
 * Com `chaveMemoria`, começa pelo resultado guardado (se houver) e guarda o novo.
 */
export function useConsulta<T>(
  consulta: Consulta,
  dependencias: unknown[],
  tabelas: string[],
  chaveMemoria?: string
): { dados: T | null; erro: string | null; recarregar: () => void } {
  const [dados, setDados] = useState<T | null>(() => (chaveMemoria ? ((memoria.get(chaveMemoria) as T) ?? null) : null))
  const [erro, setErro] = useState<string | null>(null)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recarregar = useCallback(async () => {
    const { data, error } = await consulta()
    if (error) setErro(traduzirErro(error.message))
    else {
      setErro(null)
      setDados(data as T)
      if (chaveMemoria) memoria.set(chaveMemoria, data)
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
// Projeto aberto: as consultas ficam aqui para a lista poder adiantá-las
// ---------------------------------------------------------------------
export const consultaProjeto = (id: string): Consulta => () =>
  supabase
    .from('projetos')
    .select('*, cliente:clientes(id,nome), etapas(*), entregas(*), referencias(*)')
    .eq('id', id)
    .single()

export const consultaQtdComentarios = (id: string): Consulta => async () => {
  const { count, error } = await supabase
    .from('atividades')
    .select('id', { count: 'exact', head: true })
    .eq('projeto_id', id)
    .eq('tipo', 'comentario')
  return { data: count ?? 0, error }
}

export const consultaMural = (id: string): Consulta => () =>
  supabase.from('atividades').select('*').eq('projeto_id', id).order('criado_em', { ascending: false }).limit(200)

/** Busca um projeto antes de ele ser aberto, para abrir na hora. */
export function preCarregarProjeto(id: string): void {
  preCarregar(`projeto:${id}`, consultaProjeto(id))
  preCarregar(`comentarios:${id}`, consultaQtdComentarios(id))
  preCarregar(`mural:${id}`, consultaMural(id))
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
