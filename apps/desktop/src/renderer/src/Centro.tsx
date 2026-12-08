// O meio da janela: sempre projetos (ou o seu trabalho, ou as pastas de um disco).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { STATUS_ATIVOS } from '@director/core'
import { useEquipe } from './dados'
import { useSincronizacao } from './sincronizacao'
import { useNavegacao, type Fonte, type Visao } from './navegacao'
import { useAlertas } from './Alertas'
import {
  COLUNAS,
  EscolherColunas,
  NovoProjeto,
  OPCOES_ORDEM,
  QuadroProjetos,
  TabelaProjetos,
  ordenar,
  useProjetos,
  type ColunaId,
  type Ordem,
  type ProjetoLista
} from './Projetos'
import { useNomesTipos } from './Tipos'
import { MeuTrabalho } from './MeuTrabalho'
import { PastasDoDisco } from './Discos'
import { BARRA_STATUS, Botao, Mensagem, Seletor, situacaoPrazo } from './ui'
import { IconeLista, IconePainel, IconeQuadro } from './icones'
import { BotaoFiltros, FILTROS_VAZIOS, passaNosFiltros, quantosFiltros, type Filtros } from './Filtros'
import { ProjetoAberto } from './Projeto'

function lerLocal<T>(chave: string, padrao: T): T {
  try {
    const v = localStorage.getItem(chave)
    return v ? (JSON.parse(v) as T) : padrao
  } catch {
    return padrao
  }
}

/** Nome da fonte escolhida na barra da esquerda, para o título do meio. */
export function useTituloFonte(): (f: Fonte) => string {
  const { tipoPorId } = useEquipe()
  const { projetos } = useProjetos()
  const s = useSincronizacao()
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
      case 'disco':
        return s.discos.find((d) => d.id === f.id)?.nome ?? 'Disco'
      case 'volume':
        return s.volumes.find((v) => v.caminho === f.caminho)?.nome ?? 'Disco novo'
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
      case 'disco':
        return p.copiasP.some((c) => c.disco_id === f.id)
      default:
        return false
    }
  }
}

