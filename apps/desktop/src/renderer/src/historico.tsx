// Desfazer e refazer (⌘Z / ⇧⌘Z) para as ações feitas no app.
//
// Toda escrita "desfazível" passa por aqui: editar, criar ou apagar linhas.
// Guardamos o antes e o depois; desfazer aplica o inverso, refazer aplica de novo.
// Só vale para as ações desta pessoa, enquanto o app está aberto.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { traduzirErro } from '@director/core'
import { supabase } from './supabase'
import { EVENTO_RECARREGAR } from './dados'

type Linha = Record<string, unknown>
type Op =
  | { t: 'update'; tabela: string; id: string; antes: Linha; depois: Linha }
  | { t: 'insert'; tabela: string; linhas: Linha[] }
  | { t: 'delete'; tabela: string; linhas: Linha[] }
type Acao = { descricao: string; ops: Op[] }

const LIMITE = 100

/** Coleta as operações de uma ação (uma ou várias escritas). */
export type Escritor = {
  /** Altera campos de uma linha. Devolve a mensagem de erro, ou null. */
  editar: (tabela: string, id: string, campos: Linha) => Promise<string | null>
  /** Cria uma ou mais linhas. Devolve as linhas criadas (com id). */
  criar: <T extends Linha = Linha>(tabela: string, linhas: Linha | Linha[]) => Promise<T[]>
  /** Apaga linhas pelo id. */
  apagar: (tabela: string, ids: string | string[]) => Promise<string | null>
}

type Historico = {
  /** Executa uma ação desfazível. Erros dentro de `fazer` viram a mensagem devolvida. */
  fazer: (descricao: string, fazer: (e: Escritor) => Promise<unknown>) => Promise<string | null>
  /** Atalho para a ação mais comum: mudar campos de uma linha. */
  editar: (tabela: string, id: string, campos: Linha, descricao: string) => Promise<string | null>
  criar: (tabela: string, linhas: Linha | Linha[], descricao: string) => Promise<string | null>
  apagar: (tabela: string, ids: string | string[], descricao: string) => Promise<string | null>
  desfazer: () => void
  refazer: () => void
  podeDesfazer: boolean
  podeRefazer: boolean
}

const Contexto = createContext<Historico | null>(null)

const mensagem = (e: unknown) =>
  traduzirErro(e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))

/** Compara valores ignorando a ordem das chaves (o banco pode devolver JSON em outra ordem). */
const estavel = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(estavel)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, estavel((v as Linha)[k])]))
      : (v ?? null)
const igual = (a: unknown, b: unknown) => JSON.stringify(estavel(a)) === JSON.stringify(estavel(b))

// ---------------------------------------------------------------------
// Operações no banco
// ---------------------------------------------------------------------
async function atualizar(tabela: string, id: string, campos: Linha) {
  const { error } = await supabase.from(tabela).update(campos).eq('id', id)
  if (error) throw error
}
async function inserir(tabela: string, linhas: Linha[]) {
  if (!linhas.length) return
  const { error } = await supabase.from(tabela).insert(linhas)
  if (error) throw error
}
async function remover(tabela: string, linhas: Linha[]) {
  if (!linhas.length) return
  const { error } = await supabase
    .from(tabela)
    .delete()
    .in(
      'id',
      linhas.map((l) => l.id as string)
    )
  if (error) throw error
}

/** Colunas que o banco preenche sozinho e não devem ser regravadas ao refazer uma criação. */
const SO_LEITURA: Record<string, string[]> = {
  entregas: ['rodadas_alteracao']
}
const limpar = (tabela: string, l: Linha) => {
  const c = { ...l }
  for (const k of SO_LEITURA[tabela] ?? []) delete c[k]
  return c
}

/** Antes de desfazer uma edição, confere se ninguém mudou os mesmos campos depois. */
async function conferir(op: Extract<Op, { t: 'update' }>, esperado: Linha): Promise<boolean> {
  const { data } = await supabase.from(op.tabela).select(Object.keys(esperado).join(',')).eq('id', op.id).maybeSingle()
  if (!data) return false
  return Object.keys(esperado).every((k) => igual((data as unknown as Linha)[k], esperado[k]))
}

