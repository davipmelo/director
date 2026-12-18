// Lista de projetos à esquerda da página do projeto: busca, filtros, ordenação,
// sempre agrupada por status e com largura ajustável arrastando a borda.
// Quanto mais larga, mais informação cada linha mostra.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { STATUS_PROJETO, dataLocal, type StatusProjeto } from '@director/core'
import { escrever, preCarregarProjeto, useEquipe } from './dados'
import { useSincronizacao } from './sincronizacao'
import { useProjetos, type ProjetoLista } from './Projetos'
import { BotaoFiltros, passaNosFiltros, type Avisos } from './Filtros'
import { useNavegacao } from './navegacao'
import { Avatar, BARRA_STATUS, COR_STATUS, OpcaoRodape, PilulaTipo, SeloPrazo, Seletor } from './ui'
import { secao } from './movimento'
import { useMenuContexto } from './menuContexto'
import { useHistorico } from './historico'
import { useSessao } from './Sessao'
import { supabase } from './supabase'


export type Ordem = 'prazo' | 'nome' | 'cliente' | 'gravacao' | 'recentes'
const ORDENS: { id: Ordem; nome: string }[] = [
  { id: 'prazo', nome: 'Prazo' },
  { id: 'nome', nome: 'Nome' },
  { id: 'cliente', nome: 'Cliente' },
  { id: 'gravacao', nome: 'Gravação' },
  { id: 'recentes', nome: 'Mais recentes' }
]

// Sentido de cada critério: o "normal" é o mais útil no dia a dia; dá para inverter no menu.
// Datas: gravação e "mais recentes" começam pelo mais novo; prazo começa pelo mais próximo.
const SENTIDOS: Record<Ordem, [normal: string, inverso: string]> = {
  prazo: ['Mais próximo primeiro', 'Mais distante primeiro'],
  nome: ['A → Z', 'Z → A'],
  cliente: ['A → Z', 'Z → A'],
  gravacao: ['Mais recente primeiro', 'Mais antigo primeiro'],
  recentes: ['Mais recente primeiro', 'Mais antigo primeiro']
}
const NATURAL: Record<Ordem, 1 | -1> = { prazo: 1, nome: 1, cliente: 1, gravacao: -1, recentes: -1 }

function ordenar(lista: ProjetoLista[], ordem: Ordem, inverso: boolean): ProjetoLista[] {
  const dir = NATURAL[ordem] * (inverso ? -1 : 1)
  const nome = (a: ProjetoLista, b: ProjetoLista) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })
  // Sem valor (sem prazo, sem data, sem cliente) fica sempre no fim, nos dois sentidos.
  const comparar = (a: string | null | undefined, b: string | null | undefined) =>
    !a && !b ? 0 : !a ? 1 : !b ? -1 : dir * a.localeCompare(b, 'pt-BR', { numeric: true })
  return [...lista].sort((a, b) => {
    switch (ordem) {
      case 'prazo':
        return comparar(a.prazo, b.prazo) || nome(a, b)
      case 'nome':
        return dir * nome(a, b)
      case 'cliente':
        return comparar(a.cliente?.nome, b.cliente?.nome) || nome(a, b)
      case 'gravacao':
        return comparar(a.gravacao_inicio, b.gravacao_inicio) || nome(a, b)
      case 'recentes':
        return comparar(a.criado_em, b.criado_em)
    }
  })
}

function lerLocal<T>(chave: string, padrao: T): T {
  try {
    const v = localStorage.getItem(chave)
    return v ? (JSON.parse(v) as T) : padrao
  } catch {
    return padrao
  }
}
function useGuardado<T>(chave: string, padrao: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => lerLocal(chave, padrao))
  useEffect(() => localStorage.setItem(chave, JSON.stringify(v)), [chave, v])
  return [v, setV]
}

/**
 * Estado da lista (busca, filtros, ordem, grupos). Fica no Centro porque ele também precisa
 * saber a ordem dos projetos visíveis (para ↑ ↓ e para abrir o primeiro).
 */
