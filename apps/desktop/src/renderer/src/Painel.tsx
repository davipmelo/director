// Painel da direita: detalhes do que está selecionado. Sem nada selecionado, um resumo do dia.
import type { ReactNode } from 'react'
import { STATUS_ATIVOS } from '@director/core'
import { supabase } from './supabase'
import { useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { useSincronizacao } from './sincronizacao'
import { useNavegacao } from './navegacao'
import { useProjetos } from './Projetos'
import { PainelProjeto } from './Projeto'
import { PainelDisco, PainelVolume } from './Discos'
import { discoEsquecido, useAlertas } from './Alertas'
import { TextoComMencoes, useMencoes } from './Mencoes'
import { Avatar, SeloPrazo, quando, situacaoPrazo } from './ui'
import { LIMITE_LIVRE } from '@director/core'

export function Painel() {
  const n = useNavegacao()
  if (!n.painelAberto) return null
  let conteudo: ReactNode
  if (n.projetoId) conteudo = <PainelProjeto key={n.projetoId} id={n.projetoId} aoFechar={() => n.selecionar(null)} />
  else if (n.fonte.t === 'disco') conteudo = <PainelDisco key={n.fonte.id} id={n.fonte.id} />
  else if (n.fonte.t === 'volume') conteudo = <PainelVolume caminho={n.fonte.caminho} />
  else conteudo = <Resumo />
  return (
    <aside className="flex w-[400px] shrink-0 flex-col border-l border-borda bg-lateral">
      <div className="arrastavel h-3 shrink-0" />
      <div className="min-h-0 flex-1 overflow-auto">{conteudo}</div>
    </aside>
  )
}

type Comentario = {
  id: string
  projeto_id: string
  autor_id: string | null
  texto: string
  criado_em: string
  projeto: { nome: string } | null
}

/** Resumo do dia: prazos, menções, comentários recentes e backups. */
function Resumo() {
  const { perfil } = useSessao()
  const { porId } = useEquipe()
  const n = useNavegacao()
  const s = useSincronizacao()
  const a = useAlertas()
  const { projetos } = useProjetos()
  const mencoes = useMencoes()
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

  const lista = projetos ?? []
  const emAndamento = lista.filter((p) => !p.acervo && STATUS_ATIVOS.includes(p.status))
  const prazos = lista
    .filter((p) => p.status !== 'cancelado')
    .flatMap((p) =>
      p.entregas
        .filter((e) => e.status !== 'aprovada' && e.prazo && situacaoPrazo(e.prazo) !== 'ok')
        .map((e) => ({ entrega: e, projeto: p }))
    )
    .sort((x, y) => (x.entrega.prazo ?? '').localeCompare(y.entrega.prazo ?? ''))
  const atrasadas = prazos.filter((x) => situacaoPrazo(x.entrega.prazo) === 'atrasado').length
  const discosAtencao = s.discos.filter(
    (d) => discoEsquecido(d) || (d.capacidade_bytes && d.livre_bytes !== null && d.livre_bytes / d.capacidade_bytes < LIMITE_LIVRE)
  )
  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="px-5 pt-3 pb-8">
      <div className="text-[12px] text-apagado first-letter:uppercase">{hoje}</div>
      <h2 className="mb-4 text-[18px] font-semibold">Olá, {perfil?.nome.split(' ')[0]}</h2>

      <div className="mb-6 grid grid-cols-3 gap-2">
        <Numero valor={emAndamento.length} rotulo="em andamento" aoClicar={() => n.irPara({ t: 'andamento' })} />
        <Numero
          valor={atrasadas}
          rotulo={atrasadas === 1 ? 'entrega atrasada' : 'entregas atrasadas'}
          cor={atrasadas ? 'text-red-300' : undefined}
          aoClicar={() => n.irPara({ t: 'atencao', chave: 'atrasados' })}
        />
        <Numero valor={prazos.length - atrasadas} rotulo="vencem em 7 dias" cor={prazos.length - atrasadas ? 'text-amber-300' : undefined} />
      </div>

      {mencoes.naoLidas.length > 0 && (
        <Bloco titulo="Mencionaram você" detalhe={mencoes.naoLidas.length}>
          {mencoes.naoLidas.slice(0, 4).map((m) => (
            <Linha key={m.id} aoClicar={() => { mencoes.marcarLida(m.id); n.selecionar(m.projeto_id) }}>
              <div className="mb-0.5 text-[11px] text-apagado">
                {(m.autor_id && porId.get(m.autor_id)?.nome) || 'Alguém'} em {m.projeto?.nome} · {quando(m.criado_em)}
              </div>
              <div className="line-clamp-2">
                <TextoComMencoes texto={m.texto} />
              </div>
            </Linha>
          ))}
        </Bloco>
      )}

      <Bloco titulo="Prazos" detalhe={prazos.length || undefined}>
        {prazos.length === 0 && <div className="px-3 py-2.5 text-suave">Nada atrasado nem vencendo nos próximos 7 dias.</div>}
        {prazos.slice(0, 8).map(({ entrega, projeto }) => (
          <Linha key={entrega.id} aoClicar={() => n.selecionar(projeto.id)}>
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
            <Linha key={c.id} aoClicar={() => n.selecionar(c.projeto_id)}>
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
          <Linha key={d.id} aoClicar={() => n.irPara({ t: 'disco', id: d.id })}>
            <Situacao
              qtd={1}
              texto={`${d.nome}: ${discoEsquecido(d) ? 'sem conectar há mais de 6 meses' : 'lotando'}`}
              semNumero
            />
          </Linha>
        ))}
      </Bloco>
    </div>
  )
}

function Numero({ valor, rotulo, cor, aoClicar }: { valor: number; rotulo: string; cor?: string; aoClicar?: () => void }) {
  return (
    <button
      onClick={aoClicar}
      disabled={!aoClicar}
      className="rounded-lg border border-borda bg-painel px-3 py-2 text-left enabled:hover:border-apagado/60"
    >
      <div className={`text-[20px] leading-tight font-semibold ${cor ?? ''}`}>{valor}</div>
      <div className="text-[11px] leading-tight text-apagado">{rotulo}</div>
    </button>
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
    <button onClick={aoClicar} className="block w-full px-3 py-2 text-left hover:bg-elevado/60">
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
