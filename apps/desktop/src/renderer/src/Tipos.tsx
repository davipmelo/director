// Tipos de trabalho (Vídeo, Foto, Live…): escolher num projeto e editar a lista em Ajustes.
import { useEffect, useState } from 'react'
import { useEquipe } from './dados'
import { useHistorico } from './historico'
import { useSessao } from './Sessao'
import { supabase } from './supabase'
import { Botao, Mensagem } from './ui'
import { classeInput } from './Projetos'

/** Botões liga/desliga para cada tipo, com "+ novo tipo" para criar na hora. */
export function EscolherTipos({ valor, aoMudar }: { valor: string[]; aoMudar: (tipos: string[]) => void }) {
  const { tipos, recarregarTipos } = useEquipe()
  const h = useHistorico()
  const [criando, setCriando] = useState(false)
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  async function criar() {
    const n = nome.trim()
    if (!n) return setCriando(false)
    const existente = tipos.find((t) => t.nome.toLowerCase() === n.toLowerCase())
    if (existente) {
      if (!valor.includes(existente.id)) aoMudar([...valor, existente.id])
    } else {
      let novoId: string | null = null
      const falha = await h.fazer(`tipo “${n}” criado`, async (e) => {
        const [t] = await e.criar<{ id: string }>('tipos', { nome: n, ordem: tipos.length + 1 })
        novoId = t.id
      })
      setErro(falha)
      recarregarTipos()
      if (novoId) aoMudar([...valor, novoId])
    }
    setNome('')
    setCriando(false)
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tipos.map((t) => {
        const marcado = valor.includes(t.id)
        return (
          <button
            type="button"
            key={t.id}
            onClick={() => aoMudar(marcado ? valor.filter((x) => x !== t.id) : [...valor, t.id])}
            className={`rounded-md border px-2.5 py-0.5 ${
              marcado ? 'border-destaque/60 bg-destaque/15 text-texto' : 'border-borda text-apagado hover:text-texto'
            }`}
          >
            {t.nome}
          </button>
        )
      })}
      {criando ? (
        <input
          autoFocus
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onBlur={criar}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              criar()
            }
            if (e.key === 'Escape') setCriando(false)
          }}
          placeholder="Nome do tipo"
          spellCheck={false}
          className="w-32 rounded-md border border-destaque/60 bg-fundo px-2 py-0.5 outline-none select-text"
        />
      ) : (
        <button
          type="button"
          onClick={() => setCriando(true)}
          className="rounded-md border border-dashed border-borda px-2.5 py-0.5 text-apagado hover:text-texto"
        >
          + novo tipo
        </button>
      )}
      {erro && <span className="text-[12px] text-red-300">{erro}</span>}
    </div>
  )
}

/** Nomes dos tipos de um projeto, separados por vírgula. */
export function useNomesTipos(): (ids: string[]) => string {
  const { tipoPorId } = useEquipe()
  return (ids) =>
    ids
      .map((id) => tipoPorId.get(id)?.nome)
      .filter(Boolean)
      .join(', ')
}

/** Lista editável de tipos, na tela Ajustes. */
export function EditorTipos() {
  const { tipos, recarregarTipos } = useEquipe()
  const { perfil } = useSessao()
  const ehAdmin = perfil?.papel === 'admin'
  const h = useHistorico()
  const [erro, setErro] = useState<string | null>(null)
  const [novo, setNovo] = useState('')
  const [usos, setUsos] = useState(new Map<string, number>())

  // Quantos projetos usam cada tipo (para não excluir um tipo em uso).
  useEffect(() => {
    supabase
      .from('projetos')
      .select('tipos')
      .then(({ data }) => {
        const m = new Map<string, number>()
        for (const p of (data ?? []) as { tipos: string[] }[]) for (const t of p.tipos) m.set(t, (m.get(t) ?? 0) + 1)
        setUsos(m)
      })
  }, [tipos])

  const depois = (falha: string | null) => {
    setErro(falha && falha.includes('duplicate') ? 'Já existe um tipo com esse nome.' : falha)
    recarregarTipos()
  }

  return (
    <div>
      {erro && <div className="mb-3"><Mensagem tipo="erro">{erro}</Mensagem></div>}
      <div className="divide-y divide-borda/60 overflow-hidden rounded-md border border-borda">
        {tipos.map((t, i) => {
          const qtd = usos.get(t.id) ?? 0
          return (
            <div key={t.id} className="group flex items-center gap-2 px-3 py-1.5">
              <input
                key={t.nome}
                defaultValue={t.nome}
                onBlur={async (e) => {
                  const v = e.target.value.trim()
                  if (v && v !== t.nome) depois(await h.editar('tipos', t.id, { nome: v }, `nome do tipo “${t.nome}”`))
                  else e.target.value = t.nome
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                spellCheck={false}
                className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 outline-none select-text hover:border-borda focus:border-destaque/60 focus:bg-fundo"
              />
              <span className="w-24 shrink-0 text-right text-[12px] text-apagado">
                {qtd} {qtd === 1 ? 'projeto' : 'projetos'}
              </span>
              <div className="flex shrink-0 gap-0.5 opacity-0 transition group-hover:opacity-100">
                <button
                  disabled={i === 0}
                  title="Subir"
                  className="px-1.5 text-suave hover:text-texto disabled:opacity-30"
                  onClick={async () =>
                    depois(
                      await h.fazer(`ordem dos tipos`, async (e) => {
                        await e.editar('tipos', t.id, { ordem: tipos[i - 1].ordem })
                        await e.editar('tipos', tipos[i - 1].id, { ordem: t.ordem === tipos[i - 1].ordem ? t.ordem + 1 : t.ordem })
                      })
                    )
                  }
                >
                  ↑
                </button>
                {ehAdmin && (
                  <button
                    disabled={qtd > 0}
                    title={qtd > 0 ? 'Em uso: não dá para excluir' : 'Excluir'}
                    className="px-1.5 text-red-300/70 hover:text-red-300 disabled:opacity-30"
                    onClick={async () => depois(await h.apagar('tipos', t.id, `tipo “${t.nome}” excluído`))}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!novo.trim()) return
          depois(await h.criar('tipos', { nome: novo.trim(), ordem: (tipos.at(-1)?.ordem ?? 0) + 1 }, `tipo “${novo.trim()}” criado`))
          setNovo('')
        }}
      >
        <input value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="Novo tipo (ex.: Podcast)" className={classeInput} spellCheck={false} />
        <Botao tipo="submit" desabilitado={!novo.trim()}>
          Adicionar
        </Botao>
      </form>
    </div>
  )
}