export function useEstadoLista(projetosDaFonte: ProjetoLista[], avisos: Avisos) {
  const [texto, setTexto] = useState('')
  // Os filtros ficam na navegação: outras páginas abrem "Projetos" já com um filtro ligado.
  const { filtros, setFiltros } = useNavegacao()
  const [ordem, setOrdem] = useGuardado<Ordem>('director:lista-ordem', 'prazo')
  // Critérios invertidos (o sentido fica lembrado para cada critério).
  const [invertidos, setInvertidos] = useGuardado<Ordem[]>('director:lista-invertidos', [])
  const inverso = invertidos.includes(ordem)
  const [recolhidos, setRecolhidos] = useGuardado<StatusProjeto[]>('director:lista-recolhidos', ['arquivado', 'cancelado'])

  const filtrada = useMemo(() => {
    const termo = texto.trim().toLowerCase()
    return ordenar(
      projetosDaFonte
        .filter((p) => !termo || `${p.nome} ${p.cliente?.nome ?? ''}`.toLowerCase().includes(termo))
        .filter((p) => passaNosFiltros(p, filtros, avisos)),
      ordem,
      inverso
    )
  }, [projetosDaFonte, texto, filtros, ordem, inverso, avisos])

  const grupos = useMemo(
    () =>
      STATUS_PROJETO.map((s) => ({ status: s.id, nome: s.nome, itens: filtrada.filter((p) => p.status === s.id) })).filter(
        (g) => g.itens.length > 0
      ),
    [filtrada]
  )
  // Ordem em que os projetos aparecem na tela (sem os grupos recolhidos).
  const visiveis = grupos.filter((g) => !recolhidos.includes(g.status)).flatMap((g) => g.itens)

  return {
    texto,
    setTexto,
    filtros,
    setFiltros,
    ordem,
    setOrdem,
    inverso,
    setInverso: (v: boolean) => setInvertidos(v ? [...invertidos.filter((o) => o !== ordem), ordem] : invertidos.filter((o) => o !== ordem)),
    recolhidos,
    alternarGrupo: (s: StatusProjeto) => setRecolhidos(recolhidos.includes(s) ? recolhidos.filter((x) => x !== s) : [...recolhidos, s]),
    filtrada,
    grupos,
    visiveis
  }
}
export type EstadoLista = ReturnType<typeof useEstadoLista>

// ---------------------------------------------------------------------
// Coluna com largura ajustável (arraste a borda da direita)
// ---------------------------------------------------------------------
export function ColunaAjustavel({
  chave,
  padrao,
  min,
  max,
  fundo = 'bg-fundo',
  children
}: {
  chave: string
  padrao: number
  min: number
  max: number
  /** Cor de fundo da coluna (classe do Tailwind). */
  fundo?: string
  children: (largura: number) => ReactNode
}) {
  const [largura, setLargura] = useGuardado(chave, padrao)
  const [arrastando, setArrastando] = useState(false)
  const inicio = useRef({ x: 0, l: 0 })
  useEffect(() => {
    if (!arrastando) return
    const mover = (e: PointerEvent) => setLargura(Math.round(Math.min(max, Math.max(min, inicio.current.l + e.clientX - inicio.current.x))))
    const soltar = () => setArrastando(false)
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    document.body.style.cursor = 'col-resize'
    return () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      document.body.style.cursor = ''
    }
  }, [arrastando, min, max, setLargura])
  return (
    <div className={`relative flex shrink-0 flex-col border-r border-borda ${fundo}`} style={{ width: largura }}>
      {children(largura)}
      <div
        onPointerDown={(e) => {
          inicio.current = { x: e.clientX, l: largura }
          setArrastando(true)
        }}
        onDoubleClick={() => setLargura(padrao)}
        title="Arraste para ajustar a largura (duplo clique volta ao padrão)"
        className={`absolute top-0 -right-1 bottom-0 z-10 w-2 cursor-col-resize transition-colors ${arrastando ? 'bg-destaque/40' : 'hover:bg-destaque/25'}`}
      />
    </div>
  )
}

