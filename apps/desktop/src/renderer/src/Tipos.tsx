// Tipos de trabalho (Vídeo, Foto, Live…): escolher num projeto e editar a lista em Ajustes.
import { useEffect, useRef, useState } from 'react'
import { useEquipe } from './dados'
import { useHistorico } from './historico'
import { useSessao } from './Sessao'
import { supabase } from './supabase'
import { Botao, Mensagem, MenuFlutuante } from './ui'
import { classeInput } from './Projetos'

/** Menu de várias escolhas com os tipos (marque quantos quiser), com "+ Novo tipo" no fim. */
export function EscolherTipos({ valor, aoMudar }: { valor: string[]; aoMudar: (tipos: string[]) => void }) {
  const { tipos, tipoPorId, recarregarTipos } = useEquipe()
  const h = useHistorico()
  const botao = useRef<HTMLButtonElement>(null)
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  async function criar() {
    const n = nome.trim()
    if (!n) return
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
  }

  const nomes = valor.map((id) => tipoPorId.get(id)?.nome).filter(Boolean)
  return (
    <>
      <button
        type="button"
        ref={botao}
        onClick={() => setAberto(!aberto)}
        className={`flex max-w-full min-w-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-left transition-colors ${
          aberto ? 'border-apagado' : 'border-borda hover:border-apagado'
        } bg-painel`}
      >
        <span className={`min-w-0 flex-1 truncate ${nomes.length ? '' : 'text-apagado'}`}>{nomes.length ? nomes.join(', ') : 'escolher…'}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" className={`shrink-0 opacity-50 transition-transform duration-200 ${aberto ? 'rotate-180' : ''}`}>
          <path d="M2.5 3.75 5 6.25l2.5-2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {erro && <span className="ml-2 text-[12px] text-red-300">{erro}</span>}
      <MenuFlutuante ancora={botao} aberto={aberto} aoFechar={() => setAberto(false)} largura={220}>
        {() => (
          <div className="p-1">
            <div className="max-h-64 overflow-y-auto">
              {tipos.map((t) => {
                const marcado = valor.includes(t.id)
                return (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => aoMudar(marcado ? valor.filter((x) => x !== t.id) : [...valor, t.id])}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-suave hover:bg-destaque/20 hover:text-texto"
                  >
                    <span
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border text-[9px] leading-none ${
                        marcado ? 'border-destaque bg-destaque text-white' : 'border-apagado'
                      }`}
                    >
                      {marcado && '✓'}
                    </span>
                    <span className={`min-w-0 flex-1 truncate ${marcado ? 'text-texto' : ''}`}>{t.nome}</span>
                  </button>
                )
              })}
            </div>
            <div className="mt-1 border-t border-borda pt-1">
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    criar()
                  }
                }}
                placeholder="+ Novo tipo (Enter cria)"
                spellCheck={false}
                className="w-full rounded-md bg-transparent px-2 py-1.5 text-[13px] outline-none select-text placeholder:text-apagado focus:bg-fundo"
              />
            </div>
          </div>
        )}
      </MenuFlutuante>
    </>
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
