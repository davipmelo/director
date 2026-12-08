// Barra da esquerda: tudo por onde dá para navegar, sempre com a contagem ao lado.
import { useState, type ReactNode } from 'react'
import { STATUS_ATIVOS } from '@director/core'
import { useEquipe } from './dados'
import { useSessao } from './Sessao'
import { useSincronizacao } from './sincronizacao'
import { mesmaFonte, useNavegacao, type ChaveAtencao, type Fonte } from './navegacao'
import { useProjetos } from './Projetos'
import { discoEsquecido, useAlertas } from './Alertas'
import { useFiltroFonte, TITULOS_ATENCAO } from './Centro'
import { useMencoes } from './Mencoes'
import { Avatar, situacaoPrazo } from './ui'
import { LIMITE_LIVRE } from '@director/core'
import {
  IconeAlertas,
  IconeAndamento,
  IconeCliente,
  IconeDiscos,
  IconeEngrenagem,
  IconeEntregue,
  IconeMeuTrabalho,
  IconeSeta,
  IconeTipo,
  IconeTodos
} from './icones'
import type { Atualizacao } from './Atualizacao'
import { BotaoVerificar } from './Atualizacao'

function lerAbertos(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem('director:lateral-grupos') ?? '{}')
  } catch {
    return {}
  }
}