// ---------------------------------------------------------------------
// A lista
// ---------------------------------------------------------------------
export function ListaProjetos({
  estado,
  projetosDaFonte,
  selecionado,
  aoSelecionar
}: {
  estado: EstadoLista
  projetosDaFonte: ProjetoLista[]
  selecionado: string | null
  aoSelecionar: (id: string) => void
}) {
  const { projetos } = useProjetos()
  const busca = useRef<HTMLInputElement>(null)

  // ⌘F põe o cursor na busca.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        busca.current?.focus()
        busca.current?.select()
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  // Mantém o projeto aberto à vista quando ele muda (↑ ↓).
  useEffect(() => {
    if (selecionado) document.querySelector(`[data-item="${selecionado}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selecionado])

  return (
    <ColunaAjustavel chave="director:lista-largura" padrao={340} min={300} max={640}>
      {(largura) => (
        <>
          <div className="flex shrink-0 flex-col gap-2 border-b border-borda p-2.5">
            <input
              ref={busca}
              value={estado.texto}
              onChange={(e) => estado.setTexto(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && (estado.setTexto(''), (e.target as HTMLInputElement).blur())}
              placeholder="Buscar projeto ou cliente…  ⌘F"
              spellCheck={false}
              className="w-full rounded-md border border-borda bg-painel px-2.5 py-1 outline-none select-text placeholder:text-apagado focus:border-destaque/70"
            />
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <BotaoFiltros filtros={estado.filtros} aoMudar={estado.setFiltros} projetos={projetosDaFonte} />
              </div>
              <Seletor<Ordem>
                valor={estado.ordem}
                opcoes={ORDENS.map((o) => (o.id === estado.ordem && estado.inverso ? { ...o, nome: o.id === 'nome' || o.id === 'cliente' ? `${o.nome} (Z → A)` : `${o.nome} · ${SENTIDOS[o.id][1].replace(' primeiro', '').toLowerCase()}` } : o))}
                aoMudar={(v) => v && estado.setOrdem(v)}
                icone={<IconeOrdem />}
                titulo="Ordenar por"
                alinhar="direita"
                className="h-[30px] max-w-44 shrink-0 text-[12px]"
                rodape={(fechar) =>
                  SENTIDOS[estado.ordem].map((rotulo, i) => (
                    <OpcaoRodape
                      key={rotulo}
                      marcada={estado.inverso === (i === 1)}
                      aoClicar={() => {
                        estado.setInverso(i === 1)
                        fechar()
                      }}
                    >
                      {rotulo}
                    </OpcaoRodape>
                  ))
                }
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pb-3">
            {projetos && estado.filtrada.length === 0 && (
              <div className="px-4 py-8 text-center text-[12px] text-apagado">
                {estado.texto || Object.values(estado.filtros).some(Boolean) ? 'Nenhum projeto com essa busca ou esses filtros.' : 'Nenhum projeto aqui.'}
              </div>
            )}
            {!projetos && <div className="px-4 py-8 text-center text-[12px] text-apagado">Carregando…</div>}
            {estado.grupos.map((g, i) => {
                  const aberto = !estado.recolhidos.includes(g.status)
                  return (
                    // Cada status é um bloco: linha separando do anterior e cabeçalho com a cor do status.
                    <div key={g.status} className={`pb-1.5 ${i > 0 ? 'mt-1.5 border-t border-borda' : ''}`}>
                      <button
                        onClick={() => estado.alternarGrupo(g.status)}
                        className="group/grupo sticky top-0 z-[1] flex w-full items-center gap-2 bg-fundo/95 px-3 pt-2.5 pb-2 text-left backdrop-blur"
                      >
                        <span
                          className={`flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[12px] font-semibold no-underline ${COR_STATUS[g.status].replace('line-through', '')}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${BARRA_STATUS[g.status]}`} />
                          {g.nome}
                        </span>
                        <span className="text-[12px] text-apagado tabular-nums">{g.itens.length}</span>
                        <span className="flex-1" />
                        <span className={`text-apagado transition-transform duration-200 group-hover/grupo:text-texto ${aberto ? 'rotate-90' : ''}`}>›</span>
                      </button>
                      <AnimatePresence initial={false}>
                        {aberto && (
                          <motion.div
                            {...secao}
                            className="overflow-hidden"
                          >
                            {g.itens.map((p) => (
                              <Item key={p.id} p={p} largura={largura} sel={p.id === selecionado} aoClicar={() => aoSelecionar(p.id)} />
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )
                })}
          </div>
        </>
      )}
    </ColunaAjustavel>
  )
}

function Item({
  p,
  largura,
  sel,
  aoClicar
}: {
  p: ProjetoLista
  largura: number
  sel: boolean
  aoClicar: () => void
}) {
  const { porId } = useEquipe()
  const s = useSincronizacao()
  const abrirMenu = useMenuContexto()
  const h = useHistorico()
  const { perfil } = useSessao()
  const n = useNavegacao()
  const copiaConectada = p.copiasP.map((c) => ({ c, v: s.volumeDoDisco(c.disco_id) })).find((x) => x.v)
  const menu = (e: React.MouseEvent) =>
    abrirMenu(e, [
      { rotulo: 'Abrir', aoClicar: aoClicar },
      copiaConectada && {
        rotulo: 'Mostrar pasta no Finder',
        aoClicar: () => window.director.discos.mostrarNoFinder(copiaConectada.v!.caminho, copiaConectada.c.caminho_relativo)
      },
      'separador',
      {
        rotulo: 'Mudar status',
        submenu: STATUS_PROJETO.map((st) => ({
          rotulo: st.nome,
          marcado: p.status === st.id,
          aoClicar: () => p.status !== st.id && h.editar('projetos', p.id, { status: st.id }, `“${p.nome}”: status ${st.nome}`)
        }))
      },
      perfil?.papel === 'admin' && 'separador',
      perfil?.papel === 'admin' && {
        rotulo: 'Excluir projeto…',
        perigo: true,
        aoClicar: async () => {
          if (!confirm(`Excluir "${p.nome}" para sempre, com etapas, entregas e mural?\n\nPara só tirar da lista, mude o status para Arquivado ou Cancelado.`)) return
          const falha = await escrever(supabase.from('projetos').delete().eq('id', p.id))
          if (falha) alert(falha)
          else if (sel) n.abrir('')
        }
      }
    ])
  // A linha mostra sempre tudo: nome, cliente e REC, discos e pessoas.
  const media = true
  const grande = true
  const pessoas = [p.gestor_id, p.criativo_id].filter((x, i, a): x is string => !!x && a.indexOf(x) === i)
  const discos = [...new Set(p.copiasP.map((c) => c.disco_id))].map((id) => s.discos.find((d) => d.id === id)).filter((d) => !!d)
  return (
    <button
      data-item={p.id}
      onMouseEnter={() => preCarregarProjeto(p.id)}
      onClick={aoClicar}
      onContextMenu={menu}
      className={`relative mx-1.5 block w-[calc(100%-12px)] rounded-md py-2 pr-2.5 pl-4 text-left transition-colors ${sel ? '' : 'hover:bg-elevado/50'}`}
    >
      {sel && <span className="absolute inset-0 rounded-md bg-destaque/15" />}
      <span className={`absolute top-2 bottom-2 left-1.5 w-[3px] rounded-full ${BARRA_STATUS[p.status]}`} />
      <div className="relative flex items-center gap-2">
        <span className={`min-w-0 flex-1 truncate ${sel ? 'font-medium text-texto' : 'text-texto/90'}`} title={p.nome}>
          {p.nome}
        </span>
        {media && <SeloPrazo iso={p.prazo} vazio="" />}
      </div>
      <div className="relative mt-0.5 flex items-center gap-2 text-[11px] text-apagado">
        <span className="min-w-0 flex-1 truncate">
          {p.cliente?.nome}
          {grande && p.gravacao_inicio && ` · rec ${dataLocal(p.gravacao_inicio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`}
        </span>
        {media && p.etapas.length > 0 && (
          <span title="Etapas feitas" className="shrink-0 tabular-nums">
            {p.etapas.filter((e) => e.status === 'feito').length}/{p.etapas.length}
          </span>
        )}
      </div>
      {grande && (
        <div className="relative mt-1.5 flex min-w-0 items-center gap-1.5 overflow-hidden text-[11px]">
          {discos.length ? (
            discos.slice(0, largura >= 400 ? 3 : 2).map((d) => (
              <span key={d.id} className="flex shrink-0 items-center gap-1 rounded bg-elevado px-1 py-px text-suave">
                <PilulaTipo tipo={d.tipo} mini />
                {d.nome}
              </span>
            ))
          ) : (
            <span className="text-apagado">sem disco</span>
          )}
          <span className="flex-1" />
          <span className="flex shrink-0 -space-x-1.5">
            {pessoas.map((id) => {
              const x = porId.get(id)
              return x ? <Avatar key={id} nome={x.nome} foto={x.foto} tamanho={18} /> : null
            })}
          </span>
        </div>
      )}
    </button>
  )
}

function IconeOrdem() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 2.5v11M2 11l2.5 2.5L7 11M11.5 13.5v-11M9 5l2.5-2.5L14 5" />
    </svg>
  )
}
