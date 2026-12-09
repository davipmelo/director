// Tela "Comigo": saudação e números do dia, o seu trabalho (Meu trabalho) e,
// ao lado, prazos, comentários recentes e a situação dos backups.
import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { LIMITE_LIVRE, STATUS_ATIVOS } from '@director/core'
import { supabase } from './supabase'
import { useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { useSincronizacao } from './sincronizacao'
import { useNavegacao } from './navegacao'
import { useProjetos } from './Projetos'
import { discoEsquecido, useAlertas } from './Alertas'
import { TextoComMencoes } from './Mencoes'
import { MeuTrabalho } from './MeuTrabalho'
import { Avatar, SeloPrazo, quando, situacaoPrazo } from './ui'
import { cascata } from './movimento'

type Comentario = {
  id: string
  projeto_id: string
  autor_id: string | null
  texto: string
  criado_em: string
  projeto: { nome: string } | null
}

export function Comigo() {
  const { perfil } = useSessao()
  const n = useNavegacao()
  const { projetos } = useProjetos()
  const lista = projetos ?? []
  const emAndamento = lista.filter((p) => !p.acervo && STATUS_ATIVOS.includes(p.status))
  const prazos = prazosProximos(lista)
  const atrasadas = prazos.filter((x) => situacaoPrazo(x.entrega.prazo) === 'atrasado').length
  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="@container">
      <motion.div
        variants={cascata.pai}
        initial="initial"
        animate="animate"
        className="mx-auto flex max-w-6xl flex-col gap-8 p-8 @4xl:flex-row @4xl:items-start"
      >
        <div className="min-w-0 flex-1">
          <motion.div variants={cascata.filho} className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-4">
            <div className="flex-1">
              <div className="text-[12px] text-apagado first-letter:uppercase">{hoje}</div>
              <h2 className="text-[22px] font-semibold tracking-tight">Olá, {perfil?.nome.split(' ')[0]}</h2>
            </div>
            <div className="flex gap-2">
              <Numero valor={emAndamento.length} rotulo="em andamento" aoClicar={() => n.irPara({ t: 'andamento' })} />
              <Numero
                valor={atrasadas}
                rotulo={atrasadas === 1 ? 'entrega atrasada' : 'entregas atrasadas'}
                cor={atrasadas ? 'text-red-300' : undefined}
                aoClicar={() => n.irPara({ t: 'atencao', chave: 'atrasados' })}
              />
              <Numero valor={prazos.length - atrasadas} rotulo="vencem em 7 dias" cor={prazos.length - atrasadas ? 'text-amber-300' : undefined} />
            </div>
          </motion.div>
          <motion.div variants={cascata.filho}>
            <MeuTrabalho aoAbrirProjeto={n.abrirProjeto} />
          </motion.div>
        </div>
        <motion.aside variants={cascata.filho} className="shrink-0 @4xl:sticky @4xl:top-8 @4xl:w-[340px]">
          <Hoje />
        </motion.aside>
      </motion.div>
    </div>
  )
}

function prazosProximos(lista: NonNullable<ReturnType<typeof useProjetos>['projetos']>) {
  return lista
    .filter((p) => p.status !== 'cancelado')
    .flatMap((p) =>
      p.entregas
        .filter((e) => e.status !== 'aprovada' && e.prazo && situacaoPrazo(e.prazo) !== 'ok')
        .map((e) => ({ entrega: e, projeto: p }))
    )
    .sort((x, y) => (x.entrega.prazo ?? '').localeCompare(y.entrega.prazo ?? ''))
}

