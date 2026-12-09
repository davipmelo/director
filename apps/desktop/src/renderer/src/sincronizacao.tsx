// Sincroniza os discos conectados neste Mac com o banco.
// Roda o tempo todo enquanto o app está aberto (inclusive com a janela escondida).
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Copia, Disco, PastaEncontrada, VolumeExterno } from '@director/core'
import { supabase } from './supabase'
import { useConsulta } from './dados'
import { useSessao } from './Sessao'

const RECONFERIR_DEPOIS_DE = 6 * 3600 * 1000 // mede de novo se a última conferência tem mais de 6 h
const CHAVE_IGNORADOS = 'director:volumes-ignorados'
const CHAVE_VISTAS = 'director:pastas-vistas' // pastas que parecem projeto e já foram mostradas, por disco

type Medicao = { copiaId: string; volume: string; relativo: string }

type Sincronizacao = {
  disponivel: boolean
  volumes: VolumeExterno[]
  discos: Disco[]
  copias: Copia[]
  pastas: Map<string, PastaEncontrada[]> // por id do disco
  medindo: Medicao | null
  naFila: number
  ignorados: string[]
  ignoradosComNome: { uuid: string; nome: string }[]
  ignorar: (uuid: string, nome: string) => void
  deixarDeIgnorar: (uuid: string) => void
  volumeDoDisco: (discoId: string) => VolumeExterno | undefined
  atualizar: () => void
  reconferir: (discoId: string) => void
  recarregarCopias: () => void
  recarregarDiscos: () => void
  /** Pastas que parecem projeto, não vinculadas e que ninguém viu ainda neste Mac. */
  pastasNovas: (discoId: string) => PastaEncontrada[]
  marcarPastasVistas: (discoId: string) => void
}

const Contexto = createContext<Sincronizacao | null>(null)

