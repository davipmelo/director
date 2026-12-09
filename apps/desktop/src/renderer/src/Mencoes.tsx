// @menção no mural: escrever "@Nome" avisa a pessoa no Meu trabalho dela.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Profile } from '@director/core'
import { supabase } from './supabase'
import { useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { Avatar } from './ui'

const CHAVE_LIDAS = 'director:mencoes-lidas'
const EVENTO_LIDAS = 'director:mencoes-lidas'
const DIAS_MENCOES = 60

/** Tira acentos e deixa minúsculo, para comparar nomes. */
const simples = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Como cada pessoa pode ser mencionada: nome completo e, se ninguém mais tiver, só o primeiro nome. */
function formasDeMencao(pessoas: Profile[]): { pessoa: Profile; forma: string }[] {
  const ativos = pessoas.filter((p) => p.ativo)
  const primeiros = new Map<string, number>()
  for (const p of ativos) {
    const pn = simples(p.nome.split(' ')[0])
    primeiros.set(pn, (primeiros.get(pn) ?? 0) + 1)
  }
  const formas: { pessoa: Profile; forma: string }[] = []
  for (const p of ativos) {
    formas.push({ pessoa: p, forma: p.nome })
    const primeiro = p.nome.split(' ')[0]
    if (primeiro !== p.nome && primeiros.get(simples(primeiro)) === 1) formas.push({ pessoa: p, forma: primeiro })
  }
  // As mais longas primeiro, para "@Davi Melo" ganhar de "@Davi".
  return formas.sort((a, b) => b.forma.length - a.forma.length)
}

/** Ids das pessoas mencionadas num texto (sem contar quem escreveu). */
export function acharMencoes(texto: string, pessoas: Profile[], autorId: string): string[] {
  const t = simples(texto)
  const ids = new Set<string>()
  for (const { pessoa, forma } of formasDeMencao(pessoas)) {
    const alvo = '@' + simples(forma)
    let i = t.indexOf(alvo)
    while (i >= 0) {
      const depois = t[i + alvo.length]
      if (!depois || !/[a-z0-9]/.test(depois)) ids.add(pessoa.id)
      i = t.indexOf(alvo, i + 1)
    }
  }
  ids.delete(autorId)
  return [...ids]
}

/** Texto de comentário com as @menções destacadas. */
export function TextoComMencoes({ texto }: { texto: string }) {
  const { pessoas } = useEquipe()
  const formas = formasDeMencao(pessoas).map((f) => f.forma)
  if (!formas.length) return <>{texto}</>
  const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(@(?:${formas.map(escapar).join('|')}))(?![\\p{L}\\p{N}])`, 'giu')
  const partes: ReactNode[] = []
  let ultimo = 0
  for (const m of texto.matchAll(re)) {
    partes.push(texto.slice(ultimo, m.index))
    partes.push(
      <span key={m.index} className="rounded bg-destaque/15 px-0.5 text-destaque">
        {m[0]}
      </span>
    )
    ultimo = m.index! + m[0].length
  }
  partes.push(texto.slice(ultimo))
  return <>{partes}</>
}

/** Caixa de comentário com sugestão de nomes ao digitar "@". */
export function CaixaComentario({
  valor,
  aoMudar,
  aoEnviar,
  placeholder
}: {
  valor: string
  aoMudar: (v: string) => void
  aoEnviar: (e: FormEvent) => void
  placeholder: string
}) {
  const { pessoas } = useEquipe()
  const { perfil } = useSessao()
  const ref = useRef<HTMLTextAreaElement>(null)
  const [busca, setBusca] = useState<{ termo: string; inicio: number } | null>(null)
  const [escolhido, setEscolhido] = useState(0)

  const sugestoes = busca
    ? pessoas
        .filter((p) => p.ativo)
        .filter((p) => simples(p.nome).split(' ').some((parte) => parte.startsWith(simples(busca.termo))) || simples(p.nome).startsWith(simples(busca.termo)))
        // Eu apareço por último (mencionar a si mesmo não avisa ninguém).
        .sort((a, b) => (a.id === perfil?.id ? 1 : b.id === perfil?.id ? -1 : a.nome.localeCompare(b.nome)))
        .slice(0, 6)
    : []

  function olharCursor(texto: string, cursor: number) {
    const antes = texto.slice(0, cursor)
    const m = /(^|\s)@([\p{L}\p{N}]*)$/u.exec(antes)
    if (m) {
      setBusca({ termo: m[2], inicio: cursor - m[2].length - 1 })
      setEscolhido(0)
    } else setBusca(null)
  }

  function escolher(p: Profile) {
    if (!busca) return
    const el = ref.current
    const cursor = el?.selectionStart ?? valor.length
    const novo = valor.slice(0, busca.inicio) + '@' + p.nome + ' ' + valor.slice(cursor)
    aoMudar(novo)
    setBusca(null)
    const pos = busca.inicio + p.nome.length + 2
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(pos, pos)
    })
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        value={valor}
        onChange={(e) => {
          aoMudar(e.target.value)
          olharCursor(e.target.value, e.target.selectionStart)
        }}
        onBlur={() => setTimeout(() => setBusca(null), 150)}
        onKeyDown={(e) => {
          if (busca && e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            return setBusca(null)
          }
          if (sugestoes.length) {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              return setEscolhido((escolhido + 1) % sugestoes.length)
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              return setEscolhido((escolhido - 1 + sugestoes.length) % sugestoes.length)
            }
            if ((e.key === 'Enter' && !e.metaKey && !e.ctrlKey) || e.key === 'Tab') {
              e.preventDefault()
              return escolher(sugestoes[escolhido])
            }
            if (e.key === 'Escape') {
              e.preventDefault()
              return setBusca(null)
            }
          }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) aoEnviar(e)
        }}
        rows={3}
        placeholder={placeholder}
        className="w-full resize-none rounded-md border border-borda bg-fundo px-3 py-2 outline-none select-text placeholder:text-apagado focus:border-destaque/70"
      />
      {busca && (
        <div className="absolute top-full left-0 z-30 mt-1 w-full overflow-hidden rounded-lg border border-borda bg-elevado p-1 shadow-2xl">
          {sugestoes.length === 0 && <div className="px-2 py-1.5 text-[12px] text-apagado">Ninguém da equipe com esse nome.</div>}
          {sugestoes.map((p, i) => (
            <button
              type="button"
              key={p.id}
              onMouseDown={(e) => {
                e.preventDefault()
                escolher(p)
              }}
              onMouseEnter={() => setEscolhido(i)}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left ${i === escolhido ? 'bg-destaque/20 text-texto' : 'text-suave'}`}
            >
              <Avatar nome={p.nome} foto={p.foto} tamanho={18} />
              <span className="min-w-0 flex-1 truncate">{p.nome}</span>
              {p.id === perfil?.id && <span className="text-[11px] text-apagado">você</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Menções recebidas (Meu trabalho e contador do menu)
// ---------------------------------------------------------------------
export type Mencao = {
  id: string
  projeto_id: string
  autor_id: string | null
  texto: string
  criado_em: string
  projeto: { nome: string; cliente: { nome: string } | null } | null
}

const lerLidas = (): string[] => JSON.parse(localStorage.getItem(CHAVE_LIDAS) ?? '[]')

/** Menções a mim nos últimos 60 dias que ainda não marquei como vistas (neste Mac). */
export function useMencoes() {
  const { perfil } = useSessao()
  const eu = perfil!.id
  const [lidas, setLidas] = useState<string[]>(lerLidas)
  const { dados } = useConsulta<Mencao[]>(
    () =>
      supabase
        .from('atividades')
        .select('id,projeto_id,autor_id,texto,criado_em,projeto:projetos(nome,cliente:clientes(nome))')
        .eq('tipo', 'comentario')
        .filter('dados->mencoes', 'cs', JSON.stringify([eu]))
        .gte('criado_em', new Date(Date.now() - DIAS_MENCOES * 86_400_000).toISOString())
        .order('criado_em', { ascending: false }),
    [eu],
    ['atividades']
  )

  // Mantém o contador do menu e o Meu trabalho iguais.
  useEffect(() => {
    const aoMudar = () => setLidas(lerLidas())
    window.addEventListener(EVENTO_LIDAS, aoMudar)
    return () => window.removeEventListener(EVENTO_LIDAS, aoMudar)
  }, [])

  const guardar = (ids: string[]) => {
    // Guarda só as que ainda existem, para a lista não crescer para sempre.
    const atuais = new Set((dados ?? []).map((m) => m.id))
    const lista = [...new Set(ids)].filter((id) => atuais.has(id))
    localStorage.setItem(CHAVE_LIDAS, JSON.stringify(lista))
    window.dispatchEvent(new Event(EVENTO_LIDAS))
  }

  const naoLidas = (dados ?? []).filter((m) => !lidas.includes(m.id))
  return {
    naoLidas,
    marcarLida: (id: string) => guardar([...lidas, id]),
    marcarTodas: () => guardar([...lidas, ...naoLidas.map((m) => m.id)])
  }
}
