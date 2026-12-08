import {
  STATUS_ATIVOS,
  STATUS_ENTREGA,
  diasAte,
  textoPrazo,
  type Entrega,
  type Etapa,
  type StatusEntrega
} from '@director/core'
import { supabase } from './supabase'
import { escrever, useConsulta } from './dados'
import { useSessao } from './Sessao'
import { Botao, Mensagem, Pilula, Seletor, corPrazo } from './ui'
import { useState } from 'react'

type InfoProjeto = { projeto: { id: string; nome: string; status: string; cliente: { nome: string } | null } }
type EtapaComProjeto = Etapa & InfoProjeto
type EntregaComProjeto = Entrega & InfoProjeto

const SELECAO = '*, projeto:projetos!inner(id,nome,status,acervo,cliente:clientes(nome))'

/** Minhas etapas e entregas abertas, por prazo, e o que está sem dono. */
export function MeuTrabalho({ aoAbrirProjeto }: { aoAbrirProjeto: (id: string) => void }) {
  const { perfil } = useSessao()
  const eu = perfil!.id
  const [erro, setErro] = useState<string | null>(null)

  const { dados: etapas, recarregar: recarregarEtapas } = useConsulta<EtapaComProjeto[]>(
    () =>
      supabase
        .from('etapas')
        .select(SELECAO)
        .neq('status', 'feito')
        .in('projeto.status', STATUS_ATIVOS)
        .eq('projeto.acervo', false)
        .or(`responsavel_id.eq.${eu},and(responsavel_id.is.null,automatica.is.null)`)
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

  async function salvar(tabela: 'etapas' | 'entregas', id: string, campos: Record<string, unknown>) {
    setErro(await escrever(supabase.from(tabela).update(campos).eq('id', id)))
    if (tabela === 'etapas') recarregarEtapas()
    else recarregarEntregas()
  }

  if (!etapas || !entregas) return null

  const minhasEntregas = entregas.filter((e) => e.responsavel_id === eu)
  const minhasEtapas = etapas.filter((e) => e.responsavel_id === eu)
  const semDonoEntregas = entregas.filter((e) => !e.responsavel_id)
  const semDonoEtapas = etapas.filter((e) => !e.responsavel_id)
  const nadaMeu = minhasEntregas.length + minhasEtapas.length === 0

  const linhaProjeto = (x: InfoProjeto) => (
    <button onClick={() => aoAbrirProjeto(x.projeto.id)} className="truncate text-left text-[12px] text-apagado hover:text-texto">
      {x.projeto.cliente?.nome} · {x.projeto.nome}
    </button>
  )

  const linhaEntrega = (e: EntregaComProjeto, semDono: boolean) => (
    <Linha key={e.id}>
      <div className="min-w-0 flex-1">
        <div className="truncate">
          {e.nome}
          {e.formato && <span className="text-apagado"> · {e.formato}</span>}
        </div>
        {linhaProjeto(e)}
      </div>
      <span className={`w-28 text-right text-[12px] ${corPrazo(e.prazo ? diasAte(e.prazo) : null)}`}>
        {e.prazo ? textoPrazo(e.prazo) : 'sem prazo'}
      </span>
      {semDono ? (
        <Botao onClick={() => salvar('entregas', e.id, { responsavel_id: eu })}>Eu faço</Botao>
      ) : (
        <Seletor<StatusEntrega>
          valor={e.status}
          opcoes={STATUS_ENTREGA.map((s) => ({ id: s.id, nome: s.nome }))}
          aoMudar={(v) => v && salvar('entregas', e.id, { status: v })}
          className="text-[12px]"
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
        <Botao onClick={() => salvar('etapas', e.id, { responsavel_id: eu })}>Eu faço</Botao>
      ) : (
        <div className="flex gap-1">
          {e.status === 'a_fazer' && <Botao onClick={() => salvar('etapas', e.id, { status: 'fazendo' })}>Comecei</Botao>}
          <Botao onClick={() => salvar('etapas', e.id, { status: 'feito' })}>Feito ✓</Botao>
        </div>
      )}
    </Linha>
  )

  return (
    <div className="mx-auto w-full max-w-3xl p-8">
      {erro && <div className="mb-4"><Mensagem tipo="erro">{erro}</Mensagem></div>}

      {nadaMeu && (
        <div className="mb-8 rounded-lg border border-borda bg-painel p-6 text-center text-suave">
          Nada com você agora.{semDonoEntregas.length + semDonoEtapas.length > 0 && ' Que tal pegar algo sem dono aí embaixo?'}
        </div>
      )}

      {minhasEntregas.length > 0 && (
        <Grupo titulo="Minhas entregas" contador={minhasEntregas.length}>
          {minhasEntregas.map((e) => linhaEntrega(e, false))}
        </Grupo>
      )}
      {minhasEtapas.length > 0 && (
        <Grupo titulo="Minhas etapas" contador={minhasEtapas.length}>
          {minhasEtapas.map((e) => linhaEtapa(e, false))}
        </Grupo>
      )}

      {semDonoEntregas.length + semDonoEtapas.length > 0 && (
        <Grupo
          titulo="Sem dono"
          contador={semDonoEntregas.length + semDonoEtapas.length}
          dica="Ninguém pegou ainda. Clique em “Eu faço” no que for seu."
        >
          {semDonoEntregas.map((e) => linhaEntrega(e, true))}
          {semDonoEtapas.map((e) => linhaEtapa(e, true))}
        </Grupo>
      )}
    </div>
  )
}

function Grupo({
  titulo,
  contador,
  dica,
  children
}: {
  titulo: string
  contador: number
  dica?: string
  children: React.ReactNode
}) {
  return (
    <section className="mb-8">
      <div className="mb-2 flex items-baseline gap-2 px-1">
        <h2 className="font-medium">{titulo}</h2>
        <span className="text-apagado">{contador}</span>
        {dica && <span className="ml-2 text-[12px] text-apagado">{dica}</span>}
      </div>
      <div className="divide-y divide-borda/70 rounded-lg border border-borda bg-painel">{children}</div>
    </section>
  )
}

function Linha({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-3 px-4 py-2.5">{children}</div>
}
