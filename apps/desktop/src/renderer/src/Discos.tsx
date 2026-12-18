import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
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
import { BarraEspaco, Botao, CampoSugestoes, Mensagem, Modal, PilulaTipo, Seletor, quando } from './ui'
import { descrever, useHistorico } from './historico'
import { EscolherTipos } from './Tipos'
import { criarEtapasDoModelo } from './Modelos'
import { Rotulo, classeInput } from './Projetos'
import { useNavegacao } from './navegacao'
import { discoEsquecido, useAlertas } from './Alertas'
import { ModalVincularLote, useSugestoesDoDisco } from './VincularLote'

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
// Registrar disco
// =====================================================================
export function ModalRegistrar({ volume, aoFechar }: { volume: VolumeExterno; aoFechar: () => void }) {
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
// Aviso: o Mac não deixou ler o disco (ou ele foi reconhecido só pelo número de série)
// =====================================================================
export function AvisoLeituraDisco({ volume }: { volume: VolumeExterno }) {
  if (volume.semPermissao)
    return (
      <Mensagem tipo="aviso">
        <div className="font-medium">O Mac não deixou o Director ler este disco.</div>
        <div className="mt-1 text-[12px] leading-relaxed">
          Para liberar: abra <b>Ajustes do Sistema › Privacidade e Segurança › Arquivos e Pastas</b>, procure <b>Director</b> e ligue{' '}
          <b>Volumes removíveis</b>. Depois feche o Director (⌘Q) e abra de novo, com o disco conectado.
          {volume.porSerie && ' Enquanto isso, o disco foi reconhecido pelo número de série, mas as pastas dele não são lidas.'}
        </div>
      </Mensagem>
    )
  if (volume.porSerie)
    return (
      <Mensagem tipo="aviso">
        <div className="font-medium">O arquivo de identificação deste disco não foi encontrado.</div>
        <div className="mt-1 text-[12px] leading-relaxed">
          O Director reconheceu o disco pelo número de série, mas não lê as pastas dele, para não marcar nada como sumido por engano.
          Se o arquivo oculto .director-disk.json foi apagado da raiz do disco, fale com quem cuida do Director.
        </div>
      </Mensagem>
    )
  return null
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
  const [emLote, setEmLote] = useState(false)
  const { sugestoes } = useSugestoesDoDisco(disco)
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
  if (volume.porSerie)
    return (
      <div className="p-5">
        <AvisoLeituraDisco volume={volume} />
      </div>
    )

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
        <Botao principal onClick={() => setEmLote(true)}>Vincular em lote</Botao>
      </div>
      {sugestoes.length > 0 && (
        <button
          onClick={() => setEmLote(true)}
          className="mb-3 flex w-full items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-left text-[13px] text-sky-200 hover:bg-sky-500/15"
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-300" />
          <span className="flex-1">
            {sugestoes.length} pasta{sugestoes.length === 1 ? '' : 's'} sem vínculo {sugestoes.length === 1 ? 'parece' : 'parecem'} ser de projetos que já estão no Director
            {sugestoes.filter((x) => x.certeza === 'alta').length > 0 && ` (${sugestoes.filter((x) => x.certeza === 'alta').length} com certeza alta)`}.
          </span>
          <span className="font-medium">Revisar e vincular →</span>
        </button>
      )}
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
      {emLote && <ModalVincularLote disco={disco} volume={volume} aoFechar={() => setEmLote(false)} />}
    </div>
  )
}

/**
 * Desvincula uma pasta de um projeto: apaga o arquivo de identificação que o Director
 * gravou na pasta (só ele) e tira a cópia do projeto. Com o disco desconectado, só dá para
 * tirar do app uma cópia que já não foi encontrada (senão o arquivo continuaria no disco).
 */