/** Coluna da direita da tela Comigo: prazos, comentários recentes e backups. */
function Hoje() {
  const { porId } = useEquipe()
  const n = useNavegacao()
  const s = useSincronizacao()
  const a = useAlertas()
  const { projetos } = useProjetos()
  const { dados: comentarios, erro: erroComentarios } = useConsulta<Comentario[]>(
    () =>
      supabase
        .from('atividades')
        .select('id,projeto_id,autor_id,texto,criado_em,projeto:projetos(nome)')
        .eq('tipo', 'comentario')
        .order('criado_em', { ascending: false })
        .limit(6),
    [],
    ['atividades']
  )
  const prazos = prazosProximos(projetos ?? [])
  const discosAtencao = s.discos.filter(
    (d) => discoEsquecido(d) || (d.capacidade_bytes && d.livre_bytes !== null && d.livre_bytes / d.capacidade_bytes < LIMITE_LIVRE)
  )

  return (
    <>
      <Bloco titulo="Prazos" detalhe={prazos.length || undefined}>
        {prazos.length === 0 && <div className="px-3 py-2.5 text-suave">Nada atrasado nem vencendo nos próximos 7 dias.</div>}
        {prazos.slice(0, 8).map(({ entrega, projeto }) => (
          <Linha key={entrega.id} aoClicar={() => n.abrirProjeto(projeto.id)}>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate">{entrega.nome}</div>
                <div className="truncate text-[11px] text-apagado">
                  {projeto.cliente?.nome} · {projeto.nome}
                </div>
              </div>
              <SeloPrazo iso={entrega.prazo} />
            </div>
          </Linha>
        ))}
      </Bloco>

      <Bloco titulo="Comentários recentes">
        {erroComentarios && <div className="px-3 py-2.5 text-red-300">{erroComentarios}</div>}
        {!comentarios && !erroComentarios && <div className="px-3 py-2.5 text-apagado">Carregando…</div>}
        {comentarios && comentarios.length === 0 && <div className="px-3 py-2.5 text-suave">Ninguém comentou ainda.</div>}
        {(comentarios ?? []).map((c) => {
          const autor = c.autor_id ? porId.get(c.autor_id) : null
          return (
            <Linha key={c.id} aoClicar={() => n.abrirProjeto(c.projeto_id)}>
              <div className="flex gap-2">
                <Avatar nome={autor?.nome ?? '?'} foto={autor?.foto} tamanho={20} />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-apagado">
                    <span className="text-suave">{autor?.nome.split(' ')[0] ?? 'Alguém'}</span> em {c.projeto?.nome} · {quando(c.criado_em)}
                  </div>
                  <div className="line-clamp-2">
                    <TextoComMencoes texto={c.texto} />
                  </div>
                </div>
              </div>
            </Linha>
          )
        })}
      </Bloco>

      <Bloco titulo="Backups">
        <Linha aoClicar={() => n.irPara({ t: 'atencao', chave: 'semArquivo' })}>
          <Situacao qtd={a.semArquivo.length} texto="entregues sem cópia completa num HD" />
        </Linha>
        <Linha aoClicar={() => n.irPara({ t: 'atencao', chave: 'semCopia' })}>
          <Situacao qtd={a.semCopia.length} texto="em pós ou entregues sem pasta vinculada" />
        </Linha>
        {a.divergentes.length > 0 && (
          <Linha aoClicar={() => n.irPara({ t: 'atencao', chave: 'divergentes' })}>
            <Situacao qtd={a.divergentes.length} texto="com cópias que não batem" />
          </Linha>
        )}
        {discosAtencao.map((d) => (
          <Linha key={d.id} aoClicar={() => n.irParaDisco({ t: 'disco', id: d.id })}>
            <Situacao qtd={1} texto={`${d.nome}: ${discoEsquecido(d) ? 'sem conectar há mais de 6 meses' : 'lotando'}`} semNumero />
          </Linha>
        ))}
      </Bloco>
    </>
  )
}

function Numero({ valor, rotulo, cor, aoClicar }: { valor: number; rotulo: string; cor?: string; aoClicar?: () => void }) {
  return (
    <motion.button
      whileHover={aoClicar ? { y: -2 } : undefined}
      whileTap={aoClicar ? { scale: 0.97 } : undefined}
      onClick={aoClicar}
      disabled={!aoClicar}
      className="min-w-28 rounded-lg border border-borda bg-painel px-3 py-2 text-left enabled:hover:border-apagado/60"
    >
      <div className={`text-[20px] leading-tight font-semibold tabular-nums ${cor ?? ''}`}>{valor}</div>
      <div className="text-[11px] leading-tight text-apagado">{rotulo}</div>
    </motion.button>
  )
}

function Bloco({ titulo, detalhe, children }: { titulo: string; detalhe?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="mb-1.5 flex items-center gap-2 px-1 text-[11px] font-semibold tracking-wide text-apagado uppercase">
        {titulo}
        {detalhe !== undefined && <span className="font-normal">{detalhe}</span>}
      </h3>
      <div className="divide-y divide-borda/60 overflow-hidden rounded-lg border border-borda bg-painel">{children}</div>
    </section>
  )
}

function Linha({ children, aoClicar }: { children: ReactNode; aoClicar: () => void }) {
  return (
    <button onClick={aoClicar} className="block w-full px-3 py-2 text-left transition-colors hover:bg-elevado/60">
      {children}
    </button>
  )
}

function Situacao({ qtd, texto, semNumero }: { qtd: number; texto: string; semNumero?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`h-2 w-2 shrink-0 rounded-full ${qtd ? 'bg-amber-400' : 'bg-emerald-400'}`} />
      <span className={`flex-1 ${qtd ? '' : 'text-suave'}`}>
        {!semNumero && <b className="font-semibold">{qtd} </b>}
        {texto}
      </span>
    </div>
  )
}
