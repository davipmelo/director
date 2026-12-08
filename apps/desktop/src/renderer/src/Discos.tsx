import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  STATUS_PROJETO,
  lerNomeDePasta,
  tamanhoLegivel,
  traduzirErro,
  type Disco,
  type EstadoCopia,
  type Modelo,
  type PapelCopia,
  type PastaEncontrada,
  type StatusDisco,
  type StatusProjeto,
  type TipoDisco,
  type VolumeExterno
} from '@director/core'
import { supabase } from './supabase'
import { escrever, useConsulta, useEquipe } from './dados'
import { useSessao } from './Sessao'
import { useSincronizacao } from './sincronizacao'
import { BarraEspaco, Botao, Mensagem, Modal, PilulaTipo, Seletor, quando } from './ui'
import { descrever, useHistorico } from './historico'
import { EscolherTipos } from './Tipos'
import { criarEtapasDoModelo } from './Modelos'
import { Rotulo, classeInput } from './Projetos'
import { useNavegacao } from './navegacao'
import { discoEsquecido, useAlertas } from './Alertas'

// =====================================================================
// Faixa de pastas novas (topo do meio)
// =====================================================================
/** Faixa quando um disco conectado tem pastas novas que parecem projeto. */
export function FaixaPastasNovas() {
  const s = useSincronizacao()
  const n = useNavegacao()
  const [dispensados, setDispensados] = useState<string[]>([])
  const avisos = s.discos
    .filter((d) => s.volumeDoDisco(d.id) && !dispensados.includes(d.id))
    .map((d) => ({ disco: d, qtd: s.pastasNovas(d.id).length }))
    .filter((a) => a.qtd > 0)
  if (!avisos.length) return null
  return (
    <div className="flex flex-col">
      {avisos.map(({ disco, qtd }) => (
        <div key={disco.id} className="flex items-center gap-3 border-b border-sky-500/30 bg-sky-500/10 px-5 py-2 text-[13px] text-sky-100">
          <span className="min-w-0 flex-1 truncate">
            <b className="font-medium">{disco.nome}</b> está conectado: {qtd} {qtd === 1 ? 'pasta nova parece' : 'pastas novas parecem'}{' '}
            projeto e {qtd === 1 ? 'ainda não está vinculada' : 'ainda não estão vinculadas'}.
          </span>
          <Botao
            principal
            onClick={() => {
              n.irPara({ t: 'disco', id: disco.id })
              n.setAbaDisco('pastas')
            }}
          >
            Ver {qtd === 1 ? 'pasta' : 'pastas'}
          </Botao>
          <Botao
            onClick={() => {
              s.marcarPastasVistas(disco.id)
              setDispensados([...dispensados, disco.id])
            }}
          >
            Ignorar
          </Botao>
        </div>
      ))}
    </div>
  )
}

export function StatusMedicao() {
  const s = useSincronizacao()
  if (!s.medindo) return null
  const disco = s.discos.find((d) => d.id === s.volumes.find((v) => v.caminho === s.medindo!.volume)?.identificacao?.id)
  return (
    <div className="mb-6 flex items-center gap-3 rounded-lg border border-borda bg-painel px-4 py-2.5 text-[12px] text-suave">
      <span className="h-2 w-2 animate-pulse rounded-full bg-destaque" />
      <span className="min-w-0 flex-1 truncate">
        Conferindo tamanhos em {disco?.nome ?? 'disco'}: {s.medindo.relativo.split('/').pop()}
      </span>
      {s.naFila > 0 && <span>+{s.naFila} na fila</span>}
    </div>
  )
}