export async function desvincularCopia(
  s: ReturnType<typeof useSincronizacao>,
  copia: { id: string; projeto_id: string; disco_id: string; caminho_relativo: string; presente: boolean }
): Promise<void> {
  const volume = s.volumeDoDisco(copia.disco_id)
  if (volume) {
    try {
      await window.director.discos.desvincular(volume.caminho, copia.caminho_relativo, copia.projeto_id)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      throw new Error(msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    }
  } else if (copia.presente) {
    throw new Error('Conecte o disco neste Mac para desvincular a pasta.')
  }
  const { error } = await supabase.from('copias').delete().eq('id', copia.id)
  if (error) throw new Error(traduzirErro(error.message))
  s.recarregarCopias()
  if (volume) s.atualizar()
}

export function CampoTexto({ valor, aoSalvar }: { valor: string; aoSalvar: (v: string) => void }) {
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
  const [modo, setModo] = useState<'existente' | 'novo'>(projetoFixo ? 'existente' : 'novo')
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

  // Sugestões tiradas da própria pasta (data dos vídeos da câmera e tipo pelos arquivos).
  // Só preenche o que a pessoa ainda não mexeu.
  const mexeu = useRef({ data: false, tipos: false })
  const [analise, setAnalise] = useState<'analisando' | 'pronta' | null>(null)
  const [dataSugerida, setDataSugerida] = useState(false)
  useEffect(() => {
    if (projetoFixo) return
    let vivo = true
    setAnalise('analisando')
    window.director.discos
      .analisar(volume.caminho, pasta.caminho_relativo)
      .then((r) => {
        if (!vivo) return
        if (!lido.data && r.dataGravacao && !mexeu.current.data) {
          setData(r.dataGravacao)
          setDataSugerida(true)
        }
        if (!mexeu.current.tipos && (r.temVideo || r.temFoto)) {
          const comeca = (letra: string) =>
            todosTipos.find((t) => t.nome.normalize('NFD').toLowerCase().startsWith(letra))?.id
          const novos = [r.temVideo && comeca('v'), r.temFoto && comeca('f')].filter((x): x is string => !!x)
          if (novos.length) setTipos(novos)
        }
        setAnalise('pronta')
      })
      .catch(() => vivo && setAnalise(null))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volume.caminho, pasta.caminho_relativo])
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
        // Se o arquivo da pasta aponta para um projeto que não existe mais, substitui sem perguntar.
        await window.director.discos.vincular(volume.caminho, pasta.caminho_relativo, ident, !!pasta.vinculoOrfao)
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
            {(['novo', 'existente'] as const).map((m) => (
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
              <CampoSugestoes valor={cliente} aoMudar={setCliente} sugestoes={(clientes ?? []).map((c) => c.nome)} className={classeInput} />
            </Rotulo>
            <Rotulo texto="Nome do projeto">
              <input value={nome} onChange={(e) => setNome(e.target.value)} className={classeInput} spellCheck={false} />
            </Rotulo>
            <Rotulo texto="Data de gravação">
              <input
                type="date"
                value={data}
                onChange={(e) => {
                  mexeu.current.data = true
                  setDataSugerida(false)
                  setData(e.target.value)
                }}
                className={classeInput}
              />
              {lido.data && <span className="text-[11px] text-apagado">tirada do nome da pasta</span>}
              {!lido.data && dataSugerida && <span className="text-[11px] text-apagado">tirada dos vídeos da câmera, confira</span>}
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
                <EscolherTipos
                  valor={tipos}
                  aoMudar={(v) => {
                    mexeu.current.tipos = true
                    setTipos(v)
                  }}
                />
              </Rotulo>
              {analise === 'analisando' && <div className="mt-1 text-[11px] text-apagado">Olhando os arquivos da pasta…</div>}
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
  const [erro, setErro] = useState<string | null>(null)
  const disco = conectados.find((d) => d.id === discoId)
  const volume = discoId ? s.volumeDoDisco(discoId) : undefined
  const termo = busca.trim().toLowerCase()
  const livres = (discoId ? s.pastas.get(discoId) ?? [] : []).filter((p) => !p.projetoId)
  const sugeridas = livres.filter((p) => p.pareceProjeto)
  // Começa nas sugeridas; se o app não sugeriu nenhuma, já mostra todas.
  const [todas, setTodas] = useState(false)
  const verTodas = todas || sugeridas.length === 0
  const pastas = (verTodas ? livres : sugeridas)
    .filter((p) => !termo || p.caminho_relativo.toLowerCase().includes(termo))
    .sort((a, b) => Number(b.pareceProjeto) - Number(a.pareceProjeto))

  async function escolherNoFinder() {
    setErro(null)
    try {
      const r = await window.director.discos.escolherPasta(volume?.caminho ?? null)
      if (!r) return
      const d = s.discos.find((x) => s.volumeDoDisco(x.id)?.caminho === r.volume)
      if (!d) throw new Error('Essa pasta está num disco que ainda não foi registrado no Director. Registre o disco em Discos primeiro.')
      setDiscoId(d.id)
      setEscolhida(r.pasta)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setErro(msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    }
  }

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
          <div className="flex items-center gap-2">
            {sugeridas.length > 0 && (
              <div className="flex rounded-md border border-borda p-0.5 text-[12px]">
                {([false, true] as const).map((t) => (
                  <button
                    key={String(t)}
                    onClick={() => setTodas(t)}
                    className={`rounded px-2.5 py-0.5 ${verTodas === t ? 'bg-elevado text-texto' : 'text-suave hover:text-texto'}`}
                  >
                    {t ? 'Todas as pastas' : `Sugeridas (${sugeridas.length})`}
                  </button>
                ))}
              </div>
            )}
            <span className="flex-1" />
            <Botao onClick={escolherNoFinder}>Escolher no Finder…</Botao>
          </div>
          {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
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
            {pastas.length === 0 && (
              <div className="p-3 text-suave">Nenhuma pasta encontrada aqui. Use “Escolher no Finder…” para apontar a pasta.</div>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