export function Centro({ faixas }: { faixas?: ReactNode }) {
  const n = useNavegacao()
  const { projetos, erro } = useProjetos()
  const { porId } = useEquipe()
  const nomesTipos = useNomesTipos()
  const titulo = useTituloFonte()
  const naFonte = useFiltroFonte()
  const s = useSincronizacao()
  const busca = useRef<HTMLInputElement>(null)

  const [texto, setTexto] = useState('')
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS)
  const [colunas, setColunas] = useState<ColunaId[]>(() =>
    lerLocal('director:colunas-v2', COLUNAS.filter((c) => c.padrao).map((c) => c.id))
  )
  const [ordem, setOrdem] = useState<Ordem>(() => lerLocal('director:ordem-v2', { por: 'prazo', sobe: true }))
  useEffect(() => localStorage.setItem('director:colunas-v2', JSON.stringify(colunas)), [colunas])
  useEffect(() => localStorage.setItem('director:ordem-v2', JSON.stringify(ordem)), [ordem])

  const lista = useMemo(() => {
    const termo = texto.trim().toLowerCase()
    const filtrada = (projetos ?? [])
      .filter((p) => naFonte(n.fonte, p))
      .filter((p) => !termo || `${p.nome} ${p.cliente?.nome ?? ''}`.toLowerCase().includes(termo))
      .filter((p) => passaNosFiltros(p, filtros))
    return ordenar(filtrada, ordem, nomesTipos, (id) => (id ? porId.get(id)?.nome : '~') ?? '~')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projetos, n.fonte, texto, filtros, ordem, porId, nomesTipos])

  // Atalhos: ↑ ↓ trocam o projeto selecionado, Esc tira a seleção, ⌘F busca, ⌘N novo projeto.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (n.prefsAbertas || n.criando) return
      const alvo = e.target as HTMLElement
      const digitando = alvo.closest('input,textarea,select,[contenteditable=true]')
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        busca.current?.focus()
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        n.setCriando(true)
        return
      }
      if (digitando || n.fonte.t === 'comigo') return
      if (e.key === 'Escape') {
        if (n.foco) n.sairDoFoco()
        else n.selecionar(null)
      }
      if (e.key === 'Enter' && n.projetoId && !n.foco) {
        e.preventDefault()
        n.abrir(n.projetoId)
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!lista.length) return
        e.preventDefault()
        const i = lista.findIndex((p) => p.id === n.projetoId)
        const prox = e.key === 'ArrowDown' ? Math.min(lista.length - 1, i + 1) : Math.max(0, i === -1 ? 0 : i - 1)
        n.selecionar(lista[prox].id)
        document.querySelector(`[data-projeto="${lista[prox].id}"]`)?.scrollIntoView({ block: 'nearest' })
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [lista, n])

  const filtrosAtivos = quantosFiltros(filtros)
  const ehDisco = n.fonte.t === 'disco'
  const discoConectado = ehDisco && !!s.volumeDoDisco((n.fonte as { id: string }).id)
  const mostrandoPastas = ehDisco && n.abaDisco === 'pastas'
  const comigo = n.fonte.t === 'comigo'
  const volume = n.fonte.t === 'volume'

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      {/* Barra de cima */}
      <div className="arrastavel flex h-12 shrink-0 items-center gap-3 border-b border-borda px-5">
        {n.foco && (
          <button
            onClick={n.sairDoFoco}
            title={`Voltar para ${n.visao === 'quadro' ? 'o quadro' : 'a lista'} (Esc)`}
            className="nao-arrastavel -ml-2 flex items-center gap-1 rounded-md px-2 py-1 text-suave hover:bg-elevado hover:text-texto"
          >
            <span className="text-[16px] leading-none">‹</span> Voltar
          </button>
        )}
        <h1 className="min-w-0 truncate text-[15px] font-semibold">{titulo(n.fonte)}</h1>
        {!comigo && !volume && !mostrandoPastas && (
          <span className="shrink-0 text-[12px] text-apagado">{projetos ? `${lista.length} ${lista.length === 1 ? 'projeto' : 'projetos'}` : 'Carregando…'}</span>
        )}
        <div className="flex-1" />
        <div className="nao-arrastavel flex shrink-0 items-center gap-2">
          {ehDisco && (
            <Abas
              valor={n.abaDisco}
              opcoes={[
                ['projetos', 'Projetos'],
                ['pastas', 'Pastas', discoConectado ? 'Pastas que estão no disco agora' : 'Conecte o disco para ver as pastas dele']
              ]}
              aoMudar={(v) => n.setAbaDisco(v as 'projetos' | 'pastas')}
            />
          )}
          {!comigo && !volume && !mostrandoPastas && !n.foco && (
            <Abas
              valor={n.visao}
              opcoes={[
                ['quadro', <IconeQuadro key="q" />, 'Quadro por status'],
                ['lista', <IconeLista key="l" />, 'Lista']
              ]}
              aoMudar={(v) => n.setVisao(v as Visao)}
            />
          )}
          <Botao principal onClick={() => n.setCriando(true)}>
            Novo projeto
          </Botao>
          {!n.foco && <button
            onClick={() => n.setPainelAberto(!n.painelAberto)}
            title={n.painelAberto ? 'Esconder o painel da direita (⌘I)' : 'Mostrar o painel da direita (⌘I)'}
            className={`rounded-md p-1.5 ${n.painelAberto ? 'text-texto' : 'text-apagado'} hover:bg-elevado`}
          >
            <IconePainel />
          </button>}
        </div>
      </div>

      {faixas}

      {/* Busca e filtros */}
      {!comigo && !volume && !mostrandoPastas && !n.foco && (
        <div className="flex shrink-0 items-center gap-2 border-b border-borda px-5 py-2">
          <input
            ref={busca}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (setTexto(''), (e.target as HTMLInputElement).blur())}
            placeholder="Buscar…  ⌘F"
            spellCheck={false}
            className="w-44 shrink-0 rounded-md border border-borda bg-painel px-3 py-1 outline-none select-text placeholder:text-apagado focus:border-destaque/70"
          />
          <BotaoFiltros filtros={filtros} aoMudar={setFiltros} projetos={(projetos ?? []).filter((p) => naFonte(n.fonte, p))} />
          <div className="flex-1" />
          {n.visao === 'lista' && (
            <>
              <Seletor<Ordem['por']>
                valor={ordem.por}
                opcoes={OPCOES_ORDEM.map((o) => ({ id: o.id, nome: `↕ ${o.nome}` }))}
                aoMudar={(v) => v && setOrdem({ por: v, sobe: v !== 'criado' })}
                className="w-28 shrink-0"
              />
              <EscolherColunas colunas={colunas} aoMudar={setColunas} />
            </>
          )}
        </div>
      )}

      {erro && (
        <div className="p-5">
          <Mensagem tipo="erro">{erro}</Mensagem>
        </div>
      )}

      {/* Conteúdo */}
      <div className="min-h-0 flex-1 overflow-auto" onClick={(e) => e.target === e.currentTarget && n.selecionar(null)}>
        {n.foco && n.projetoId ? (
          <div className="flex h-full min-h-0">
            <ListaEstreita lista={lista} selecionado={n.projetoId} aoSelecionar={n.selecionar} />
            <div className="min-w-0 flex-1">
              <ProjetoAberto key={n.projetoId} id={n.projetoId} aoFechar={() => n.selecionar(null)} />
            </div>
          </div>
        ) : comigo ? (
          <MeuTrabalho aoAbrirProjeto={n.selecionar} />
        ) : volume ? (
          <div className="p-12 text-center text-suave">Este disco ainda não é conhecido pelo Director. Veja as opções no painel da direita.</div>
        ) : mostrandoPastas ? (
          <PastasDoDisco id={(n.fonte as { id: string }).id} />
        ) : projetos && lista.length === 0 ? (
          <div className="p-12 text-center text-suave">
            {texto || filtrosAtivos ? 'Nenhum projeto com essa busca ou esses filtros.' : 'Nenhum projeto aqui.'}
          </div>
        ) : n.visao === 'lista' ? (
          <TabelaProjetos
            lista={lista}
            colunas={colunas}
            ordem={ordem}
            aoOrdenar={(por) => setOrdem((o) => (o.por === por ? { por, sobe: !o.sobe } : { por, sobe: true }))}
            selecionado={n.projetoId}
            aoSelecionar={n.selecionar}
            aoAbrir={n.abrir}
          />
        ) : (
          <QuadroProjetos lista={lista} selecionado={n.projetoId} aoSelecionar={n.selecionar} aoAbrir={n.abrir} />
        )}
      </div>

      {n.criando && (
        <NovoProjeto
          aoFechar={() => n.setCriando(false)}
          aoCriar={(id) => {
            n.setCriando(false)
            n.abrir(id)
          }}
        />
      )}
    </div>
  )
}

