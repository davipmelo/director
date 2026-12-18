// Barra da esquerda: por onde navegar (com a contagem ao lado) e, ocupando o resto,
// um resumo do dia que se atualiza sozinho. Cada linha do resumo leva ao lugar certo.
import { useEffect, useState, type ReactNode } from 'react'
import { STATUS_ATIVOS, dataLocal, diasAte, tamanhoLegivel } from '@director/core'
import { useSessao } from './Sessao'
import { useSincronizacao } from './sincronizacao'
import { TITULOS_ATENCAO, mesmaFonte, useNavegacao, type ChaveAtencao, type Fonte } from './navegacao'
import { useProjetos } from './Projetos'
import { useAlertas } from './Alertas'
import { useMencoes } from './Mencoes'
import { Avatar, BarraEspaco, PilulaTipo, SeloPrazo, quando } from './ui'
import { useEquipe } from './dados'
import { IconeDiscos, IconeEngrenagem, IconeInicio, IconeTodos } from './icones'
import { ColunaAjustavel } from './ListaProjetos'

export function Lateral() {
  const { perfil, sair } = useSessao()
  const n = useNavegacao()
  const s = useSincronizacao()
  const { projetos } = useProjetos()
  const mencoes = useMencoes()
  const ehMac = window.director.plataforma === 'darwin'
  const tecla = ehMac ? '⌘' : 'Ctrl '

  const lista = projetos ?? []
  const eu = perfil!.id

  // "Início": etapas e entregas abertas que estão comigo em projetos em andamento.
  const comigo = lista
    .filter((p) => !p.acervo && STATUS_ATIVOS.includes(p.status))
    .reduce(
      (t, p) =>
        t +
        p.etapas.filter((e) => e.responsavel_id === eu && e.status !== 'feito').length +
        p.entregas.filter((e) => e.responsavel_id === eu && e.status !== 'aprovada').length,
      0
    )

  const novosVolumes = s.volumes.filter(
    (v) => !s.ignorados.includes(v.uuid) && (!v.identificacao || !s.discos.some((d) => d.id === v.identificacao!.id))
  ).length
  const conectados = s.discos.filter((d) => s.volumeDoDisco(d.id)).length

  return (
    // Largura ajustável como a lista de projetos (arraste a borda; duplo clique volta ao padrão).
    <ColunaAjustavel chave="director:lateral-largura" padrao={224} min={200} max={420} fundo="bg-lateral">
      {() => (
    <>
      {/* Nome e versão, alinhados com os botões de fechar/maximizar da janela (e com folga deles). */}
      <div className={`arrastavel flex h-12 shrink-0 items-center gap-1.5 ${ehMac ? 'pl-[96px]' : 'pl-4'}`}>
        <span className="text-[14px] font-semibold tracking-tight">Director</span>
        <Versao />
      </div>

      {/* Data de hoje: primeiro item da barra */}
      <div className="shrink-0 px-[18px] pt-1 pb-1 text-[12px] font-medium text-suave first-letter:uppercase">
        {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
      </div>

      <nav className="flex shrink-0 flex-col gap-px px-2 pt-2 pb-3">
        <Item fonte={{ t: 'comigo' }} icone={<IconeInicio />} nome="Início" qtd={comigo}>
          {mencoes.naoLidas.length > 0 && (
            <span title="Menções a você no mural" className="rounded-full bg-destaque/20 px-1.5 text-[11px] font-medium text-destaque">
              @{mencoes.naoLidas.length}
            </span>
          )}
        </Item>
        <Item fonte={{ t: 'todos' }} icone={<IconeTodos />} nome="Projetos" qtd={projetos ? lista.filter((p) => !p.acervo).length : undefined} />
        <Item fonte={{ t: 'discos' }} icone={<IconeDiscos />} nome="Discos" qtd={s.discos.length}>
          {novosVolumes > 0 && <span className="rounded bg-sky-500/15 px-1 text-[10px] text-sky-300">novo</span>}
          {conectados > 0 && <span title={`${conectados} conectado(s) agora`} className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
        </Item>
      </nav>

      <ResumoDoDia />

      <div className="group flex shrink-0 items-center gap-2.5 border-t border-borda px-4 py-3">
        <Avatar nome={perfil!.nome} foto={perfil!.foto} tamanho={24} />
        <div className="min-w-0 flex-1 truncate">{perfil!.nome}</div>
        <button onClick={sair} className="text-[12px] text-apagado opacity-0 transition-opacity group-hover:opacity-100 hover:text-texto">
          Sair
        </button>
        <button
          onClick={() => n.setPrefsAbertas(true)}
          title={`Preferências (${tecla},)`}
          className="rounded-md p-1 text-apagado hover:bg-elevado hover:text-texto"
        >
          <IconeEngrenagem />
        </button>
      </div>
    </>
      )}
    </ColunaAjustavel>
  )

  function Item({ fonte, icone, nome, qtd, children }: { fonte: Fonte; icone: ReactNode; nome: string; qtd?: number; children?: ReactNode }) {
    const ativo = mesmaFonte(n.fonte, fonte)
    return (
      <button
        onClick={() => n.irPara(fonte)}
        className={`relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-[5px] text-left transition-colors ${
          ativo ? 'text-texto' : 'text-suave hover:bg-elevado/50 hover:text-texto'
        }`}
      >
        {/* O fundo do item escolhido desliza de um item para o outro, como no Finder. */}
        {ativo && <span className="absolute inset-0 rounded-md bg-elevado" />}
        <span className={`relative shrink-0 ${ativo ? 'text-texto' : 'text-apagado'}`}>{icone}</span>
        <span className="relative min-w-0 flex-1 truncate">{nome}</span>
        <span className="relative flex items-center gap-2">
          {children}
          {qtd !== undefined && <span className="text-[12px] tabular-nums text-apagado">{qtd}</span>}
        </span>
      </button>
    )
  }
}

// ---------------------------------------------------------------------
// Resumo do dia: entregas, gravações, discos e backup
// ---------------------------------------------------------------------
function ResumoDoDia() {
  const n = useNavegacao()
  const s = useSincronizacao()
  const a = useAlertas()
  const { projetos } = useProjetos()
  const lista = (projetos ?? []).filter((p) => p.status !== 'cancelado' && !p.acervo)

  // Próximas entregas (as atrasadas aparecem primeiro, por serem as mais antigas).
  const entregas = lista
    .flatMap((p) => p.entregas.filter((e) => e.status !== 'aprovada' && e.prazo).map((e) => ({ e, p })))
    .sort((x, y) => x.e.prazo!.localeCompare(y.e.prazo!))
  const atrasadas = entregas.filter((x) => diasAte(x.e.prazo!) < 0).length
  const proximas = entregas.slice(0, 5)

  // Gravações de hoje até daqui a 14 dias.
  const gravacoes = lista
    .filter((p) => p.gravacao_inicio && diasAte(p.gravacao_fim ?? p.gravacao_inicio) >= 0 && diasAte(p.gravacao_inicio) <= 14)
    .sort((x, y) => x.gravacao_inicio!.localeCompare(y.gravacao_inicio!))
    .slice(0, 4)

  // Discos: espaço livre por tipo.
  const espaco = (tipo: 'SSD' | 'HD') => {
    const ds = s.discos.filter((d) => d.status === 'ativo' && d.tipo === tipo && d.capacidade_bytes)
    return {
      nome: tipo === 'SSD' ? 'SSDs' : 'HDs',
      cap: ds.reduce((t, d) => t + (d.capacidade_bytes ?? 0), 0),
      livre: ds.reduce((t, d) => t + (d.livre_bytes ?? 0), 0),
      qtd: ds.length
    }
  }
  const espacos = [espaco('SSD'), espaco('HD')].filter((e) => e.qtd > 0)
  const discosAtivos = s.discos
    .filter((d) => d.status === 'ativo')
    .sort((x, y) => x.tipo.localeCompare(y.tipo) * -1 || x.nome.localeCompare(y.nome, 'pt-BR', { numeric: true }))
  const { porId } = useEquipe()
  // Discos agrupados (SSDs / HDs) ou um por um; fica guardado neste Mac.
  const [modoDiscos, setModoDiscos] = useState<'agrupado' | 'individual'>(
    () => (localStorage.getItem('director:lateral-discos') as 'agrupado' | 'individual') ?? 'agrupado'
  )
  useEffect(() => localStorage.setItem('director:lateral-discos', modoDiscos), [modoDiscos])

  // Backup: o que antes ficava no grupo "Atenção".
  const backup = (
    [
      { chave: 'semCopia', qtd: a.semCopia.length },
      { chave: 'semArquivo', qtd: a.semArquivo.length },
      { chave: 'divergentes', qtd: a.divergentes.length },
      { chave: 'copiaUnica', qtd: a.copiaUnica.length }
    ] as { chave: ChaveAtencao; qtd: number }[]
  ).filter((x) => x.qtd > 0)

  return (
    <div className="min-h-0 flex-1 overflow-y-auto border-t border-borda px-2">

      <Bloco
        titulo="Entregas"
        detalhe={atrasadas > 0 ? <span className="text-red-300">{atrasadas} atrasada{atrasadas > 1 ? 's' : ''}</span> : null}
        aoVerTudo={atrasadas > 0 ? () => n.abrirComFiltro({ aviso: 'atrasados' }) : undefined}
      >
        {proximas.length === 0 && <Vazio>Nenhuma entrega com prazo.</Vazio>}
        {proximas.map(({ e, p }) => (
          // Duas linhas: a entrega (o que precisa sair) em cima; o projeto e o cliente embaixo.
          <Linha key={e.id} aoClicar={() => n.abrirProjeto(p.id)} titulo={`${e.nome} · ${p.nome}${p.cliente ? ` · ${p.cliente.nome}` : ''}`}>
            <span className="flex min-w-0 flex-1 flex-col py-0.5">
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-texto">{e.nome}</span>
                <SeloPrazo iso={e.prazo} vazio="" />
              </span>
              <span className="truncate text-[11px] text-apagado">
                {p.nome}
                {p.cliente ? ` · ${p.cliente.nome}` : ''}
              </span>
            </span>
          </Linha>
        ))}
      </Bloco>

      {gravacoes.length > 0 && (
        <Bloco titulo="Gravações">
          {gravacoes.map((p) => (
            <Linha key={p.id} aoClicar={() => n.abrirProjeto(p.id)} titulo={p.nome}>
              <span className="min-w-0 flex-1 truncate">{p.nome}</span>
              <span className="shrink-0 text-[11px] text-apagado tabular-nums">{quandoGrava(p.gravacao_inicio!)}</span>
            </Linha>
          ))}
        </Bloco>
      )}

      {espacos.length > 0 && (
      <Bloco
        titulo="Discos"
        acao={
          <button
            onClick={() => setModoDiscos(modoDiscos === 'agrupado' ? 'individual' : 'agrupado')}
            title={modoDiscos === 'agrupado' ? 'Mostrar cada disco' : 'Juntar SSDs e HDs'}
            className="rounded px-1 text-apagado hover:bg-elevado hover:text-texto"
          >
            {modoDiscos === 'agrupado' ? 'um por um' : 'agrupar'}
          </button>
        }
      >
        {modoDiscos === 'individual' &&
          discosAtivos.map((d) => {
            const outro = s.comQuem(d.id)
            const comOutro = outro ? (porId.get(outro)?.nome.split(' ')[0] ?? 'outra pessoa') : null
            const conectado = !!s.volumeDoDisco(d.id) || !!comOutro
            const quem = d.ultimo_scan_por ? porId.get(d.ultimo_scan_por)?.nome.split(' ')[0] : null
            return (
              <button
                key={d.id}
                onClick={() => n.irParaDisco({ t: 'disco', id: d.id })}
                title={conectado ? `Conectado agora${comOutro ? ` com ${comOutro}` : ''}` : `Visto ${quando(d.ultimo_scan_em)}${quem ? ` com ${quem}` : ''}`}
                className="block w-full rounded-md px-2.5 py-1.5 text-left hover:bg-elevado/60"
              >
                <div className="mb-1 flex items-center gap-1.5 text-[12px]">
                  <PilulaTipo tipo={d.tipo} mini />
                  <span className="min-w-0 flex-1 truncate text-suave">{d.nome}</span>
                  {conectado ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  ) : (
                    <span className="flex shrink-0 items-center gap-0.5 text-[11px] text-apagado tabular-nums">
                      <IconeRelogio />
                      {vistoCurto(d.ultimo_scan_em)}
                    </span>
                  )}
                </div>
                <BarraEspaco capacidade={d.capacidade_bytes} livre={d.livre_bytes} className="h-1" />
              </button>
            )
          })}
        {modoDiscos === 'agrupado' && espacos.map((e) => (
          <button key={e.nome} onClick={() => n.navegar({ t: 'discos' })} className="block w-full rounded-md px-2.5 py-1.5 text-left hover:bg-elevado/60">
            <div className="mb-1 flex items-baseline text-[12px]">
              <span className="flex-1 text-suave">{e.nome}</span>
              <span className="text-[11px] text-apagado tabular-nums">{tamanhoLegivel(e.livre)} livres</span>
            </div>
            <BarraEspaco capacidade={e.cap} livre={e.livre} className="h-1" />
          </button>
        ))}
      </Bloco>
      )}

      {backup.length > 0 && (
        <Bloco titulo="Backup">
          {backup.map((x) => (
            <Linha key={x.chave} aoClicar={() => n.abrirComFiltro({ aviso: x.chave })}>
              <span className="min-w-0 flex-1 truncate">{TITULOS_ATENCAO[x.chave]}</span>
              <span className="shrink-0 text-[11px] text-apagado tabular-nums">{x.qtd}</span>
            </Linha>
          ))}
        </Bloco>
      )}
    </div>
  )
}

/** "hoje", "amanhã", "sex 12". */
function quandoGrava(iso: string): string {
  const dias = diasAte(iso)
  if (dias <= 0) return 'hoje'
  if (dias === 1) return 'amanhã'
  return dataLocal(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric' }).replace('.', '').replace(',', '')
}

function Bloco({
  titulo,
  detalhe,
  aoVerTudo,
  acao,
  children
}: {
  titulo: string
  detalhe?: ReactNode
  aoVerTudo?: () => void
  acao?: ReactNode
  children: ReactNode
}) {
  return (
    // Cada bloco separado por uma linha, como os botões de cima.
    <div className="-mx-2 border-borda px-2 pt-2.5 pb-3 not-first:border-t">
      <div className="flex items-center gap-2 px-2.5 pb-1 text-[11px]">
        <span className="font-semibold tracking-wide text-apagado uppercase">{titulo}</span>
        {detalhe}
        <span className="flex-1" />
        {acao}
        {aoVerTudo && (
          <button onClick={aoVerTudo} className="text-apagado hover:text-texto">
            ver ›
          </button>
        )}
      </div>
      <div className="flex flex-col">{children}</div>
    </div>
  )
}

function Linha({ aoClicar, titulo, children }: { aoClicar: () => void; titulo?: string; children: ReactNode }) {
  return (
    <button
      onClick={aoClicar}
      title={titulo}
      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1 text-left text-[12px] text-suave transition-colors hover:bg-elevado/60 hover:text-texto"
    >
      {children}
    </button>
  )
}

function Vazio({ children }: { children: ReactNode }) {
  return <div className="px-2.5 py-1 text-[12px] text-apagado">{children}</div>
}

/** Quando o disco foi lido pela última vez: hora se foi hoje, senão a data ("08/12"). */
function vistoCurto(iso: string | null): string {
  if (!iso) return 'nunca'
  const d = new Date(iso)
  const hoje = new Date()
  if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', ...(d.getFullYear() !== hoje.getFullYear() && { year: '2-digit' }) })
}

function IconeRelogio() {
  return (
    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
      <circle cx="8" cy="8" r="6.2" />
      <path d="M8 4.8V8l2.2 1.4" />
    </svg>
  )
}

/** Selinho com a versão do app, ao lado do nome "Director". */
function Versao() {
  const [versao, setVersao] = useState('')
  useEffect(() => {
    window.director.versao().then(setVersao)
  }, [])
  if (!versao) return null
  return (
    <span className="rounded border border-borda px-1 py-px text-[10px] leading-none text-apagado tabular-nums select-none">
      {versao}
    </span>
  )
}
