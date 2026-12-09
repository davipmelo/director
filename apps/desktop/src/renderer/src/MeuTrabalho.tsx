import {
  STATUS_ATIVOS,
  STATUS_ENTREGA,
  type Entrega,
  type Etapa,
  type StatusEntrega
} from '@director/core'
import { supabase } from './supabase'
import { useSessao } from './Sessao'
import { Botao, Mensagem, Pilula, Seletor, SeloPrazo, Secao, classeStatus, quando, situacaoPrazo } from './ui'
import { useState } from 'react'
import { descrever, useHistorico } from './historico'
import { TextoComMencoes, useMencoes } from './Mencoes'
import { useConsulta, useEquipe } from './dados'

type InfoProjeto = { projeto: { id: string; nome: string; status: string; cliente: { nome: string } | null } }
type EtapaComProjeto = Etapa & InfoProjeto
type EntregaComProjeto = Entrega & InfoProjeto

const SELECAO = '*, projeto:projetos!inner(id,nome,status,acervo,cliente:clientes(nome))'

/** Minhas etapas e entregas abertas, por prazo, e o que está sem dono. */
export function MeuTrabalho({ aoAbrirProjeto }: { aoAbrirProjeto: (id: string) => void }) {
  const { perfil } = useSessao()
  const eu = perfil!.id
  const h = useHistorico()
  const [erro, setErro] = useState<string | null>(null)
  const mencoes = useMencoes()
  const { porId } = useEquipe()

  const { dados: etapas, recarregar: recarregarEtapas } = useConsulta<EtapaComProjeto[]>(
    () =>
      supabase
        .from('etapas')
        .select(SELECAO)
        .neq('status', 'feito')
        .in('projeto.status', STATUS_ATIVOS)
        .eq('projeto.acervo', false)
        .or(`responsavel_id.eq.${eu},responsavel_id.is.null`)
        .order('ordem'),
    [eu],
    ['etapas', 'projetos']
  )
  const { dados: entregas, recarregar: recarregarEntregas } = useConsulta<EntregaComProjeto[]>(
    () =>
      supabase
        .from('entregas')
        .select(SELECAO)
        .neq('status', 'aprovada')
        .in('projeto.status', STATUS_ATIVOS)
        .eq('projeto.acervo', false)
        .or(`responsavel_id.eq.${eu},responsavel_id.is.null`)
        .order('prazo', { nullsFirst: false }),
    [eu],
    ['entregas', 'projetos']
  )

  async function salvar(tabela: 'etapas' | 'entregas', item: { id: string; nome: string }, campos: Record<string, unknown>) {
    setErro(await h.editar(tabela, item.id, campos, descrever(campos, item.nome)))
    if (tabela === 'etapas') recarregarEtapas()
    else recarregarEntregas()
  }

  if (!etapas || !entregas) return null

  const minhasEntregas = entregas.filter((e) => e.responsavel_id === eu)
  const minhasEtapas = etapas.filter((e) => e.responsavel_id === eu)
  const semDonoEntregas = entregas.filter((e) => !e.responsavel_id)
  const semDonoEtapas = etapas.filter((e) => !e.responsavel_id)
  const nadaMeu = minhasEntregas.length + minhasEtapas.length + mencoes.naoLidas.length === 0
  const atrasadas = minhasEntregas.filter((e) => situacaoPrazo(e.prazo) === 'atrasado').length
  const daSemana = minhasEntregas.filter((e) => situacaoPrazo(e.prazo) === 'semana').length

  const linhaProjeto = (x: InfoProjeto) => (
    <button onClick={() => aoAbrirProjeto(x.projeto.id)} className="truncate text-left text-[12px] text-apagado hover:text-texto">
      {x.projeto.cliente?.nome} · {x.projeto.nome}
    </button>
  )

  const linhaEntrega = (e: EntregaComProjeto, semDono: boolean) => (
    <Linha key={e.id}>
      <div className="min-w-0 flex-1">
        <div className="truncate">{e.nome}</div>
        {linhaProjeto(e)}
      </div>
      <span className="w-32 shrink-0 text-right">
        <SeloPrazo iso={e.prazo} vazio="sem prazo" />
      </span>
      {semDono ? (
        <Botao onClick={() => salvar('entregas', e, { responsavel_id: eu })}>Eu faço</Botao>
      ) : (
        <Seletor<StatusEntrega>
          valor={e.status}
          opcoes={STATUS_ENTREGA.map((s) => ({ id: s.id, nome: s.nome }))}
          aoMudar={(v) => v && salvar('entregas', e, { status: v })}
          className={`text-[12px] ${classeStatus(e.status)}`}
        />
      )}
    </Linha>
  )

  const linhaEtapa = (e: EtapaComProjeto, semDono: boolean) => (
    <Linha key={e.id}>
      <div className="min-w-0 flex-1">
        <div className="truncate">{e.nome}</div>
        {linhaProjeto(e)}
      </div>
      {e.status === 'fazendo' && <Pilula status="fazendo">Fazendo</Pilula>}
      {semDono ? (
        <Botao onClick={() => salvar('etapas', e, { responsavel_id: eu })}>Eu faço</Botao>
      ) : (
        <div className="flex gap-1">
          {e.status === 'a_fazer' && <Botao onClick={() => salvar('etapas', e, { status: 'fazendo' })}>Comecei</Botao>}
          <Botao onClick={() => salvar('etapas', e, { status: 'feito' })}>Feito ✓</Botao>
        </div>
      )}
    </Linha>
  )

  return (
    <div className="w-full">
      {erro && <div className="mb-4"><Mensagem tipo="erro">{erro}</Mensagem></div>}

      {(atrasadas > 0 || daSemana > 0) && (
        <div className="mb-6 flex flex-wrap items-center gap-2 text-[13px]">
          {atrasadas > 0 && (
            <span className="rounded-md bg-red-500/15 px-2.5 py-1 text-red-300">
              {atrasadas} {atrasadas === 1 ? 'entrega atrasada' : 'entregas atrasadas'}
            </span>
          )}
          {daSemana > 0 && (
            <span className="rounded-md bg-amber-500/15 px-2.5 py-1 text-amber-300">
              {daSemana} {daSemana === 1 ? 'vence' : 'vencem'} nos próximos 7 dias
            </span>
          )}
        </div>
      )}

      {nadaMeu && (
        <div className="mb-8 rounded-lg border border-borda bg-painel p-6 text-center text-suave">
          Nada com você agora.{semDonoEntregas.length + semDonoEtapas.length > 0 && ' Que tal pegar algo sem dono aí embaixo?'}
        </div>
      )}

      {mencoes.naoLidas.length > 0 && (
        <Secao
          titulo="Mencionaram você"
          detalhe={mencoes.naoLidas.length}
          className="mb-8"
          acoes={
            mencoes.naoLidas.length > 1 ? (
              <button onClick={mencoes.marcarTodas} className="text-[12px] text-suave hover:text-texto">
                Marcar todas como vistas
              </button>
            ) : undefined
          }
        >
          {mencoes.naoLidas.map((m) => (
            <Linha key={m.id}>
              <div className="min-w-0 flex-1">
                <div className="mb-0.5 text-[12px] text-apagado">
                  <span className="text-suave">{(m.autor_id && porId.get(m.autor_id)?.nome) || 'Alguém'}</span> em{' '}
                  <button onClick={() => aoAbrirProjeto(m.projeto_id)} className="hover:text-texto">
                    {m.projeto?.cliente?.nome} · {m.projeto?.nome}
                  </button>{' '}
                  · {quando(m.criado_em)}
                </div>
                <div className="line-clamp-3 whitespace-pre-wrap">
                  <TextoComMencoes texto={m.texto} />
                </div>
              </div>
              <Botao
                onClick={() => {
                  mencoes.marcarLida(m.id)
                  aoAbrirProjeto(m.projeto_id)
                }}
              >
                Abrir
              </Botao>
              <Botao onClick={() => mencoes.marcarLida(m.id)}>Ok, vi</Botao>
            </Linha>
          ))}
        </Secao>
      )}

      {minhasEntregas.length > 0 && (
        <Grupo titulo="Minhas entregas" contador={minhasEntregas.length} chave="minhas-entregas" aberta>
          {minhasEntregas.map((e) => linhaEntrega(e, false))}
        </Grupo>
      )}
      {minhasEtapas.length > 0 && (
        <Grupo titulo="Minhas etapas" contador={minhasEtapas.length} chave="minhas-etapas" aberta>
          {minhasEtapas.map((e) => linhaEtapa(e, false))}
        </Grupo>
      )}

      {semDonoEntregas.length + semDonoEtapas.length > 0 && (
        <Grupo titulo="Sem dono" contador={semDonoEntregas.length + semDonoEtapas.length} chave="sem-dono" aberta={false}>
          {semDonoEntregas.length > 0 && <Subtitulo nome="Entregas" qtd={semDonoEntregas.length} />}
          {semDonoEntregas.map((e) => linhaEntrega(e, true))}
          {semDonoEtapas.length > 0 && <Subtitulo nome="Etapas" qtd={semDonoEtapas.length} />}
          {semDonoEtapas.map((e) => linhaEtapa(e, true))}
        </Grupo>
      )}
    </div>
  )
}

/** Seção da tela Início que abre e fecha clicando no título. */
function Grupo({
  titulo,
  contador,
  chave,
  aberta,
  children
}: {
  titulo: string
  contador: number
  chave: string
  aberta: boolean
  children: React.ReactNode
}) {
  return (
    <Secao titulo={titulo} detalhe={contador} className="mb-8" retratil={{ chave, aberta }}>
      {children}
    </Secao>
  )
}

function Linha({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-3 px-4 py-2.5">{children}</div>
}

/** Divisória dentro de uma seção ("Entregas", "Etapas"). */
function Subtitulo({ nome, qtd }: { nome: string; qtd: number }) {
  return (
    <div className="flex items-center gap-2 bg-elevado/40 px-4 py-1.5 text-[11px] font-semibold tracking-wide text-apagado uppercase">
      {nome}
      <span className="font-normal tabular-nums">{qtd}</span>
    </div>
  )
}
