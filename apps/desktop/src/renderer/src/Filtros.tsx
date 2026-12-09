// Botão "Filtros" da barra de cima: uma janelinha com todos os filtros
// e, ao lado, uma etiqueta para cada filtro ligado (clique no ✕ para tirar).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { STATUS_PROJETO, type StatusProjeto } from '@director/core'
import { useEquipe } from './dados'
import { useSincronizacao } from './sincronizacao'
import type { ProjetoLista } from './Projetos'
import { Seletor, situacaoPrazo } from './ui'
import { AnimatePresence, motion } from 'motion/react'
import { popover } from './movimento'
import { FILTROS_VAZIOS, TITULOS_ATENCAO, type Backup, type ChaveAtencao, type Filtros, type Prazo } from './navegacao'

export { FILTROS_VAZIOS, type Filtros }

/** Projetos de cada aviso (calculados em useAvisos, no Centro). */
export type Avisos = Record<ChaveAtencao, Set<string>>

const AVISOS = (Object.keys(TITULOS_ATENCAO) as ChaveAtencao[]).map((id) => ({ id, nome: TITULOS_ATENCAO[id] }))

const PRAZOS: { id: Prazo; nome: string }[] = [
  { id: 'atrasado', nome: 'Atrasados' },
  { id: 'semana', nome: 'Vencem em até 7 dias' },
  { id: 'sem', nome: 'Sem prazo' }
]
const BACKUPS: { id: Backup; nome: string; peso: number }[] = [
  { id: 'ok', nome: 'Em 2 discos ou mais', peso: 3 },
  { id: 'unica', nome: 'Cópia única', peso: 2 },
  { id: 'falta', nome: 'Falta guardar no HD', peso: 1 },
  { id: 'sem', nome: 'Sem cópia', peso: 0 }
]

export function passaNosFiltros(p: ProjetoLista, f: Filtros, avisos: Avisos): boolean {
  if (f.aviso && !avisos[f.aviso].has(p.id)) return false
  if (f.status && p.status !== f.status) return false
  if (f.cliente && p.cliente_id !== f.cliente) return false
  if (f.tipo && !p.tipos.includes(f.tipo)) return false
  if (f.disco && !p.copiasP.some((c) => c.disco_id === f.disco)) return false
  if (f.backup && p.backup.peso !== BACKUPS.find((b) => b.id === f.backup)!.peso) return false
  if (
    f.pessoa &&
    p.gestor_id !== f.pessoa &&
    p.criativo_id !== f.pessoa &&
    !p.etapas.some((e) => e.responsavel_id === f.pessoa) &&
    !p.entregas.some((e) => e.responsavel_id === f.pessoa)
  )
    return false
  if (f.prazo) {
    const sit = situacaoPrazo(p.prazo)
    if (f.prazo === 'sem' && p.prazo) return false
    if (f.prazo === 'atrasado' && sit !== 'atrasado') return false
    if (f.prazo === 'semana' && sit !== 'atrasado' && sit !== 'semana') return false
  }
  return true
}

export const quantosFiltros = (f: Filtros) => Object.values(f).filter(Boolean).length

