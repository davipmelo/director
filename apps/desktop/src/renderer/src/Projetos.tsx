import { useMemo, useState, type FormEvent } from 'react'
import {
  STATUS_ATIVOS,
  STATUS_PROJETO,
  TIPOS_TRABALHO,
  diasAte,
  nomeDePasta,
  prazoDoProjeto,
  textoPrazo,
  dataLocal,
  type Cliente,
  type Entrega,
  type Modelo,
  type Projeto,
  type StatusProjeto,
  type TipoTrabalho
} from '@director/core'
import { supabase } from './supabase'
import { escrever, useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { Avatar, Botao, Mensagem, Modal, Pilula, Seletor, corPrazo } from './ui'

export type ProjetoLista = Projeto & {
  cliente: { nome: string } | null
  entregas: Pick<Entrega, 'prazo' | 'status'>[]
}

const nomeStatus = (s: StatusProjeto) => STATUS_PROJETO.find((x) => x.id === s)?.nome ?? s

type Filtro = 'ativos' | 'entregues' | 'todos'

/** Lista de projetos com busca e filtro. */
export function Projetos({ aoAbrir }: { aoAbrir: (id: string) => void }) {
  const { porId } = useEquipe()
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('ativos')
  const [criando, setCriando] = useState(false)

  const { dados, erro } = useConsulta<ProjetoLista[]>(
    () =>
      supabase
        .from('projetos')
        .select('*, cliente:clientes(nome), entregas(prazo,status)')
        .eq('acervo', false)
        .order('gravacao_inicio', { ascending: false, nullsFirst: true }),
    [],
    ['projetos', 'clientes', 'entregas']
  )

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return (dados ?? [])
      .filter((p) =>
        filtro === 'ativos'
          ? STATUS_ATIVOS.includes(p.status)
          : filtro === 'entregues'
            ? p.status === 'entregue'
            : true
      )
      .filter((p) => !termo || `${p.nome} ${p.cliente?.nome ?? ''}`.toLowerCase().includes(termo))
      .map((p) => ({ ...p, prazo: prazoDoProjeto(p.entregas as Entrega[]) }))
      .sort((a, b) => (a.prazo ?? '9999').localeCompare(b.prazo ?? '9999'))
  }, [dados, busca, filtro])

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-borda px-6 py-2.5">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar projeto ou cliente…"
          spellCheck={false}
          className="w-72 rounded-md border border-borda bg-painel px-3 py-1.5 outline-none select-text placeholder:text-apagado focus:border-destaque/70"
        />
        <div className="flex rounded-md border border-borda p-0.5">
          {(
            [
              ['ativos', 'Em andamento'],
              ['entregues', 'Entregues'],
              ['todos', 'Todos']
            ] as [Filtro, string][]
          ).map(([id, nome]) => (
            <button
              key={id}
              onClick={() => setFiltro(id)}
              className={`rounded px-2.5 py-1 ${filtro === id ? 'bg-elevado text-texto' : 'text-suave hover:text-texto'}`}
            >
              {nome}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <Botao principal onClick={() => setCriando(true)}>
          Novo projeto
        </Botao>
      </div>

      {erro && (
        <div className="p-6">
          <Mensagem tipo="erro">{erro}</Mensagem>
        </div>
      )}

      <div className="flex-1 overflow-auto">
        {dados && lista.length === 0 && (
          <div className="p-12 text-center text-suave">
            {dados.length === 0 ? 'Nenhum projeto ainda. Crie o primeiro em "Novo projeto".' : 'Nenhum projeto neste filtro.'}
          </div>
        )}
        {lista.length > 0 && (
          <table className="w-full">
            <thead className="sticky top-0 bg-fundo text-left text-[12px] text-apagado">
              <tr className="border-b border-borda">
                <th className="px-6 py-2 font-normal">Projeto</th>
                <th className="px-3 py-2 font-normal">Status</th>
                <th className="px-3 py-2 font-normal">Próximo prazo</th>
                <th className="px-3 py-2 font-normal">Gravação</th>
                <th className="px-3 py-2 font-normal">Gestor</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => {
                const gestor = p.gestor_id ? porId.get(p.gestor_id) : null
                return (
                  <tr
                    key={p.id}
                    onClick={() => aoAbrir(p.id)}
                    className="cursor-pointer border-b border-borda/60 hover:bg-elevado/60"
                  >
                    <td className="relative px-6 py-2.5">
                      <span className={`absolute top-2 bottom-2 left-2 w-1 rounded-full ${BARRA_STATUS[p.status]}`} />
                      <div className="font-medium">{p.nome}</div>
                      <div className="text-[12px] text-apagado">
                        {p.cliente?.nome}
                        {p.tipos.length > 0 &&
                          ' · ' + p.tipos.map((t) => TIPOS_TRABALHO.find((x) => x.id === t)?.nome).join(', ')}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Pilula status={p.status}>{nomeStatus(p.status)}</Pilula>
                    </td>
                    <td className={`px-3 py-2.5 ${corPrazo(p.prazo ? diasAte(p.prazo) : null)}`}>
                      {p.prazo ? textoPrazo(p.prazo) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-suave">
                      {p.gravacao_inicio ? dataLocal(p.gravacao_inicio).toLocaleDateString('pt-BR') : '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      {gestor ? (
                        <span className="flex items-center gap-2 text-suave">
                          <Avatar nome={gestor.nome} tamanho={20} />
                          {gestor.nome}
                        </span>
                      ) : (
                        <span className="text-apagado">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {criando && (
        <NovoProjeto
          aoFechar={() => setCriando(false)}
          aoCriar={(id) => {
            setCriando(false)
            aoAbrir(id)
          }}
        />
      )}
    </div>
  )
}

const BARRA_STATUS: Record<string, string> = {
  planejamento: 'bg-sky-400',
  producao: 'bg-amber-400',
  pos: 'bg-orange-400',
  entregue: 'bg-emerald-400',
  arquivado: 'bg-zinc-500',
  cancelado: 'bg-zinc-700'
}

/** Formulário de novo projeto. */
function NovoProjeto({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: (id: string) => void }) {
  const { perfil } = useSessao()
  const { pessoas } = useEquipe()
  const ativos = pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))
  const { dados: clientes } = useConsulta<Cliente[]>(() => supabase.from('clientes').select('id,nome').order('nome'), [], ['clientes'])
  const { dados: modelos } = useConsulta<Modelo[]>(() => supabase.from('modelos').select('*').order('nome'), [], [])

  const [cliente, setCliente] = useState('')
  const [nome, setNome] = useState('')
  const [tipos, setTipos] = useState<TipoTrabalho[]>(['video'])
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
    try {
      // Cliente: usa o existente (sem diferenciar maiúsculas) ou cria um novo.
      let clienteId = clientes?.find((c) => c.nome.toLowerCase() === cliente.trim().toLowerCase())?.id
      if (!clienteId) {
        const r = await supabase.from('clientes').insert({ nome: cliente.trim() }).select('id').single()
        if (r.error) throw r.error
        clienteId = r.data.id as string
      }
      const r = await supabase
        .from('projetos')
        .insert({
          cliente_id: clienteId,
          nome: nome.trim(),
          tipos,
          gravacao_inicio: inicio || null,
          gravacao_fim: fim || null,
          gestor_id: gestor,
          criativo_id: criativo
        })
        .select('id')
        .single()
      if (r.error) throw r.error
      const projetoId = r.data.id as string

      const modelo = modelos?.find((m) => m.id === modeloId)
      if (modelo) {
        const falha = await escrever(
          supabase.from('etapas').insert(
            modelo.etapas.map((et, i) => ({
              projeto_id: projetoId,
              nome: et.nome,
              automatica: et.automatica ?? null,
              ordem: i
            }))
          )
        )
        if (falha) throw new Error(falha)
      }
      aoCriar(projetoId)
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err))
      setSalvando(false)
    }
  }

  return (
    <Modal titulo="Novo projeto" aoFechar={aoFechar}>
      <form onSubmit={criar} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Rotulo texto="Cliente">
            <input
              list="lista-clientes"
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              autoFocus
              spellCheck={false}
              placeholder="Escolha ou digite um novo"
              className={classeInput}
            />
            <datalist id="lista-clientes">
              {clientes?.map((c) => <option key={c.id} value={c.nome} />)}
            </datalist>
          </Rotulo>
          <Rotulo texto="Nome do projeto">
            <input value={nome} onChange={(e) => setNome(e.target.value)} spellCheck={false} className={classeInput} />
          </Rotulo>
        </div>

        <Rotulo texto="Tipo de trabalho">
          <div className="flex gap-1.5">
            {TIPOS_TRABALHO.map((t) => {
              const marcado = tipos.includes(t.id)
              return (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setTipos(marcado ? tipos.filter((x) => x !== t.id) : [...tipos, t.id])}
                  className={`rounded-md border px-3 py-1 ${
                    marcado ? 'border-destaque/60 bg-destaque/15 text-texto' : 'border-borda text-suave hover:text-texto'
                  }`}
                >
                  {t.nome}
                </button>
              )
            })}
          </div>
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

export function Rotulo({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] text-suave">{texto}</span>
      {children}
    </label>
  )
}
