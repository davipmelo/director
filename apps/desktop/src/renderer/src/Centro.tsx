// O meio da janela, em formato lista + detalhe:
//   projetos → lista de projetos à esquerda e o projeto aberto à direita (sempre há um aberto)
//   discos   → lista de discos à esquerda e o disco aberto à direita
//   comigo   → tela Início: o seu trabalho e o resumo do dia (página própria)
// Trocar de tela ou de item vira a página: a nova entra pela direita, a antiga sai pela esquerda.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { TITULOS_ATENCAO, TITULOS_FONTE, useNavegacao } from './navegacao'
import type { Avisos } from './Filtros'
import { useAlertas } from './Alertas'
import { NovoProjeto, useProjetos } from './Projetos'
import { ListaProjetos, useEstadoLista } from './ListaProjetos'
import { Comigo } from './Resumo'
import { TelaDiscos } from './PaginaDiscos'
import { Botao, Mensagem, situacaoPrazo } from './ui'
import { ProjetoAberto } from './Projeto'
import { instantaneo, virarPagina } from './movimento'

/** Projetos de cada aviso, para o filtro "Aviso" da lista. */
export function useAvisos(): Avisos {
  const a = useAlertas()
  const { projetos } = useProjetos()
  return useMemo(
    () => ({
      atrasados: new Set(
        (projetos ?? []).filter((p) => situacaoPrazo(p.prazo) === 'atrasado' && p.status !== 'cancelado').map((p) => p.id)
      ),
      semArquivo: new Set(a.semArquivo.map((p) => p.id)),
      divergentes: new Set(a.divergentes.map((p) => p.id)),
      semCopia: new Set(a.semCopia.map((p) => p.id)),
      copiaUnica: new Set(a.copiaUnica.map((p) => p.id))
    }),
    [projetos, a.semArquivo, a.divergentes, a.semCopia, a.copiaUnica]
  )
}

type Tela = 'projetos' | 'comigo' | 'discos'

/** Tem alguma janela (modal, preferências) aberta por cima? Aí as teclas são dela. */
const temCamadaAberta = () => !!document.querySelector('[data-camada],[data-menu]')

/** Segurando ↑ ↓: as páginas trocam sem animação até soltar a tecla. */
function useCorrendo() {
  const [correndo, setCorrendo] = useState(false)
  useEffect(() => {
    const solta = () => setCorrendo(false)
    window.addEventListener('keyup', solta)
    return () => window.removeEventListener('keyup', solta)
  }, [])
  return [correndo, setCorrendo] as const
}

