// Projetos: dados compartilhados por toda a janela, peças pequenas (etapas, discos) e o formulário de novo projeto.
import { createContext, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  STATUS_PROJETO,
  STATUS_ETAPA,
  nomeDePasta,
  prazoDoProjeto,
  dataLocal,
  type Cliente,
  type Copia,
  type Entrega,
  type Etapa,
  type Modelo,
  type Projeto,
  type StatusProjeto
} from '@director/core'
import { supabase } from './supabase'
import { useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { useSincronizacao } from './sincronizacao'
import { descrever, useHistorico } from './historico'
import { EscolherTipos } from './Tipos'
import { criarEtapasDoModelo } from './Modelos'
import { Botao, CampoSugestoes, Mensagem, Modal, PilulaTipo, Seletor } from './ui'

export type ProjetoBruto = Projeto & {
  cliente: { nome: string } | null
  entregas: Pick<Entrega, 'id' | 'nome' | 'prazo' | 'status' | 'responsavel_id'>[]
  etapas: Pick<Etapa, 'id' | 'nome' | 'status' | 'ordem' | 'responsavel_id'>[]
}
export type ProjetoLista = ProjetoBruto & { prazo: string | null; copiasP: Copia[]; backup: Backup }

export const nomeStatus = (s: StatusProjeto) => STATUS_PROJETO.find((x) => x.id === s)?.nome ?? s

// ---------------------------------------------------------------------
// Dados: todos os projetos, carregados uma vez e usados pela janela toda
// ---------------------------------------------------------------------
type DadosProjetos = { projetos: ProjetoLista[] | null; erro: string | null; recarregar: () => void }
const ContextoProjetos = createContext<DadosProjetos>({ projetos: null, erro: null, recarregar: () => {} })

export function ProvedorProjetos({ children }: { children: ReactNode }) {
  const s = useSincronizacao()
  const { dados, erro, recarregar } = useConsulta<ProjetoBruto[]>(
    () =>
      supabase
        .from('projetos')
        .select(
          '*, cliente:clientes(nome), entregas(id,nome,prazo,status,responsavel_id), etapas(id,nome,status,ordem,responsavel_id)'
        ),
    [],
    ['projetos', 'clientes', 'entregas', 'etapas']
  )
  const projetos = useMemo(() => {
    if (!dados) return null
    const copiasDe = new Map<string, Copia[]>()
    for (const c of s.copias) copiasDe.set(c.projeto_id, [...(copiasDe.get(c.projeto_id) ?? []), c])
    return dados.map((p) => {
      const cs = copiasDe.get(p.id) ?? []
      return {
        ...p,
        etapas: [...p.etapas].sort((a, b) => a.ordem - b.ordem),
        prazo: prazoDoProjeto(p.entregas as Entrega[]),
        copiasP: cs.filter((c) => c.presente),
        backup: situacaoBackup(p, cs)
      }
    })
  }, [dados, s.copias])
  return <ContextoProjetos.Provider value={{ projetos, erro, recarregar }}>{children}</ContextoProjetos.Provider>
}

export const useProjetos = () => useContext(ContextoProjetos)

// ---------------------------------------------------------------------
// Situação do backup
// ---------------------------------------------------------------------
export type Backup = { texto: string; cor: string; peso: number; dica: string }

function situacaoBackup(p: Projeto, copias: Copia[]): Backup {
  const presentes = copias.filter((c) => c.presente)
  const discos = new Set(presentes.map((c) => c.disco_id)).size
  const temArquivo = presentes.some((c) => c.papel === 'arquivo' && c.estado === 'completo')
  if (discos === 0) return { texto: 'Sem cópia', cor: 'text-apagado', peso: 0, dica: 'Nenhum disco tem este projeto.' }
  if (['entregue', 'arquivado'].includes(p.status) && !temArquivo)
    return {
      texto: 'Falta guardar no HD',
      cor: 'text-orange-300',
      peso: 1,
      dica: 'Projeto entregue, mas ainda sem uma cópia completa num HD de arquivamento.'
    }
  if (discos === 1) return { texto: 'Cópia única', cor: 'text-amber-300', peso: 2, dica: 'Está em um disco só: se ele falhar, o projeto se perde.' }
  return { texto: `${discos} cópias`, cor: 'text-emerald-300', peso: 3, dica: `Está em ${discos} discos.` }
}

// ---------------------------------------------------------------------
// Etapas em quadradinhos (o "bater o olho" do Monday)
// ---------------------------------------------------------------------
const COR_ETAPA = {
  feito: 'bg-emerald-400',
  fazendo: 'bg-amber-400',
  a_fazer: 'bg-elevado ring-1 ring-inset ring-apagado/40'
}
const nomeEtapa = (s: string) => STATUS_ETAPA.find((x) => x.id === s)?.nome ?? s

export function QuadradosEtapas({ etapas, contagem = true }: { etapas: ProjetoLista['etapas']; contagem?: boolean }) {
  if (!etapas.length) return <span className="text-[12px] text-apagado">sem etapas</span>
  const feitas = etapas.filter((e) => e.status === 'feito').length
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="flex flex-wrap gap-[3px]">
        {etapas.map((e) => (
          <span key={e.id} title={`${e.nome}: ${nomeEtapa(e.status)}`} className={`h-2.5 w-2.5 rounded-[3px] ${COR_ETAPA[e.status]}`} />
        ))}
      </span>
      {contagem && (
        <span className="shrink-0 text-[11px] text-apagado">
          {feitas}/{etapas.length}
        </span>
      )}
    </span>
  )
}