// =====================================================================
// Painel da direita: disco conectado que o Director ainda não conhece
// =====================================================================
export function PainelVolume({ caminho }: { caminho: string }) {
  const s = useSincronizacao()
  const n = useNavegacao()
  const [registrando, setRegistrando] = useState(false)
  const v = s.volumes.find((x) => x.caminho === caminho)
  if (!v) return <div className="p-5 text-suave">Este disco foi desconectado.</div>
  return (
    <div className="p-5">
      <div className="mb-1 text-[12px] text-apagado">Disco conectado</div>
      <h2 className="mb-1 text-[18px] font-semibold">{v.nome}</h2>
      <div className="mb-4 text-[12px] text-suave">
        {tamanhoLegivel(v.livre)} livres de {tamanhoLegivel(v.capacidade)} · {v.formatacao}
      </div>
      <BarraEspaco capacidade={v.capacidade} livre={v.livre} className="mb-5 h-2" />
      <p className="mb-4 leading-relaxed text-suave">
        O Director ainda não conhece este disco. Se for da produtora, registre para ele acompanhar os projetos que estão aqui.
        Registrar grava só um arquivo oculto pequeno de identificação; nada mais é mexido.
      </p>
      <div className="flex flex-col gap-2">
        <Botao principal onClick={() => setRegistrando(true)}>
          {v.identificacao ? 'Cadastrar no Director' : 'Registrar disco'}
        </Botao>
        <Botao
          onClick={() => {
            s.ignorar(v.uuid, v.nome)
            n.irPara({ t: 'andamento' })
          }}
        >
          Não é da produtora
        </Botao>
      </div>
      {registrando && <ModalRegistrar volume={v} aoFechar={() => setRegistrando(false)} />}
    </div>
  )
}