/** Botões lado a lado (um escolhido). Cada opção: [valor, conteúdo, dica?]. */
function Abas({ valor, opcoes, aoMudar }: { valor: string; opcoes: [string, ReactNode, string?][]; aoMudar: (v: string) => void }) {
  return (
    <div className="flex rounded-md border border-borda p-0.5">
      {opcoes.map(([id, conteudo, dica]) => (
        <button
          key={id}
          title={dica}
          onClick={() => aoMudar(id)}
          className={`flex items-center rounded px-2 py-1 whitespace-nowrap ${valor === id ? 'bg-elevado text-texto' : 'text-apagado hover:text-texto'}`}
        >
          {conteudo}
        </button>
      ))}
    </div>
  )
}

/** No modo foco: os projetos numa coluna estreita, para pular de um para outro (↑ ↓). */
function ListaEstreita({
  lista,
  selecionado,
  aoSelecionar
}: {
  lista: ProjetoLista[]
  selecionado: string
  aoSelecionar: (id: string) => void
}) {
  // Garante que o projeto aberto apareça na coluna, mesmo se ela tiver rolado.
  useEffect(() => {
    document.querySelector(`[data-projeto="${selecionado}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selecionado])
  return (
    <div className="w-60 shrink-0 overflow-y-auto border-r border-borda bg-fundo py-1.5">
      {lista.map((p) => {
        const sel = p.id === selecionado
        return (
          <button
            key={p.id}
            data-projeto={p.id}
            onClick={() => aoSelecionar(p.id)}
            className={`relative mx-1.5 block w-[calc(100%-12px)] rounded-md py-1.5 pr-2 pl-4 text-left ${
              sel ? 'bg-destaque/15' : 'hover:bg-elevado/50'
            }`}
          >
            <span className={`absolute top-2 bottom-2 left-1.5 w-[3px] rounded-full ${BARRA_STATUS[p.status]}`} />
            <div className={`truncate ${sel ? 'font-medium text-texto' : 'text-suave'}`}>{p.nome}</div>
            <div className="truncate text-[11px] text-apagado">{p.cliente?.nome}</div>
          </button>
        )
      })}
    </div>
  )
}
