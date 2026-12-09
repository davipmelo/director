// O meio da janela, em formato lista + detalhe:
//   projetos → lista de projetos à esquerda e o projeto aberto à direita (sempre há um aberto)
//   discos   → lista de discos à esquerda e o disco aberto à direita
//   comigo   → o seu trabalho e o resumo do dia (página própria)
// Trocar de tela ou de item vira a página: a nova entra pela direita, a antiga sai pela esquerda.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { STATUS_ATIVOS } from '@director/core'
import { useEquipe } from './dados'
import { useNavegacao, type Fonte } from './navegacao'
import { useAlertas } from './Alertas'
import { NovoProjeto, useProjetos, type ProjetoLista } from './Projetos'
import { ListaProjetos, useEstadoLista } from './ListaProjetos'
import { Comigo } from './Resumo'
import { TelaDiscos } from './PaginaDiscos'
import { Botao, Mensagem, situacaoPrazo } from './ui'
import { ProjetoAberto } from './Projeto'
import { instantaneo, virarPagina } from './movimento'

/** Nome da fonte escolhida na barra da esquerda, para o título do meio. */
export function useTituloFonte(): (f: Fonte) => string {
  const { tipoPorId } = useEquipe()
  const { projetos } = useProjetos()
  return (f) => {
    switch (f.t) {
      case 'todos':
        return 'Todos os projetos'
      case 'andamento':
        return 'Em andamento'
      case 'entregues':
        return 'Entregues'
      case 'comigo':
        return 'Comigo'
      case 'atencao':
        return TITULOS_ATENCAO[f.chave]
      case 'cliente':
        return projetos?.find((p) => p.cliente_id === f.id)?.cliente?.nome ?? 'Cliente'
      case 'tipo':
        return tipoPorId.get(f.id)?.nome ?? 'Tipo'
      case 'discos':
        return 'Discos'
    }
  }
}

export const TITULOS_ATENCAO = {
  atrasados: 'Com entrega atrasada',
  semArquivo: 'Falta guardar no HD',
  divergentes: 'Cópias que não batem',
  semCopia: 'Sem pasta vinculada',
  copiaUnica: 'Cópia única'
}

/** Projetos que entram numa fonte da barra da esquerda. */
export function useFiltroFonte(): (f: Fonte, p: ProjetoLista) => boolean {
  const a = useAlertas()
  const ids = useMemo(
    () => ({
      semArquivo: new Set(a.semArquivo.map((p) => p.id)),
      divergentes: new Set(a.divergentes.map((p) => p.id)),
      semCopia: new Set(a.semCopia.map((p) => p.id)),
      copiaUnica: new Set(a.copiaUnica.map((p) => p.id))
    }),
    [a.semArquivo, a.divergentes, a.semCopia, a.copiaUnica]
  )
  return (f, p) => {
    switch (f.t) {
      case 'todos':
        return !p.acervo
      case 'andamento':
        return !p.acervo && STATUS_ATIVOS.includes(p.status)
      case 'entregues':
        return !p.acervo && p.status === 'entregue'
      case 'atencao':
        if (f.chave === 'atrasados') return situacaoPrazo(p.prazo) === 'atrasado' && p.status !== 'cancelado'
        return ids[f.chave].has(p.id)
      case 'cliente':
        return p.cliente_id === f.id
      case 'tipo':
        return p.tipos.includes(f.id)
      default:
        return false
    }
  }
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
  const { projetos, erro } = useProjetos()
  const titulo = useTituloFonte()
  const naFonte = useFiltroFonte()
  const [correndo, setCorrendo] = useCorrendo()

  const tela: Tela = n.fonte.t === 'comigo' ? 'comigo' : n.fonte.t === 'discos' ? 'discos' : 'projetos'

  const daFonte = useMemo(
    () => (projetos ?? []).filter((p) => naFonte(n.fonte, p)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projetos, JSON.stringify(n.fonte), naFonte]
  )
  const lista = useEstadoLista(daFonte)

  // Sempre há um projeto aberto: se nenhum (ou se o aberto saiu da lista), abre o primeiro.
  const idsNaLista = useMemo(() => new Set(lista.filtrada.map((p) => p.id)), [lista.filtrada])
  useEffect(() => {
    if (tela !== 'projetos' || !projetos) return
    if (n.projetoId && idsNaLista.has(n.projetoId)) return
    const primeiro = lista.visiveis[0] ?? lista.filtrada[0]
    if (primeiro) n.abrir(primeiro.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tela, projetos, idsNaLista, n.projetoId])

  // Atalhos: ⌘N novo projeto; ↑ ↓ pulam de projeto na lista.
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
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.h1 key={JSON.stringify(n.fonte)} {...virarPagina} className="min-w-0 truncate text-[15px] font-semibold">
            {titulo(n.fonte)}
          </motion.h1>
        </AnimatePresence>
        {contagem && <span className="shrink-0 text-[12px] text-apagado tabular-nums">{contagem}</span>}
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
            <motion.div key="discos" {...virarPagina} className="absolute inset-0 flex">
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
            n.abrirProjeto(id)
          }}
        />
      )}
    </div>
  )
}