/** Discos onde o projeto está, em etiquetas pequenas. */
export function EtiquetasDiscos({ copias }: { copias: Copia[] }) {
  const s = useSincronizacao()
  if (!copias.length) return <span className="text-apagado">—</span>
  return (
    <span className="flex flex-wrap gap-1">
      {[...new Set(copias.map((x) => x.disco_id))].map((id) => {
        const d = s.discos.find((x) => x.id === id)
        return d ? (
          <span key={id} className="flex items-center gap-1 rounded bg-elevado px-1.5 py-0.5 text-[11px] whitespace-nowrap text-suave">
            <PilulaTipo tipo={d.tipo} mini />
            {d.nome}
          </span>
        ) : null
      })}
    </span>
  )
}

/** Formulário de novo projeto. */
export function NovoProjeto({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: (id: string) => void }) {
  const { perfil } = useSessao()
  const { pessoas, tipos: todosTipos } = useEquipe()
  const h = useHistorico()
  const ativos = pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))
  const { dados: clientes } = useConsulta<Cliente[]>(() => supabase.from('clientes').select('id,nome').order('nome'), [], ['clientes'])
  const { dados: modelos } = useConsulta<Modelo[]>(() => supabase.from('modelos').select('*').order('nome'), [], [])

  const [cliente, setCliente] = useState('')
  const [nome, setNome] = useState('')
  const [tipos, setTipos] = useState<string[]>([])
  // Começa com "Vídeo" marcado, se existir.
  useEffect(() => {
    const video = todosTipos.find((t) => t.nome.toLowerCase().startsWith('v'))
    if (video) setTipos((t) => (t.length ? t : [video.id]))
  }, [todosTipos])
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [gestor, setGestor] = useState<string | null>(perfil?.id ?? null)
  const [criativo, setCriativo] = useState<string | null>(null)
  const [modeloId, setModeloId] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [copiado, setCopiado] = useState(false)

  const pasta =
    inicio && cliente.trim() && nome.trim() ? nomeDePasta(dataLocal(inicio), cliente, nome) : null

  async function criar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    if (!cliente.trim() || !nome.trim()) return setErro('Preencha cliente e nome do projeto.')
    setSalvando(true)
    let projetoId: string | null = null
    const falha = await h.fazer(`projeto “${nome.trim()}” criado`, async (e) => {
      // Cliente: usa o existente (sem diferenciar maiúsculas) ou cria um novo.
      let clienteId = clientes?.find((c) => c.nome.toLowerCase() === cliente.trim().toLowerCase())?.id
      if (!clienteId) clienteId = (await e.criar<{ id: string }>('clientes', { nome: cliente.trim() }))[0].id
      const [novo] = await e.criar<{ id: string }>('projetos', {
        cliente_id: clienteId,
        nome: nome.trim(),
        tipos,
        gravacao_inicio: inicio || null,
        gravacao_fim: fim || null,
        gestor_id: gestor,
        criativo_id: criativo
      })
      projetoId = novo.id
      const modelo = modelos?.find((m) => m.id === modeloId)
      if (modelo) await criarEtapasDoModelo(e, novo.id, modelo, 0)
    })
    if (falha) {
      setErro(falha)
      setSalvando(false)
    } else if (projetoId) aoCriar(projetoId)
  }

  return (
    <Modal titulo="Novo projeto" aoFechar={aoFechar}>
      <form onSubmit={criar} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Rotulo texto="Cliente">
            <CampoSugestoes
              valor={cliente}
              aoMudar={setCliente}
              sugestoes={(clientes ?? []).map((c) => c.nome)}
              autoFocus
              placeholder="Escolha ou digite um novo"
              className={classeInput}
            />
          </Rotulo>
          <Rotulo texto="Nome do projeto">
            <input value={nome} onChange={(e) => setNome(e.target.value)} spellCheck={false} className={classeInput} />
          </Rotulo>
        </div>

        <Rotulo texto="Tipo de trabalho" grupo>
          <EscolherTipos valor={tipos} aoMudar={setTipos} />
        </Rotulo>

        <div className="grid grid-cols-2 gap-3">
          <Rotulo texto="Gravação: primeiro dia">
            <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className={classeInput} />
          </Rotulo>
          <Rotulo texto="Último dia (se mais de um)">
            <input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} className={classeInput} />
          </Rotulo>
          <Rotulo texto="Gestor do projeto">
            <Seletor valor={gestor} opcoes={ativos} aoMudar={setGestor} vazio="—" className="py-1.5" />
          </Rotulo>
          <Rotulo texto="Responsável criativo">
            <Seletor valor={criativo} opcoes={ativos} aoMudar={setCriativo} vazio="—" className="py-1.5" />
          </Rotulo>
        </div>

        <Rotulo texto="Etapas a partir do modelo">
          <Seletor
            valor={modeloId}
            opcoes={(modelos ?? []).map((m) => ({ id: m.id, nome: `${m.nome} (${m.etapas.length} etapas)` }))}
            aoMudar={setModeloId}
            vazio="Nenhum (começar vazio)"
            className="py-1.5"
          />
        </Rotulo>

        {pasta && (
          <div className="flex items-center gap-2 rounded-md border border-borda bg-fundo px-3 py-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-apagado">Nome da pasta</div>
              <div className="truncate font-mono text-[12px]">{pasta}</div>
            </div>
            <Botao
              onClick={() => {
                navigator.clipboard.writeText(pasta)
                setCopiado(true)
              }}
            >
              {copiado ? 'Copiado ✓' : 'Copiar nome'}
            </Botao>
          </div>
        )}

        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}

        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao tipo="submit" principal desabilitado={salvando}>
            {salvando ? 'Criando…' : 'Criar projeto'}
          </Botao>
        </div>
      </form>
    </Modal>
  )
}

export const classeInput =
  'w-full rounded-md border border-borda bg-fundo px-3 py-1.5 outline-none select-text placeholder:text-apagado focus:border-destaque/70'

/** Título pequeno em cima de um campo. Use `grupo` quando dentro houver botões (não um campo só). */
export function Rotulo({ texto, grupo, children }: { texto: string; grupo?: boolean; children: React.ReactNode }) {
  const Tag = grupo ? 'div' : 'label'
  return (
    <Tag className="flex flex-col gap-1.5">
      <span className="text-[12px] text-suave">{texto}</span>
      {children}
    </Tag>
  )
}