export function ProvedorSincronizacao({ children }: { children: ReactNode }) {
  const { perfil } = useSessao()
  const eu = perfil!.id
  const api = window.director.discos
  const [disponivel, setDisponivel] = useState(false)
  const [volumes, setVolumes] = useState<VolumeExterno[]>([])
  const [pastas, setPastas] = useState(new Map<string, PastaEncontrada[]>())
  const [medindo, setMedindo] = useState<Medicao | null>(null)
  const [naFila, setNaFila] = useState(0)
  // Guardado só neste Mac. Formato antigo era uma lista de UUIDs.
  const [ignoradosComNome, setIgnoradosComNome] = useState<{ uuid: string; nome: string }[]>(() =>
    (JSON.parse(localStorage.getItem(CHAVE_IGNORADOS) ?? '[]') as (string | { uuid: string; nome: string })[]).map((x) =>
      typeof x === 'string' ? { uuid: x, nome: 'Disco sem nome' } : x
    )
  )
  const ignorados = ignoradosComNome.map((x) => x.uuid)
  const guardarIgnorados = (lista: { uuid: string; nome: string }[]) => {
    setIgnoradosComNome(lista)
    localStorage.setItem(CHAVE_IGNORADOS, JSON.stringify(lista))
  }

  const [vistas, setVistas] = useState<Record<string, string[]>>(() => JSON.parse(localStorage.getItem(CHAVE_VISTAS) ?? '{}'))
  const candidatas = (discoId: string) => (pastas.get(discoId) ?? []).filter((p) => p.pareceProjeto && !p.projetoId)
  const pastasNovas = (discoId: string) => {
    const ja = new Set(vistas[discoId] ?? [])
    return candidatas(discoId).filter((p) => !ja.has(p.caminho_relativo))
  }
  const marcarPastasVistas = (discoId: string) => {
    if (!pastas.has(discoId)) return
    const novo = { ...vistas, [discoId]: candidatas(discoId).map((p) => p.caminho_relativo) }
    setVistas(novo)
    localStorage.setItem(CHAVE_VISTAS, JSON.stringify(novo))
  }

  const { dados: discos, recarregar: recarregarDiscos } = useConsulta<Disco[]>(
    () => supabase.from('discos').select('*').order('nome'),
    [],
    ['discos']
  )
  const { dados: copias, recarregar: recarregarCopias } = useConsulta<Copia[]>(
    () => supabase.from('copias').select('*'),
    [],
    ['copias']
  )

  // ------------------------------------------------------------------
  // Fila de medição (uma pasta de cada vez, em segundo plano)
  // ------------------------------------------------------------------
  const fila = useRef<Medicao[]>([])
  const rodando = useRef(false)

  const processarFila = useCallback(async () => {
    if (rodando.current) return
    rodando.current = true
    while (fila.current.length) {
      const item = fila.current.shift()!
      setNaFila(fila.current.length)
      setMedindo(item)
      try {
        const { tamanho, qtd } = await api.medir(item.volume, item.relativo)
        await supabase
          .from('copias')
          .update({
            tamanho_bytes: tamanho,
            qtd_arquivos: qtd,
            verificado_em: new Date().toISOString(),
            verificado_por: eu
          })
          .eq('id', item.copiaId)
      } catch {
        /* disco desconectado ou pasta sumiu: tenta de novo na próxima conexão */
      }
    }
    setMedindo(null)
    setNaFila(0)
    rodando.current = false
    recarregarCopias()
  }, [api, eu, recarregarCopias])

  const enfileirar = useCallback(
    (itens: Medicao[]) => {
      for (const i of itens) {
        if (!fila.current.some((f) => f.copiaId === i.copiaId)) fila.current.push(i)
      }
      setNaFila(fila.current.length)
      processarFila()
    },
    [processarFila]
  )

  // ------------------------------------------------------------------
  // Sincronizar um disco conectado
  // ------------------------------------------------------------------
  const emAndamento = useRef(new Set<string>())

  const sincronizarVolume = useCallback(
    async (vol: VolumeExterno, forcarMedicao = false) => {
      const ident = vol.identificacao
      if (!ident || emAndamento.current.has(vol.caminho)) return
      emAndamento.current.add(vol.caminho)
      try {
        const { data: disco } = await supabase.from('discos').select('id,tipo').eq('id', ident.id).maybeSingle()
        if (!disco) return // identificado, mas não cadastrado no banco: a tela oferece "Cadastrar"

        await supabase
          .from('discos')
          .update({
            capacidade_bytes: vol.capacidade,
            livre_bytes: vol.livre,
            formatacao: vol.formatacao,
            volume_uuid: vol.uuid,
            ultimo_scan_em: new Date().toISOString(),
            ultimo_scan_por: eu
          })
          .eq('id', disco.id)

        const lidas = await api.pastas(vol.caminho)

        const vinculadasLidas = lidas.filter((p) => p.projetoId)
        const { data: existentesBrutas, error: erroCopias } = await supabase.from('copias').select('*').eq('disco_id', disco.id)
        const existentes = (existentesBrutas ?? []) as Copia[]
        const idsProjetos = [...new Set(vinculadasLidas.map((p) => p.projetoId!))]
        const { data: projetosValidos, error: erroProjetos } = idsProjetos.length
          ? await supabase.from('projetos').select('id').in('id', idsProjetos)
          : { data: [] as { id: string }[], error: null }
        // Sem resposta do banco (ex.: internet caiu): não conclui nada, para não marcar pastas como perdidas.
        if (erroCopias || erroProjetos) return
        const validos = new Set((projetosValidos ?? []).map((p) => p.id))
        // Pasta com arquivo de um projeto que foi excluído: volta a ser "sem vínculo" (e sugerida).
        const encontradas = lidas.map((p) =>
          p.projetoId && !validos.has(p.projetoId) ? { ...p, projetoId: null, vinculoOrfao: true, pareceProjeto: true } : p
        )
        setPastas((m) => new Map(m).set(disco.id, encontradas))
        const vinculadas = encontradas.filter((p) => p.projetoId)
        const caminhosAchados = new Set(vinculadas.map((p) => p.caminho_relativo))
        const agora = new Date().toISOString()
        const medir: Medicao[] = []
        const mantidas = new Set<string>()

        for (const pasta of vinculadas) {
          if (!validos.has(pasta.projetoId!)) continue
          let copia = existentes.find((c) => c.caminho_relativo === pasta.caminho_relativo)
          // Pasta renomeada ou movida dentro do mesmo disco: atualiza o caminho.
          copia ??= existentes.find(
            (c) => c.projeto_id === pasta.projetoId && !caminhosAchados.has(c.caminho_relativo) && !mantidas.has(c.id)
          )
          if (copia) {
            if (
              !copia.presente ||
              copia.caminho_relativo !== pasta.caminho_relativo ||
              copia.projeto_id !== pasta.projetoId
            ) {
              await supabase
                .from('copias')
                .update({
                  presente: true,
                  caminho_relativo: pasta.caminho_relativo,
                  projeto_id: pasta.projetoId,
                  visto_em: agora
                })
                .eq('id', copia.id)
            }
          } else {
            const { data: nova } = await supabase
              .from('copias')
              .insert({
                projeto_id: pasta.projetoId,
                disco_id: disco.id,
                caminho_relativo: pasta.caminho_relativo,
                papel: disco.tipo === 'SSD' ? 'trabalho' : 'arquivo'
              })
              .select('*')
              .single()
            copia = nova as Copia | undefined
          }
          if (!copia) continue
          mantidas.add(copia.id)
          const velha =
            !copia.verificado_em || Date.now() - new Date(copia.verificado_em).getTime() > RECONFERIR_DEPOIS_DE
          if (forcarMedicao || velha || copia.caminho_relativo !== pasta.caminho_relativo) {
            medir.push({ copiaId: copia.id, volume: vol.caminho, relativo: pasta.caminho_relativo })
          }
        }

        // Cópias que estavam neste disco e não foram encontradas agora.
        for (const c of existentes) {
          if (c.presente && !mantidas.has(c.id)) {
            await supabase.from('copias').update({ presente: false }).eq('id', c.id)
          }
        }

        recarregarDiscos()
        recarregarCopias()
        enfileirar(medir)
      } finally {
        emAndamento.current.delete(vol.caminho)
      }
    },
    [api, eu, enfileirar, recarregarCopias, recarregarDiscos]
  )

  const atualizar = useCallback(async () => {
    const vols = await api.volumes()
    setVolumes(vols)
    // Desconectados: cancela medições pendentes deles.
    fila.current = fila.current.filter((f) => vols.some((v) => v.caminho === f.volume))
    for (const v of vols) await sincronizarVolume(v)
  }, [api, sincronizarVolume])

  useEffect(() => {
    api.disponivel().then((ok) => {
      setDisponivel(ok)
      if (ok) atualizar()
    })
    return api.aoMudar(() => atualizar())
  }, [api, atualizar])

  const volumeDoDisco = (discoId: string) => volumes.find((v) => v.identificacao?.id === discoId)

  const valor: Sincronizacao = {
    disponivel,
    volumes,
    discos: discos ?? [],
    copias: copias ?? [],
    pastas,
    medindo,
    naFila,
    ignorados,
    ignoradosComNome,
    ignorar: (uuid, nome) => guardarIgnorados([...ignoradosComNome.filter((x) => x.uuid !== uuid), { uuid, nome }]),
    deixarDeIgnorar: (uuid) => guardarIgnorados(ignoradosComNome.filter((x) => x.uuid !== uuid)),
    volumeDoDisco,
    atualizar,
    reconferir: (discoId) => {
      const vol = volumeDoDisco(discoId)
      if (vol) sincronizarVolume(vol, true)
    },
    recarregarCopias,
    recarregarDiscos,
    pastasNovas,
    marcarPastasVistas
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSincronizacao(): Sincronizacao {
  const s = useContext(Contexto)
  if (!s) throw new Error('useSincronizacao fora do provedor')
  return s
}