async function aplicar(op: Op, inverso: boolean) {
  if (op.t === 'update') {
    const de = inverso ? op.depois : op.antes
    const para = inverso ? op.antes : op.depois
    if (!(await conferir(op, de))) throw new Error('CONFLITO')
    await atualizar(op.tabela, op.id, para)
  } else if ((op.t === 'insert') !== inverso) {
    await inserir(op.tabela, op.linhas.map((l) => limpar(op.tabela, l)))
  } else {
    await remover(op.tabela, op.linhas)
  }
}

// ---------------------------------------------------------------------
// Provedor
// ---------------------------------------------------------------------
export function ProvedorHistorico({ children }: { children: ReactNode }) {
  const desfeitas = useRef<Acao[]>([]) // pilha do desfazer
  const refeitas = useRef<Acao[]>([]) // pilha do refazer
  const ocupado = useRef(false)
  const emCurso = useRef<Promise<unknown>>(Promise.resolve()) // última ação ainda salvando
  const [, setVersao] = useState(0)
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean; refazer?: boolean } | null>(null)
  const atualizarTela = () => setVersao((v) => v + 1)

  const fazer = useCallback((descricao: string, fn: (e: Escritor) => Promise<unknown>) => {
    const p = fazerAgora(descricao, fn)
    emCurso.current = p
    return p
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fazerAgora = async (descricao: string, fn: (e: Escritor) => Promise<unknown>) => {
    const ops: Op[] = []
    const escritor: Escritor = {
      editar: async (tabela, id, campos) => {
        const colunas = Object.keys(campos)
        const { data: antes, error: e1 } = await supabase.from(tabela).select(colunas.join(',')).eq('id', id).single()
        if (e1) return mensagem(e1)
        const { error } = await supabase.from(tabela).update(campos).eq('id', id)
        if (error) return mensagem(error)
        ops.push({ t: 'update', tabela, id, antes: antes as unknown as Linha, depois: campos })
        return null
      },
      criar: async <T extends Linha>(tabela: string, linhas: Linha | Linha[]) => {
        const lista = Array.isArray(linhas) ? linhas : [linhas]
        if (!lista.length) return []
        const { data, error } = await supabase.from(tabela).insert(lista).select('*')
        if (error) throw error
        ops.push({ t: 'insert', tabela, linhas: data as Linha[] })
        return data as T[]
      },
      apagar: async (tabela, ids) => {
        const lista = Array.isArray(ids) ? ids : [ids]
        const { data, error: e1 } = await supabase.from(tabela).select('*').in('id', lista)
        if (e1) return mensagem(e1)
        const { error } = await supabase.from(tabela).delete().in('id', lista)
        if (error) return mensagem(error)
        ops.push({ t: 'delete', tabela, linhas: data as Linha[] })
        return null
      }
    }
    let erro: string | null = null
    try {
      const r = await fn(escritor)
      if (typeof r === 'string') erro = r
    } catch (e) {
      erro = mensagem(e)
    }
    // Mesmo se algo falhou no meio, o que deu certo pode ser desfeito.
    if (ops.length) {
      desfeitas.current.push({ descricao, ops })
      if (desfeitas.current.length > LIMITE) desfeitas.current.shift()
      refeitas.current = []
      atualizarTela()
    }
    return erro
  }

  const executarPilha = useCallback(async (de: 'desfazer' | 'refazer') => {
    if (ocupado.current) return
    await emCurso.current.catch(() => {}) // ⌘Z logo depois de um clique: espera a mudança terminar de salvar
    const origem = de === 'desfazer' ? desfeitas : refeitas
    const destino = de === 'desfazer' ? refeitas : desfeitas
    const acao = origem.current.pop()
    if (!acao) {
      setAviso({ texto: de === 'desfazer' ? 'Nada para desfazer.' : 'Nada para refazer.' })
      return
    }
    ocupado.current = true
    const ops = de === 'desfazer' ? [...acao.ops].reverse() : acao.ops
    const feitas: Op[] = []
    try {
      for (const op of ops) {
        await aplicar(op, de === 'desfazer')
        feitas.push(op)
      }
      destino.current.push(acao)
      setAviso({ texto: `${de === 'desfazer' ? 'Desfeito' : 'Refeito'}: ${acao.descricao}`, refazer: de === 'desfazer' })
    } catch (e) {
      // Volta o que chegou a ser aplicado, para não deixar pela metade.
      for (const op of feitas.reverse()) await aplicar(op, de !== 'desfazer').catch(() => {})
      const conflito = e instanceof Error && e.message === 'CONFLITO'
      setAviso({
        erro: true,
        texto: conflito
          ? `Não deu para ${de}: alguém mudou “${acao.descricao}” depois de você.`
          : `Não deu para ${de} “${acao.descricao}”: ${mensagem(e)}`
      })
      // Uma ação que não pode mais ser desfeita sai da pilha.
    } finally {
      ocupado.current = false
      atualizarTela()
      window.dispatchEvent(new Event(EVENTO_RECARREGAR))
    }
  }, [])

  // ⌘Z / ⇧⌘Z vindos do menu Editar. Em campo de texto, desfaz a digitação.
  useEffect(
    () =>
      window.director.aoComandoEditar((comando) => {
        const el = document.activeElement as HTMLElement | null
        // Num campo de texto com algo escrito, ⌘Z desfaz a digitação; campo vazio não tem o que desfazer.
        const digitando =
          el &&
          (el.isContentEditable ||
            ((el.tagName === 'TEXTAREA' ||
              (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'date', 'file'].includes((el as HTMLInputElement).type))) &&
              (el as HTMLInputElement).value !== ''))
        if (digitando) document.execCommand(comando === 'desfazer' ? 'undo' : 'redo')
        else executarPilha(comando)
      }),
    [executarPilha]
  )

  useEffect(() => {
    if (!aviso) return
    const t = window.setTimeout(() => setAviso(null), aviso.erro ? 7000 : 4500)
    return () => window.clearTimeout(t)
  }, [aviso])

  const valor: Historico = {
    fazer,
    editar: (tabela, id, campos, descricao) => fazer(descricao, (e) => e.editar(tabela, id, campos)),
    criar: (tabela, linhas, descricao) => fazer(descricao, async (e) => void (await e.criar(tabela, linhas))),
    apagar: (tabela, ids, descricao) => fazer(descricao, (e) => e.apagar(tabela, ids)),
    desfazer: () => executarPilha('desfazer'),
    refazer: () => executarPilha('refazer'),
    podeDesfazer: desfeitas.current.length > 0,
    podeRefazer: refeitas.current.length > 0
  }

  return (
    <Contexto.Provider value={valor}>
      {children}
      {aviso && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center">
          <div
            className={`pointer-events-auto flex max-w-xl items-center gap-3 rounded-lg border px-4 py-2.5 shadow-2xl ${
              aviso.erro ? 'border-red-500/40 bg-[#2a1416] text-red-200' : 'border-borda bg-elevado text-texto'
            }`}
          >
            <span className="min-w-0 truncate">{aviso.texto}</span>
            {aviso.refazer && (
              <button onClick={() => executarPilha('refazer')} className="shrink-0 font-medium text-destaque hover:underline">
                Refazer
              </button>
            )}
          </div>
        </div>
      )}
    </Contexto.Provider>
  )
}

export function useHistorico(): Historico {
  const h = useContext(Contexto)
  if (!h) throw new Error('useHistorico fora do provedor')
  return h
}

const ROTULOS: Record<string, string> = {
  status: 'status',
  nome: 'nome',
  tipos: 'tipo',
  gravacao_inicio: 'data de gravação',
  gravacao_fim: 'fim da gravação',
  gestor_id: 'gestor',
  criativo_id: 'resp. criativo',
  responsavel_id: 'responsável',
  dono_id: 'responsável',
  prazo: 'prazo',
  formato: 'formato',
  papel: 'papel da cópia',
  estado: 'conteúdo da cópia',
  parcial: 'cópia dividida',
  marca: 'marca',
  finalidade: 'finalidade',
  observacoes: 'observações',
  etapas: 'etapas'
}

/** Texto curto para o aviso de desfazer: "status de “Conteúdos de Novembro”". */
export function descrever(campos: Record<string, unknown>, nome: string): string {
  const chaves = Object.keys(campos)
  const rotulo = chaves.length === 1 ? (ROTULOS[chaves[0]] ?? 'alteração') : 'alteração'
  return `${rotulo} de “${nome}”`
}