export function Centro({ faixas }: { faixas?: ReactNode }) {
  const n = useNavegacao()
  const { projetos, erro, recarregar } = useProjetos()
  // Projeto recém-criado: espera ele chegar na lista para abrir (senão abriria o primeiro da lista).
  const [aguardando, setAguardando] = useState<string | null>(null)
  const avisos = useAvisos()
  const [correndo, setCorrendo] = useCorrendo()

  const tela: Tela = n.fonte.t === 'comigo' ? 'comigo' : n.fonte.t === 'discos' ? 'discos' : 'projetos'

  // Projetos do acervo ficam de fora, a não ser quando um aviso está filtrando.
  const comAviso = !!n.filtros.aviso
  const daFonte = useMemo(() => (projetos ?? []).filter((p) => !p.acervo || comAviso), [projetos, comAviso])
  const lista = useEstadoLista(daFonte, avisos)

  // Sempre há um projeto aberto: se nenhum (ou se o aberto saiu da lista), abre o primeiro.
  const idsNaLista = useMemo(() => new Set(lista.filtrada.map((p) => p.id)), [lista.filtrada])
  useEffect(() => {
    if (tela !== 'projetos' || !projetos) return
    if (aguardando) {
      if (!idsNaLista.has(aguardando)) return // ainda não chegou
      const p = lista.filtrada.find((x) => x.id === aguardando)
      if (p && lista.recolhidos.includes(p.status)) lista.alternarGrupo(p.status)
      n.abrir(aguardando)
      const id = aguardando
      setAguardando(null)
      // Rola a lista até o projeto novo ficar no meio.
      setTimeout(() => document.querySelector(`[data-item="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350)
      return
    }
    if (n.projetoId && idsNaLista.has(n.projetoId)) return
    const primeiro = lista.visiveis[0] ?? lista.filtrada[0]
    if (primeiro) n.abrir(primeiro.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tela, projetos, idsNaLista, n.projetoId, aguardando])

  // Se o projeto novo não aparecer em alguns segundos (ex.: sem internet), para de esperar.
  useEffect(() => {
    if (!aguardando) return
    const t = setTimeout(() => setAguardando(null), 8000)
    return () => clearTimeout(t)
  }, [aguardando])

  // Atalhos: ⌘N novo projeto; ↑ ↓ pulam de projeto na lista; ESC volta para a página anterior.
  const ultimaTecla = useRef(0)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (n.prefsAbertas || n.criando || temCamadaAberta()) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        n.setCriando(true)
        return
      }
      const alvo = e.target as HTMLElement
      if (alvo.closest('input,textarea,select,[contenteditable=true]')) return
      if (e.key === 'Escape' && n.voltarPara) {
        e.preventDefault()
        n.voltar()
        return
      }
      if (tela === 'projetos' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        const v = lista.visiveis
        if (!v.length) return
        e.preventDefault()
        // Tecla segurada (ou apertada muito rápido): troca sem animação.
        const agora = performance.now()
        if (e.repeat || agora - ultimaTecla.current < 120) setCorrendo(true)
        ultimaTecla.current = agora
        const i = v.findIndex((p) => p.id === n.projetoId)
        const prox = e.key === 'ArrowDown' ? Math.min(v.length - 1, i + 1) : Math.max(0, i === -1 ? 0 : i - 1)
        n.abrir(v[prox].id)
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [lista.visiveis, n, tela, setCorrendo])

  const pagina = correndo ? instantaneo : virarPagina
  const contagem =
    tela === 'projetos' && projetos ? `${lista.filtrada.length} ${lista.filtrada.length === 1 ? 'projeto' : 'projetos'}` : null

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      {/* Barra de cima */}
      <div className="arrastavel flex h-12 shrink-0 items-center gap-3 border-b border-borda px-5">
        {n.voltarPara && (
          <button
            onClick={n.voltar}
            title="Voltar (esc)"
            className="nao-arrastavel -ml-1.5 flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[12px] text-suave hover:bg-elevado hover:text-texto"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 3 5 8l5 5" />
            </svg>
            {TITULOS_FONTE[n.voltarPara.t]}
          </button>
        )}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.h1 key={n.fonte.t} {...virarPagina} className="min-w-0 truncate text-[15px] font-semibold">
            {TITULOS_FONTE[n.fonte.t]}
          </motion.h1>
        </AnimatePresence>
        {contagem && <span className="shrink-0 text-[12px] text-apagado tabular-nums">{contagem}</span>}
        {tela === 'projetos' && n.filtros.aviso && (
          <span className="nao-arrastavel flex shrink-0 items-center gap-1 rounded-full bg-destaque/15 py-0.5 pr-1 pl-2.5 text-[12px] text-destaque">
            {TITULOS_ATENCAO[n.filtros.aviso]}
            <button
              onClick={() => n.setFiltros({ ...n.filtros, aviso: null })}
              title="Tirar este filtro"
              className="rounded-full px-1 hover:bg-destaque/20"
            >
              ✕
            </button>
          </span>
        )}
        <div className="flex-1" />
        <div className="nao-arrastavel flex shrink-0 items-center gap-2">
          <Botao principal onClick={() => n.setCriando(true)}>
            Novo projeto
          </Botao>
        </div>
      </div>

      {faixas}

      {erro && (
        <div className="p-5">
          <Mensagem tipo="erro">{erro}</Mensagem>
        </div>
      )}

      {/* Conteúdo */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          {tela === 'projetos' ? (
            <motion.div key="projetos" {...virarPagina} className="absolute inset-0 flex">
              <ListaProjetos estado={lista} projetosDaFonte={daFonte} selecionado={n.projetoId} aoSelecionar={n.abrir} />
              <div className="relative min-w-0 flex-1 overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  {n.projetoId && idsNaLista.has(n.projetoId) ? (
                    <motion.div key={n.projetoId} {...pagina} className="absolute inset-0">
                      <ProjetoAberto id={n.projetoId} aoFechar={() => n.abrir('')} />
                    </motion.div>
                  ) : (
                    projetos && (
                      <motion.div key="vazio" {...pagina} className="absolute inset-0 flex items-center justify-center p-12 text-center text-suave">
                        {daFonte.length ? 'Nenhum projeto com essa busca ou esses filtros.' : 'Nenhum projeto aqui.'}
                      </motion.div>
                    )
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          ) : tela === 'discos' ? (
            <motion.div key="discos" {...virarPagina} className="absolute inset-0">
              <TelaDiscos />
            </motion.div>
          ) : (
            <motion.div key="comigo" {...virarPagina} className="absolute inset-0 overflow-y-auto">
              <Comigo />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {n.criando && (
        <NovoProjeto
          aoFechar={() => n.setCriando(false)}
          aoCriar={(id) => {
            n.setCriando(false)
            lista.setTexto('')
            setAguardando(id)
            n.abrirProjeto(id)
            recarregar()
          }}
        />
      )}
    </div>
  )
}