// =====================================================================
// Registrar disco
// =====================================================================
function ModalRegistrar({ volume, aoFechar }: { volume: VolumeExterno; aoFechar: () => void }) {
  const s = useSincronizacao()
  const { pessoas } = useEquipe()
  const jaIdentificado = volume.identificacao
  const [nome, setNome] = useState(jaIdentificado?.nome ?? volume.nome)
  const [tipo, setTipo] = useState<TipoDisco>(
    jaIdentificado?.tipo ?? (/ssd|samsung|sandisk|t7|t5|kingston/i.test(volume.nome) ? 'SSD' : 'HD')
  )
  const [marca, setMarca] = useState('')
  const [finalidade, setFinalidade] = useState('')
  const [dono, setDono] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  async function registrar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    if (!nome.trim()) return setErro('Dê um nome ao disco (o da etiqueta).')
    setSalvando(true)
    try {
      const id = jaIdentificado?.id ?? crypto.randomUUID()
      // 1º grava o arquivinho no disco; 2º cadastra no banco.
      if (!jaIdentificado) await window.director.discos.registrar(volume.caminho, { id, nome: nome.trim(), tipo })
      const { error } = await supabase.from('discos').insert({
        id,
        nome: nome.trim(),
        tipo,
        marca: marca.trim(),
        finalidade: finalidade.trim(),
        dono_id: dono,
        formatacao: volume.formatacao,
        capacidade_bytes: volume.capacidade,
        livre_bytes: volume.livre,
        volume_uuid: volume.uuid
      })
      if (error) throw new Error(error.message.includes('discos_nome_unico') ? 'Já existe um disco com esse nome.' : error.message)
      s.recarregarDiscos()
      await s.atualizar()
      aoFechar()
    } catch (err) {
      setErro(traduzirErro(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err)))
      setSalvando(false)
    }
  }

  return (
    <Modal titulo={jaIdentificado ? `Cadastrar ${volume.nome}` : `Registrar ${volume.nome}`} aoFechar={aoFechar}>
      <form onSubmit={registrar} className="flex flex-col gap-4">
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Rotulo texto="Nome (o da etiqueta)">
            <input value={nome} onChange={(e) => setNome(e.target.value)} className={classeInput} spellCheck={false} />
          </Rotulo>
          <Rotulo texto="Tipo" grupo>
            <div className="flex gap-1">
              {(['SSD', 'HD'] as TipoDisco[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setTipo(t)}
                  className={`rounded-md border px-4 py-1.5 ${
                    tipo === t ? 'border-destaque/60 bg-destaque/15' : 'border-borda text-suave'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </Rotulo>
          <Rotulo texto="Marca (opcional)">
            <input value={marca} onChange={(e) => setMarca(e.target.value)} placeholder="ex.: LaCie, Samsung T7" className={classeInput} spellCheck={false} />
          </Rotulo>
          <div />
          <Rotulo texto="Finalidade (opcional)">
            <input value={finalidade} onChange={(e) => setFinalidade(e.target.value)} placeholder="ex.: backup inicial" className={classeInput} spellCheck={false} />
          </Rotulo>
          <Rotulo texto="Responsável (opcional)">
            <Seletor valor={dono} opcoes={pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))} aoMudar={setDono} vazio="—" className="py-1.5" />
          </Rotulo>
        </div>

        {!jaIdentificado && (
          <p className="rounded-md border border-borda bg-fundo p-3 text-[12px] leading-relaxed text-suave">
            O Director vai gravar um arquivo oculto e minúsculo (<code>.director-disk.json</code>, ~100 bytes) na raiz do
            disco, só para reconhecê-lo em qualquer Mac. Nada mais é alterado.
          </p>
        )}
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao tipo="submit" principal desabilitado={salvando}>
            {salvando ? 'Registrando…' : jaIdentificado ? 'Cadastrar' : 'Registrar'}
          </Botao>
        </div>
      </form>
    </Modal>
  )
}

type ProjetoResumo = { id: string; nome: string; status: StatusProjeto; cliente: { nome: string } | null }

// =====================================================================
// Painel da direita: informações de um disco
// =====================================================================
export function PainelDisco({ id }: { id: string }) {
  const s = useSincronizacao()
  const n = useNavegacao()
  const a = useAlertas()
  const { perfil } = useSessao()
  const { pessoas, porId } = useEquipe()
  const h = useHistorico()
  const [erro, setErro] = useState<string | null>(null)
  const disco = s.discos.find((d) => d.id === id)
  const volume = s.volumeDoDisco(id)
  if (!disco) return null
  const salvar = async (campos: Partial<Disco>) => {
    setErro(await h.editar('discos', id, campos, descrever(campos, disco.nome)))
    s.recarregarDiscos()
  }
  const quem = disco.ultimo_scan_por ? porId.get(disco.ultimo_scan_por)?.nome : null
  const lotando = a.lotando.find((l) => l.disco.id === id)
  const esquecido = discoEsquecido(disco)
  const qtdProjetos = new Set(s.copias.filter((c) => c.disco_id === id && c.presente).map((c) => c.projeto_id)).size
  const naoVinculadas = (s.pastas.get(id) ?? []).filter((p) => p.pareceProjeto && !p.projetoId).length

  return (
    <div className="p-5">
      <div className="mb-1 flex items-center gap-2">
        <PilulaTipo tipo={disco.tipo} />
        {volume ? (
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">conectado</span>
        ) : (
          <span className={`text-[12px] ${esquecido ? 'text-amber-300' : 'text-apagado'}`}>
            visto {quando(disco.ultimo_scan_em)}
            {quem && ` com ${quem.split(' ')[0]}`}
          </span>
        )}
      </div>
      <h2 className="mb-4 text-[18px] font-semibold">{disco.nome}</h2>

      <BarraEspaco capacidade={disco.capacidade_bytes} livre={disco.livre_bytes} className="h-2" />
      <div className="mt-1.5 mb-5 flex text-[12px] text-suave">
        <span>{tamanhoLegivel(disco.livre_bytes)} livres</span>
        <span className="flex-1" />
        <span>
          {tamanhoLegivel(disco.capacidade_bytes)} · {disco.formatacao || '—'}
        </span>
      </div>

      {lotando && (
        <div className="mb-4">
          <Mensagem tipo="erro">
            Este disco está lotando.{' '}
            {lotando.podemSair.length
              ? `${lotando.podemSair.length} ${lotando.podemSair.length === 1 ? 'projeto pode sair' : 'projetos podem sair'} daqui com segurança (entregues e com cópia de arquivo conferida em outro disco): ${lotando.podemSair.map((p) => p.nome).join(', ')}. Apague à mão, no Finder.`
              : 'Nenhum projeto daqui está pronto para sair ainda.'}
          </Mensagem>
        </div>
      )}
      {esquecido && !volume && (
        <div className="mb-4">
          <Mensagem tipo="aviso">Faz mais de 6 meses que ninguém conecta este disco. Vale conectar para conferir se ele ainda funciona.</Mensagem>
        </div>
      )}
      {erro && (
        <div className="mb-4">
          <Mensagem tipo="erro">{erro}</Mensagem>
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-2">
        <Numero valor={qtdProjetos} rotulo={qtdProjetos === 1 ? 'projeto' : 'projetos'} />
        <Numero valor={volume ? naoVinculadas : '—'} rotulo="pastas sem vínculo" />
      </div>

      {volume && (
        <div className="mb-5 flex flex-col gap-2">
          <Botao onClick={() => n.setAbaDisco('pastas')}>Ver pastas e vincular…</Botao>
          <div className="flex gap-2">
            <Botao className="flex-1" onClick={() => window.director.discos.mostrarNoFinder(volume.caminho, '')}>
              Abrir no Finder
            </Botao>
            <Botao className="flex-1" onClick={() => s.reconferir(id)}>
              Conferir tamanhos
            </Botao>
          </div>
        </div>
      )}
      <StatusMedicao />

      <div className="grid grid-cols-[96px_1fr] items-center gap-x-3 gap-y-2">
        <span className="text-suave">Marca</span>
        <CampoTexto valor={disco.marca} aoSalvar={(v) => salvar({ marca: v })} />
        <span className="text-suave">Finalidade</span>
        <CampoTexto valor={disco.finalidade} aoSalvar={(v) => salvar({ finalidade: v })} />
        <span className="text-suave">Responsável</span>
        <Seletor
          valor={disco.dono_id}
          opcoes={pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))}
          aoMudar={(v) => salvar({ dono_id: v })}
          vazio="—"
        />
        <span className="text-suave">Situação</span>
        <Seletor<StatusDisco>
          valor={disco.status}
          opcoes={[
            { id: 'ativo', nome: 'Ativo' },
            { id: 'inativo', nome: 'Inativo' },
            { id: 'defeito', nome: 'Com defeito' }
          ]}
          aoMudar={(v) => v && salvar({ status: v })}
        />
        <span className="text-suave">Observações</span>
        <CampoTexto valor={disco.observacoes} aoSalvar={(v) => salvar({ observacoes: v })} />
      </div>

      {perfil?.papel === 'admin' && (
        <div className="mt-10 border-t border-borda pt-3 text-[12px] text-apagado">
          Admin:{' '}
          <button
            className="text-red-300 hover:underline"
            onClick={async () => {
              if (!confirm(`Remover "${disco.nome}" do Director? As cópias registradas nele somem do app. Nada é apagado no disco.`)) return
              const falha = await escrever(supabase.from('discos').delete().eq('id', id))
              if (falha) setErro(falha)
              else {
                s.recarregarDiscos()
                n.irPara({ t: 'andamento' })
              }
            }}
          >
            remover disco do Director
          </button>
        </div>
      )}
    </div>
  )
}

function Numero({ valor, rotulo }: { valor: ReactNode; rotulo: string }) {
  return (
    <div className="rounded-lg border border-borda bg-fundo px-3 py-2">
      <div className="text-[18px] font-semibold">{valor}</div>
      <div className="text-[11px] text-apagado">{rotulo}</div>
    </div>
  )
}

// =====================================================================
// Meio: pastas de um disco conectado (para vincular a projetos)
// =====================================================================
export function PastasDoDisco({ id }: { id: string }) {
  const s = useSincronizacao()
  const disco = s.discos.find((d) => d.id === id)
  const volume = s.volumeDoDisco(id)
  const pastas = s.pastas.get(id) ?? []
  const [vinculando, setVinculando] = useState<PastaEncontrada | null>(null)
  const [todas, setTodas] = useState(false)
  const [busca, setBusca] = useState('')

  // Pastas novas: guarda quais eram novas ao abrir (para marcar "nova") e dá como vistas.
  const [novasAqui, setNovasAqui] = useState<Set<string>>(new Set())
  const qtdNovas = s.pastasNovas(id).length
  useEffect(() => {
    if (!qtdNovas) return
    const caminhos = s.pastasNovas(id).map((p) => p.caminho_relativo)
    setNovasAqui((antes) => new Set([...antes, ...caminhos]))
    s.marcarPastasVistas(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qtdNovas, id])

  const naoVinculadas = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return pastas
      .filter((p) => !p.projetoId && (todas || p.pareceProjeto))
      .filter((p) => !termo || p.caminho_relativo.toLowerCase().includes(termo))
      .sort((a, b) => Number(novasAqui.has(b.caminho_relativo)) - Number(novasAqui.has(a.caminho_relativo)))
  }, [pastas, todas, busca, novasAqui])

  if (!disco) return null
  if (!volume)
    return <div className="p-12 text-center text-suave">Conecte o disco neste Mac para ver e vincular as pastas dele.</div>

  return (
    <div className="p-5">
      <div className="mb-2 flex items-center gap-3">
        <h2 className="font-medium">{todas ? 'Todas as pastas não vinculadas' : 'Pastas que parecem projeto'}</h2>
        <span className="text-apagado">{naoVinculadas.length}</span>
        <div className="flex-1" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Filtrar pastas…"
          className={`${classeInput.replace('w-full ', '')} w-56`}
          spellCheck={false}
        />
        <Botao onClick={() => setTodas(!todas)}>{todas ? 'Só as que parecem projeto' : 'Ver todas as pastas'}</Botao>
      </div>
      <p className="mb-3 text-[12px] text-apagado">
        {todas
          ? 'Todas as pastas até 4 níveis de profundidade que ainda não estão ligadas a um projeto.'
          : 'Pastas com pelo menos 2 subpastas numeradas (ex.: "00 - Finalizados", "01-Projeto") ou com nome no padrão "AAAA_MM_DD - Cliente - Projeto". Use "Ver todas as pastas" para vincular uma pasta fora disso.'}
      </p>
      <div className="overflow-hidden rounded-lg border border-borda bg-painel">
        {naoVinculadas.length === 0 && <div className="p-4 text-suave">Nada por aqui. Todas as pastas que parecem projeto já estão vinculadas.</div>}
        {naoVinculadas.slice(0, 500).map((p) => (
          <div key={p.caminho_relativo} className="group flex items-center gap-3 border-b border-borda/60 px-4 py-2 last:border-0">
            <span className="min-w-0 flex-1 truncate font-mono text-[12px]" style={{ paddingLeft: todas ? (p.nivel - 1) * 14 : 0 }}>
              {todas ? p.nome : p.caminho_relativo}
            </span>
            {novasAqui.has(p.caminho_relativo) && (
              <span className="shrink-0 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">nova</span>
            )}
            <button
              onClick={() => window.director.discos.mostrarNoFinder(volume.caminho, p.caminho_relativo)}
              className="text-[12px] text-apagado opacity-0 hover:text-texto group-hover:opacity-100"
            >
              Finder
            </button>
            <Botao onClick={() => setVinculando(p)}>Vincular</Botao>
          </div>
        ))}
      </div>
      {vinculando && <ModalVincular disco={disco} volume={volume} pasta={vinculando} aoFechar={() => setVinculando(null)} />}
    </div>
  )
}

function CampoTexto({ valor, aoSalvar }: { valor: string; aoSalvar: (v: string) => void }) {
  const [rascunho, setRascunho] = useState(valor)
  return (
    <input
      value={rascunho}
      onChange={(e) => setRascunho(e.target.value)}
      onBlur={() => rascunho.trim() !== valor && aoSalvar(rascunho.trim())}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      placeholder="—"
      spellCheck={false}
      className="w-full rounded-md border border-transparent bg-transparent px-2 py-1 outline-none select-text hover:border-borda focus:border-destaque/60 focus:bg-fundo"
    />
  )
}

// =====================================================================
// Vincular pasta a um projeto (novo ou existente)
// =====================================================================
export function ModalVincular({
  disco,
  volume,
  pasta,
  projetoFixo,
  aoFechar
}: {
  disco: Disco
  volume: VolumeExterno
  pasta: PastaEncontrada
  projetoFixo?: { id: string; nome: string }
  aoFechar: () => void
}) {
  const s = useSincronizacao()
  const lido = lerNomeDePasta(pasta.nome)
  const [modo, setModo] = useState<'existente' | 'novo'>(projetoFixo ? 'existente' : 'existente')
  const [projetoId, setProjetoId] = useState<string | null>(projetoFixo?.id ?? null)
  const [busca, setBusca] = useState(lido.projeto)
  const [cliente, setCliente] = useState(lido.cliente)
  const [nome, setNome] = useState(lido.projeto)
  const [data, setData] = useState(lido.data ?? '')
  const [status, setStatus] = useState<StatusProjeto>('pos')
  const { tipos: todosTipos } = useEquipe()
  const h = useHistorico()
  const [tipos, setTipos] = useState<string[]>(() => {
    const video = todosTipos.find((t) => t.nome.toLowerCase().startsWith('v'))
    return video ? [video.id] : []
  })
  const [modeloId, setModeloId] = useState<string | null>(null)
  const { dados: modelos } = useConsulta<Modelo[]>(() => supabase.from('modelos').select('*').order('nome'), [], [])
  const [papel, setPapel] = useState<PapelCopia>(disco.tipo === 'SSD' ? 'trabalho' : 'arquivo')
  const [estado, setEstado] = useState<EstadoCopia>('bruto')
  const [parcial, setParcial] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const { dados: projetos } = useConsulta<ProjetoResumo[]>(
    () => supabase.from('projetos').select('id,nome,status,cliente:clientes(nome)').order('criado_em', { ascending: false }),
    [],
    []
  )
  const { dados: clientes } = useConsulta<{ id: string; nome: string }[]>(
    () => supabase.from('clientes').select('id,nome').order('nome'),
    [],
    []
  )
  const filtrados = (projetos ?? []).filter((p) =>
    `${p.cliente?.nome ?? ''} ${p.nome}`.toLowerCase().includes(busca.trim().toLowerCase())
  )

  async function vincular(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setSalvando(true)
    try {
      let id = projetoId
      let nomeProjeto = projetoFixo?.nome ?? projetos?.find((p) => p.id === projetoId)?.nome ?? ''
      if (modo === 'novo') {
        if (!cliente.trim() || !nome.trim()) throw new Error('Preencha cliente e nome do projeto.')
        // Criar o projeto pode ser desfeito com ⌘Z (o vínculo com a pasta, não).
        const falha = await h.fazer(`projeto “${nome.trim()}” criado`, async (e) => {
          let clienteId = clientes?.find((c) => c.nome.toLowerCase() === cliente.trim().toLowerCase())?.id
          if (!clienteId) clienteId = (await e.criar<{ id: string }>('clientes', { nome: cliente.trim() }))[0].id
          const [novo] = await e.criar<{ id: string }>('projetos', {
            cliente_id: clienteId,
            nome: nome.trim(),
            gravacao_inicio: data || null,
            status,
            tipos
          })
          id = novo.id
          const modelo = modelos?.find((m) => m.id === modeloId)
          if (modelo) await criarEtapasDoModelo(e, novo.id, modelo, 0)
        })
        if (falha) throw new Error(falha)
        nomeProjeto = nome.trim()
      }
      if (!id) throw new Error('Escolha um projeto.')

      const ident = { projeto_id: id, projeto_nome: nomeProjeto }
      try {
        await window.director.discos.vincular(volume.caminho, pasta.caminho_relativo, ident)
      } catch (err) {
        if (!String(err).includes('JA_VINCULADA')) throw err
        if (!confirm('Esta pasta já está vinculada a outro projeto. Substituir o vínculo pelo projeto escolhido?')) {
          setSalvando(false)
          return
        }
        await window.director.discos.vincular(volume.caminho, pasta.caminho_relativo, ident, true)
      }

      const { error } = await supabase
        .from('copias')
        .upsert(
          { projeto_id: id, disco_id: disco.id, caminho_relativo: pasta.caminho_relativo, papel, estado, parcial, presente: true },
          { onConflict: 'disco_id,caminho_relativo' }
        )
      if (error) throw error
      s.recarregarCopias()
      s.atualizar() // relê as pastas e mede a nova cópia
      aoFechar()
    } catch (err) {
      const msg = err instanceof Error ? err.message : (err as { message?: string })?.message ?? String(err)
      setErro(traduzirErro(msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')))
      setSalvando(false)
    }
  }

  return (
    <Modal titulo="Vincular pasta a um projeto" aoFechar={aoFechar} largura="max-w-xl">
      <form onSubmit={vincular} className="flex flex-col gap-4">
        <div className="rounded-md border border-borda bg-fundo px-3 py-2">
          <div className="text-[11px] text-apagado">{disco.nome}</div>
          <div className="truncate font-mono text-[12px]">{pasta.caminho_relativo}</div>
        </div>

        {!projetoFixo && (
          <div className="flex rounded-md border border-borda p-0.5">
            {(['existente', 'novo'] as const).map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setModo(m)}
                className={`flex-1 rounded px-3 py-1 ${modo === m ? 'bg-elevado text-texto' : 'text-suave'}`}
              >
                {m === 'existente' ? 'Projeto que já existe' : 'Criar projeto com esta pasta'}
              </button>
            ))}
          </div>
        )}

        {!projetoFixo && modo === 'existente' && (
          <div className="flex flex-col gap-2">
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar projeto…" className={classeInput} spellCheck={false} autoFocus />
            <div className="max-h-52 overflow-auto rounded-md border border-borda">
              {filtrados.length === 0 && <div className="p-3 text-suave">Nenhum projeto encontrado. Crie um com esta pasta.</div>}
              {filtrados.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setProjetoId(p.id)}
                  className={`block w-full truncate px-3 py-1.5 text-left ${
                    projetoId === p.id ? 'bg-destaque/20 text-texto' : 'text-suave hover:bg-elevado'
                  }`}
                >
                  <span className="text-apagado">{p.cliente?.nome} · </span>
                  {p.nome}
                </button>
              ))}
            </div>
          </div>
        )}

        {!projetoFixo && modo === 'novo' && (
          <div className="grid grid-cols-2 gap-3">
            <Rotulo texto="Cliente">
              <input list="vinc-clientes" value={cliente} onChange={(e) => setCliente(e.target.value)} className={classeInput} spellCheck={false} />
              <datalist id="vinc-clientes">{clientes?.map((c) => <option key={c.id} value={c.nome} />)}</datalist>
            </Rotulo>
            <Rotulo texto="Nome do projeto">
              <input value={nome} onChange={(e) => setNome(e.target.value)} className={classeInput} spellCheck={false} />
            </Rotulo>
            <Rotulo texto="Data de gravação">
              <input type="date" value={data} onChange={(e) => setData(e.target.value)} className={classeInput} />
            </Rotulo>
            <Rotulo texto="Status">
              <Seletor<StatusProjeto>
                valor={status}
                opcoes={STATUS_PROJETO.map((x) => ({ id: x.id, nome: x.nome }))}
                aoMudar={(v) => v && setStatus(v)}
                className="py-1.5"
              />
            </Rotulo>
            <div className="col-span-2">
              <Rotulo texto="Tipo de trabalho" grupo>
                <EscolherTipos valor={tipos} aoMudar={setTipos} />
              </Rotulo>
            </div>
            <div className="col-span-2">
              <Rotulo texto="Etapas a partir do modelo">
                <Seletor
                  valor={modeloId}
                  opcoes={(modelos ?? []).map((m) => ({ id: m.id, nome: `${m.nome} (${m.etapas.length} etapas)` }))}
                  aoMudar={setModeloId}
                  vazio="Nenhum (dá para aplicar depois)"
                  className="w-full py-1.5"
                />
              </Rotulo>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <Rotulo texto="Papel desta cópia">
            <Seletor<PapelCopia>
              valor={papel}
              opcoes={[
                { id: 'trabalho', nome: 'Trabalho' },
                { id: 'arquivo', nome: 'Arquivo' }
              ]}
              aoMudar={(v) => v && setPapel(v)}
              className="py-1.5"
            />
          </Rotulo>
          <Rotulo texto="O que tem nela">
            <Seletor<EstadoCopia>
              valor={estado}
              opcoes={[
                { id: 'bruto', nome: 'Só o bruto' },
                { id: 'completo', nome: 'Tudo (completa)' }
              ]}
              aoMudar={(v) => v && setEstado(v)}
              className="py-1.5"
            />
          </Rotulo>
          <Rotulo texto="Projeto dividido?" grupo>
            <label className="flex items-center gap-2 py-1.5 text-suave">
              <input type="checkbox" checked={parcial} onChange={(e) => setParcial(e.target.checked)} />
              É só uma parte
            </label>
          </Rotulo>
        </div>

        <p className="text-[12px] leading-relaxed text-apagado">
          O Director grava um arquivo oculto e minúsculo (<code>.director.json</code>) dentro desta pasta para reconhecê-la
          mesmo se for renomeada ou copiada. Nada mais é alterado.
        </p>
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao tipo="submit" principal desabilitado={salvando || (modo === 'existente' && !projetoId)}>
            {salvando ? 'Vinculando…' : 'Vincular'}
          </Botao>
        </div>
      </form>
    </Modal>
  )
}

/** Escolher disco conectado + pasta, a partir da tela do projeto. */
export function ModalEscolherPasta({ projeto, aoFechar }: { projeto: { id: string; nome: string }; aoFechar: () => void }) {
  const s = useSincronizacao()
  const conectados = s.discos.filter((d) => s.volumeDoDisco(d.id))
  const [discoId, setDiscoId] = useState<string | null>(conectados[0]?.id ?? null)
  const [busca, setBusca] = useState('')
  const [escolhida, setEscolhida] = useState<PastaEncontrada | null>(null)
  const disco = conectados.find((d) => d.id === discoId)
  const volume = discoId ? s.volumeDoDisco(discoId) : undefined
  const termo = busca.trim().toLowerCase()
  const pastas = (discoId ? s.pastas.get(discoId) ?? [] : [])
    .filter((p) => !p.projetoId)
    .filter((p) => !termo || p.caminho_relativo.toLowerCase().includes(termo))
    .sort((a, b) => Number(b.pareceProjeto) - Number(a.pareceProjeto))

  if (escolhida && disco && volume)
    return <ModalVincular disco={disco} volume={volume} pasta={escolhida} projetoFixo={projeto} aoFechar={aoFechar} />

  return (
    <Modal titulo={`Vincular pasta a "${projeto.nome}"`} aoFechar={aoFechar} largura="max-w-xl">
      {conectados.length === 0 ? (
        <div className="text-suave">
          Nenhum disco registrado está conectado neste Mac. Conecte o HD ou SSD onde está o projeto (e registre-o em Discos, se for
          novo).
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <Seletor valor={discoId} opcoes={conectados.map((d) => ({ id: d.id, nome: d.nome }))} aoMudar={setDiscoId} className="py-1.5" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Filtrar pastas…" className={classeInput} spellCheck={false} autoFocus />
          </div>
          <div className="max-h-80 overflow-auto rounded-md border border-borda">
            {pastas.slice(0, 400).map((p) => (
              <button
                key={p.caminho_relativo}
                onClick={() => setEscolhida(p)}
                className="block w-full truncate px-3 py-1.5 text-left font-mono text-[12px] text-suave hover:bg-elevado hover:text-texto"
              >
                {p.pareceProjeto && <span className="mr-1 text-destaque">●</span>}
                {p.caminho_relativo}
              </button>
            ))}
            {pastas.length === 0 && <div className="p-3 text-suave">Nenhuma pasta encontrada.</div>}
          </div>
        </div>
      )}
    </Modal>
  )
}