export function Lateral({ atualizacao, versao }: { atualizacao: Atualizacao; versao: string }) {
  const { perfil, sair } = useSessao()
  const { tipos } = useEquipe()
  const n = useNavegacao()
  const s = useSincronizacao()
  const a = useAlertas()
  const { projetos } = useProjetos()
  const naFonte = useFiltroFonte()
  const mencoes = useMencoes()
  const ehMac = window.director.plataforma === 'darwin'
  const tecla = ehMac ? '⌘' : 'Ctrl '
  const [abertos, setAbertos] = useState<Record<string, boolean>>(lerAbertos)
  const alternar = (g: string) => {
    const novo = { ...abertos, [g]: !(abertos[g] ?? true) }
    setAbertos(novo)
    localStorage.setItem('director:lateral-grupos', JSON.stringify(novo))
  }
  const aberto = (g: string) => abertos[g] ?? true

  const lista = projetos ?? []
  const conta = (f: Fonte) => (projetos ? lista.filter((p) => naFonte(f, p)).length : undefined)
  const eu = perfil!.id

  // "Comigo": etapas e entregas abertas que estão comigo em projetos em andamento.
  const comigo = lista
    .filter((p) => !p.acervo && STATUS_ATIVOS.includes(p.status))
    .reduce(
      (t, p) =>
        t +
        p.etapas.filter((e) => e.responsavel_id === eu && e.status !== 'feito').length +
        p.entregas.filter((e) => e.responsavel_id === eu && e.status !== 'aprovada').length,
      0
    )

  const atrasados = lista.filter((p) => p.status !== 'cancelado' && situacaoPrazo(p.prazo) === 'atrasado').length
  const atencao: { chave: ChaveAtencao; qtd: number; forte: boolean }[] = [
    { chave: 'atrasados', qtd: atrasados, forte: true },
    { chave: 'semArquivo', qtd: a.semArquivo.length, forte: true },
    { chave: 'divergentes', qtd: a.divergentes.length, forte: true },
    { chave: 'semCopia', qtd: a.semCopia.length, forte: true },
    { chave: 'copiaUnica', qtd: a.copiaUnica.length, forte: false }
  ]
  const totalAtencao = atencao.filter((x) => x.forte).reduce((t, x) => t + x.qtd, 0)

  // Clientes e tipos que têm projetos.
  const clientes = [...new Map(lista.filter((p) => p.cliente).map((p) => [p.cliente_id, p.cliente!.nome])).entries()]
    .map(([id, nome]) => ({ id, nome }))
    .sort((x, y) => x.nome.localeCompare(y.nome))
  const novosVolumes = s.volumes.filter(
    (v) => !s.ignorados.includes(v.uuid) && (!v.identificacao || !s.discos.some((d) => d.id === v.identificacao!.id))
  )

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-borda bg-lateral">
      <div className={`arrastavel flex h-12 shrink-0 items-end pb-2 ${ehMac ? 'pl-[84px]' : 'pl-4'}`}>
        <span className="text-[14px] font-semibold tracking-tight">Director</span>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pt-2 pb-4">
        <Grupo titulo="Projetos">
          <Item fonte={{ t: 'todos' }} icone={<IconeTodos />} nome="Todos" qtd={conta({ t: 'todos' })} atalho={`${tecla}1`} />
          <Item fonte={{ t: 'andamento' }} icone={<IconeAndamento />} nome="Em andamento" qtd={conta({ t: 'andamento' })} atalho={`${tecla}2`} />
          <Item fonte={{ t: 'comigo' }} icone={<IconeMeuTrabalho />} nome="Comigo" qtd={comigo} atalho={`${tecla}3`}>
            {mencoes.naoLidas.length > 0 && (
              <span title="Menções a você no mural" className="rounded-full bg-destaque/20 px-1.5 text-[11px] font-medium text-destaque">
                @{mencoes.naoLidas.length}
              </span>
            )}
          </Item>
          <Item fonte={{ t: 'entregues' }} icone={<IconeEntregue />} nome="Entregues" qtd={conta({ t: 'entregues' })} atalho={`${tecla}4`} />
        </Grupo>

        {atencao.some((x) => x.qtd > 0) && (
          <Grupo
            titulo="Atenção"
            detalhe={totalAtencao > 0 ? <span className="rounded-full bg-red-500/20 px-1.5 text-[10px] text-red-300">{totalAtencao}</span> : null}
            aberto={aberto('atencao')}
            aoAlternar={() => alternar('atencao')}
          >
            {atencao
              .filter((x) => x.qtd > 0)
              .map((x) => (
                <Item
                  key={x.chave}
                  fonte={{ t: 'atencao', chave: x.chave }}
                  icone={<IconeAlertas className={x.forte ? 'text-orange-300' : ''} />}
                  nome={TITULOS_ATENCAO[x.chave]}
                  qtd={x.qtd}
                />
              ))}
          </Grupo>
        )}

        <Grupo titulo="Discos" aberto={aberto('discos')} aoAlternar={() => alternar('discos')}>
          {s.discos.map((d) => {
            const conectado = !!s.volumeDoDisco(d.id)
            const lotando = d.capacidade_bytes && d.livre_bytes !== null && d.livre_bytes / d.capacidade_bytes < LIMITE_LIVRE
            const esquecido = discoEsquecido(d)
            const novas = conectado ? s.pastasNovas(d.id).length : 0
            return (
              <Item
                key={d.id}
                fonte={{ t: 'disco', id: d.id }}
                icone={<IconeDiscos className={lotando ? 'text-red-300' : esquecido ? 'text-amber-300' : ''} />}
                nome={d.nome}
                qtd={new Set(s.copias.filter((c) => c.disco_id === d.id && c.presente).map((c) => c.projeto_id)).size}
                apagado={d.status !== 'ativo'}
                dica={lotando ? 'Lotando' : esquecido ? 'Sem conectar há mais de 6 meses' : conectado ? 'Conectado agora' : undefined}
              >
                {novas > 0 && <span title={`${novas} pastas novas parecem projeto`} className="h-1.5 w-1.5 rounded-full bg-sky-400" />}
                {conectado && <span title="Conectado agora" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
              </Item>
            )
          })}
          {novosVolumes.map((v) => (
            <Item
              key={v.caminho}
              fonte={{ t: 'volume', caminho: v.caminho }}
              icone={<IconeDiscos className="text-sky-300" />}
              nome={v.nome}
              dica="Conectado, mas o Director ainda não conhece"
            >
              <span className="rounded bg-sky-500/15 px-1 text-[10px] text-sky-300">novo</span>
            </Item>
          ))}
          {s.discos.length === 0 && novosVolumes.length === 0 && (
            <div className="px-2.5 py-1 text-[12px] text-apagado">Conecte um HD ou SSD da produtora.</div>
          )}
        </Grupo>

        {clientes.length > 0 && (
          <Grupo titulo="Clientes" aberto={aberto('clientes')} aoAlternar={() => alternar('clientes')}>
            {clientes.map((c) => (
              <Item key={c.id} fonte={{ t: 'cliente', id: c.id }} icone={<IconeCliente />} nome={c.nome} qtd={conta({ t: 'cliente', id: c.id })} />
            ))}
          </Grupo>
        )}

        {tipos.length > 0 && (
          <Grupo titulo="Tipos" aberto={aberto('tipos')} aoAlternar={() => alternar('tipos')}>
            {tipos.map((t) => (
              <Item key={t.id} fonte={{ t: 'tipo', id: t.id }} icone={<IconeTipo />} nome={t.nome} qtd={conta({ t: 'tipo', id: t.id })} />
            ))}
          </Grupo>
        )}
      </nav>

      <div className="flex shrink-0 flex-col gap-0.5 border-t border-borda p-2">
        <div className="group flex items-center gap-2.5 rounded-md px-2.5 py-1.5">
          <Avatar nome={perfil!.nome} foto={perfil!.foto} tamanho={22} />
          <div className="min-w-0 flex-1 truncate">{perfil!.nome}</div>
          <button onClick={sair} className="text-[12px] text-apagado opacity-0 group-hover:opacity-100 hover:text-texto">
            Sair
          </button>
          <button onClick={() => n.setPrefsAbertas(true)} title={`Preferências (${tecla},)`} className="rounded p-1 text-apagado hover:bg-elevado hover:text-texto">
            <IconeEngrenagem />
          </button>
        </div>
        <BotaoVerificar atualizacao={atualizacao} />
        <div className="px-2.5 pb-0.5 text-[11px] text-apagado">Versão {versao}</div>
      </div>
    </aside>
  )

  function Item({
    fonte,
    icone,
    nome,
    qtd,
    atalho,
    apagado,
    dica,
    children
  }: {
    fonte: Fonte
    icone: ReactNode
    nome: string
    qtd?: number
    atalho?: string
    apagado?: boolean
    dica?: string
    children?: ReactNode
  }) {
    const ativo = mesmaFonte(n.fonte, fonte)
    return (
      <button
        onClick={() => n.irPara(fonte)}
        title={dica}
        className={`group flex w-full items-center gap-2.5 rounded-md px-2.5 py-[5px] text-left ${
          ativo ? 'bg-elevado text-texto' : 'text-suave hover:bg-elevado/50 hover:text-texto'
        } ${apagado ? 'opacity-50' : ''}`}
      >
        <span className={`shrink-0 ${ativo ? 'text-texto' : 'text-apagado'}`}>{icone}</span>
        <span className="min-w-0 flex-1 truncate">{nome}</span>
        {children}
        {atalho && <span className="hidden text-[11px] text-apagado group-hover:inline">{atalho}</span>}
        {qtd !== undefined && <span className={`text-[12px] tabular-nums text-apagado ${atalho ? 'group-hover:hidden' : ''}`}>{qtd}</span>}
      </button>
    )
  }
}

function Grupo({
  titulo,
  detalhe,
  aberto = true,
  aoAlternar,
  children
}: {
  titulo: string
  detalhe?: ReactNode
  aberto?: boolean
  aoAlternar?: () => void
  children: ReactNode
}) {
  return (
    <div className="mb-3">
      <button
        onClick={aoAlternar}
        disabled={!aoAlternar}
        className="group flex w-full items-center gap-1.5 px-2.5 pt-1 pb-1 text-left text-[11px] font-semibold tracking-wide text-apagado uppercase"
      >
        <span className="flex-1">{titulo}</span>
        {detalhe}
        {aoAlternar && (
          <span className={`opacity-0 transition group-hover:opacity-100 ${aberto ? 'rotate-90' : ''}`}>
            <IconeSeta />
          </span>
        )}
      </button>
      {aberto && <div className="flex flex-col gap-px">{children}</div>}
    </div>
  )
}