export function BotaoFiltros({
  filtros,
  aoMudar,
  projetos
}: {
  filtros: Filtros
  aoMudar: (f: Filtros) => void
  projetos: ProjetoLista[]
}) {
  const { pessoas, tipos, porId, tipoPorId } = useEquipe()
  const s = useSincronizacao()
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) =>
      !ref.current?.contains(e.target as Node) && !(e.target as Element).closest?.('[data-menu]') && setAberto(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    window.addEventListener('mousedown', fora)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('mousedown', fora)
      window.removeEventListener('keydown', esc)
    }
  }, [aberto])

  const clientes = [...new Map(projetos.filter((p) => p.cliente).map((p) => [p.cliente_id, p.cliente!.nome])).entries()]
    .map(([id, nome]) => ({ id, nome }))
    .sort((x, y) => x.nome.localeCompare(y.nome))

  const mudar = <K extends keyof Filtros>(k: K, v: Filtros[K]) => aoMudar({ ...filtros, [k]: v })
  const qtd = quantosFiltros(filtros)

  return (
      <div ref={ref} className="relative shrink-0">
        <button
          onClick={() => setAberto(!aberto)}
          className={`flex h-[30px] items-center gap-1.5 rounded-md border px-2.5 ${
            qtd ? 'border-destaque text-texto ring-1 ring-destaque/40' : 'border-borda text-suave'
          } ${aberto ? 'bg-elevado' : 'hover:bg-elevado'}`}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
            <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
          </svg>
          Filtros
          {qtd > 0 && <span className="rounded-full bg-destaque/25 px-1.5 text-[11px] text-destaque">{qtd}</span>}
        </button>
        <AnimatePresence>
        {aberto && (
          <motion.div data-menu {...popover} style={{ transformOrigin: "top left" }} className="absolute top-full left-0 z-30 mt-1 w-80 rounded-lg border border-borda bg-elevado p-3 shadow-2xl">
            <div className="grid grid-cols-[72px_1fr] items-center gap-x-3 gap-y-2">
              <Linha nome="Status">
                <Seletor<StatusProjeto>
                  valor={filtros.status}
                  opcoes={STATUS_PROJETO.map((x) => ({ id: x.id, nome: x.nome }))}
                  aoMudar={(v) => mudar('status', v)}
                  vazio="Qualquer"
                  className="w-full"
                />
              </Linha>
              <Linha nome="Cliente">
                <Seletor valor={filtros.cliente} opcoes={clientes} aoMudar={(v) => mudar('cliente', v)} vazio="Qualquer" className="w-full" />
              </Linha>
              <Linha nome="Tipo">
                <Seletor
                  valor={filtros.tipo}
                  opcoes={tipos.map((t) => ({ id: t.id, nome: t.nome }))}
                  aoMudar={(v) => mudar('tipo', v)}
                  vazio="Qualquer"
                  className="w-full"
                />
              </Linha>
              <Linha nome="Pessoa">
                <Seletor
                  valor={filtros.pessoa}
                  opcoes={pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))}
                  aoMudar={(v) => mudar('pessoa', v)}
                  vazio="Qualquer"
                  className="w-full"
                />
              </Linha>
              <Linha nome="Prazo">
                <Seletor<Prazo> valor={filtros.prazo} opcoes={PRAZOS} aoMudar={(v) => mudar('prazo', v)} vazio="Qualquer" className="w-full" />
              </Linha>
              <Linha nome="Disco">
                <Seletor
                  valor={filtros.disco}
                  opcoes={s.discos.map((d) => ({ id: d.id, nome: d.nome }))}
                  aoMudar={(v) => mudar('disco', v)}
                  vazio="Qualquer"
                  className="w-full"
                />
              </Linha>
              <Linha nome="Aviso">
                <Seletor<ChaveAtencao> valor={filtros.aviso} opcoes={AVISOS} aoMudar={(v) => mudar('aviso', v)} vazio="Qualquer" className="w-full" />
              </Linha>
              <Linha nome="Backup">
                <Seletor<Backup> valor={filtros.backup} opcoes={BACKUPS} aoMudar={(v) => mudar('backup', v)} vazio="Qualquer" className="w-full" />
              </Linha>
            </div>
            <div className="mt-3 flex items-center border-t border-borda pt-2.5 text-[12px]">
              <span className="flex-1 text-apagado">“Pessoa” inclui gestor, criativo e quem tem etapa ou entrega.</span>
            </div>
            {qtd > 0 && (
              <button className="mt-2 text-[12px] text-suave hover:text-texto" onClick={() => aoMudar(FILTROS_VAZIOS)}>
                Limpar todos
              </button>
            )}
          </motion.div>
        )}
        </AnimatePresence>
      </div>
  )
}

function Linha({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <>
      <span className="text-suave">{nome}</span>
      {children}
    </>
  )
}
