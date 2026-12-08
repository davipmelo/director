import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  LIMITE_LIVRE,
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
import { BARRA_STATUS, BarraEspaco, Botao, Mensagem, Modal, PilulaTipo, Secao, Seletor, quando } from './ui'
import { descrever, useHistorico } from './historico'
import { EscolherTipos } from './Tipos'
import { criarEtapasDoModelo } from './Modelos'
import { Rotulo, classeInput } from './Projetos'

// =====================================================================
// Tela Discos
// =====================================================================
export function Discos({
  aberto,
  aoAbrirDisco,
  aoAbrirProjeto
}: {
  aberto: string | null
  aoAbrirDisco: (id: string | null) => void
  aoAbrirProjeto: (id: string) => void
}) {
  if (aberto) return <DetalheDisco id={aberto} aoVoltar={() => aoAbrirDisco(null)} aoAbrirProjeto={aoAbrirProjeto} />
  return <ListaDiscos aoAbrir={aoAbrirDisco} aoAbrirProjeto={aoAbrirProjeto} />
}

/** Disco esquecido: ativo e sem ser conectado há mais de 6 meses. */
export const DIAS_DISCO_ESQUECIDO = 180
export function discoEsquecido(d: Disco): boolean {
  if (d.status !== 'ativo' || !d.ultimo_scan_em) return false
  return Date.now() - new Date(d.ultimo_scan_em).getTime() > DIAS_DISCO_ESQUECIDO * 86_400_000
}

/** Faixa no topo do app quando um disco conectado tem pastas novas que parecem projeto. */
export function FaixaPastasNovas({ aoAbrirDisco }: { aoAbrirDisco: (id: string) => void }) {
  const s = useSincronizacao()
  const [dispensados, setDispensados] = useState<string[]>([])
  const avisos = s.discos
    .filter((d) => s.volumeDoDisco(d.id) && !dispensados.includes(d.id))
    .map((d) => ({ disco: d, qtd: s.pastasNovas(d.id).length }))
    .filter((a) => a.qtd > 0)
  if (!avisos.length) return null
  return (
    <div className="flex flex-col">
      {avisos.map(({ disco, qtd }) => (
        <div key={disco.id} className="flex items-center gap-3 border-b border-sky-500/30 bg-sky-500/10 px-6 py-2 text-[13px] text-sky-100">
          <span className="min-w-0 flex-1 truncate">
            <b className="font-medium">{disco.nome}</b> está conectado: {qtd} {qtd === 1 ? 'pasta nova parece' : 'pastas novas parecem'}{' '}
            projeto e {qtd === 1 ? 'ainda não está vinculada' : 'ainda não estão vinculadas'}.
          </span>
          <Botao principal onClick={() => aoAbrirDisco(disco.id)}>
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

function ListaDiscos({ aoAbrir, aoAbrirProjeto }: { aoAbrir: (id: string) => void; aoAbrirProjeto: (id: string) => void }) {
  const s = useSincronizacao()
  const [registrando, setRegistrando] = useState<VolumeExterno | null>(null)
  const [busca, setBusca] = useState('')

  const { dados: projetos } = useConsulta<ProjetoResumo[]>(
    () => supabase.from('projetos').select('id,nome,status,cliente:clientes(nome)'),
    [],
    ['projetos', 'clientes']
  )
  const projetoPorId = useMemo(() => new Map((projetos ?? []).map((p) => [p.id, p])), [projetos])

  const conectadosNovos = s.volumes.filter(
    (v) => !s.ignorados.includes(v.uuid) && (!v.identificacao || !s.discos.some((d) => d.id === v.identificacao!.id))
  )
  const grupo = (tipo: TipoDisco) => s.discos.filter((d) => d.tipo === tipo)

  return (
    <div className="mx-auto w-full max-w-6xl p-8">
      {!s.disponivel && (
        <div className="mb-6">
          <Mensagem tipo="aviso">Neste computador o Director só mostra os discos. A leitura dos discos acontece nos Macs.</Mensagem>
        </div>
      )}

      <StatusMedicao />

      {conectadosNovos.length > 0 && (
        <section className="mb-8">
          <Titulo cor="bg-destaque">Discos conectados que o Director ainda não conhece</Titulo>
          <div className="grid gap-3 md:grid-cols-2">
            {conectadosNovos.map((v) => (
              <div key={v.caminho} className="rounded-lg border border-destaque/40 bg-destaque/5 p-4">
                <div className="mb-1 flex items-center gap-2">
                  <span className="font-medium">{v.nome}</span>
                  <span className="text-[12px] text-apagado">{v.formatacao}</span>
                </div>
                <div className="mb-3 text-[12px] text-suave">
                  {tamanhoLegivel(v.livre)} livres de {tamanhoLegivel(v.capacidade)}
                </div>
                <div className="flex gap-2">
                  <Botao principal onClick={() => setRegistrando(v)}>
                    {v.identificacao ? 'Cadastrar' : 'Registrar disco'}
                  </Botao>
                  <Botao onClick={() => s.ignorar(v.uuid, v.nome)}>Não é da produtora</Botao>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {s.discos.length === 0 ? (
        <div className="rounded-lg border border-borda bg-painel p-8 text-center text-suave">
          Nenhum disco registrado ainda. Conecte um HD ou SSD da produtora neste Mac.
        </div>
      ) : (
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Procurar projeto nos discos…"
          spellCheck={false}
          className={`${classeInput} mb-6 max-w-sm`}
        />
      )}

      {(['SSD', 'HD'] as TipoDisco[]).map((tipo) =>
        grupo(tipo).length ? (
          <section key={tipo} className="mb-8">
            <Titulo cor={tipo === 'SSD' ? 'bg-teal-400' : 'bg-amber-400'}>
              {tipo === 'SSD' ? 'SSDs' : 'HDs'} <span className="font-normal text-apagado">{grupo(tipo).length}</span>
            </Titulo>
            <div className="flex flex-col gap-3">
              {grupo(tipo).map((d) => (
                <CartaoDisco
                  key={d.id}
                  disco={d}
                  busca={busca}
                  projetoPorId={projetoPorId}
                  aoAbrir={() => aoAbrir(d.id)}
                  aoAbrirProjeto={aoAbrirProjeto}
                />
              ))}
            </div>
          </section>
        ) : null
      )}

      {s.ignoradosComNome.length > 0 && (
        <details className="mt-4 text-[12px] text-apagado">
          <summary className="cursor-pointer hover:text-suave">
            Discos marcados como “não é da produtora” neste Mac ({s.ignoradosComNome.length})
          </summary>
          <div className="mt-2 overflow-hidden rounded-lg border border-borda bg-painel">
            {s.ignoradosComNome.map((x) => (
              <div key={x.uuid} className="flex items-center gap-3 border-b border-borda/60 px-4 py-2 last:border-0">
                <span className="flex-1 text-suave">{x.nome}</span>
                <Botao onClick={() => s.deixarDeIgnorar(x.uuid)}>Voltar a mostrar</Botao>
              </div>
            ))}
          </div>
        </details>
      )}

      {registrando && <ModalRegistrar volume={registrando} aoFechar={() => setRegistrando(null)} />}
    </div>
  )
}

const MOSTRAR_POR_DISCO = 8

/** Um disco com espaço e os projetos que ele guarda, já visíveis. */
function CartaoDisco({
  disco: d,
  busca,
  projetoPorId,
  aoAbrir,
  aoAbrirProjeto
}: {
  disco: Disco
  busca: string
  projetoPorId: Map<string, ProjetoResumo>
  aoAbrir: () => void
  aoAbrirProjeto: (id: string) => void
}) {
  const s = useSincronizacao()
  const { porId } = useEquipe()
  const [tudo, setTudo] = useState(false)
  const chaveRecolhido = `director:disco-recolhido:${d.id}`
  const [recolhido, setRecolhido] = useState(() => localStorage.getItem(chaveRecolhido) === '1')
  const alternar = () => {
    localStorage.setItem(chaveRecolhido, recolhido ? '0' : '1')
    setRecolhido(!recolhido)
  }
  const conectado = !!s.volumeDoDisco(d.id)
  const quem = d.ultimo_scan_por ? porId.get(d.ultimo_scan_por)?.nome : null
  const lotando = d.capacidade_bytes && d.livre_bytes !== null && d.livre_bytes / d.capacidade_bytes < LIMITE_LIVRE
  const termo = busca.trim().toLowerCase()
  const copias = s.copias
    .filter((c) => c.disco_id === d.id && c.presente)
    .map((c) => ({ c, p: projetoPorId.get(c.projeto_id) }))
    .filter(({ p }) => !termo || `${p?.cliente?.nome ?? ''} ${p?.nome ?? ''}`.toLowerCase().includes(termo))
    .sort((a, b) => (a.p?.cliente?.nome ?? '').localeCompare(b.p?.cliente?.nome ?? '') || (a.p?.nome ?? '').localeCompare(b.p?.nome ?? ''))
  const total = s.copias.filter((c) => c.disco_id === d.id && c.presente).length
  const novas = conectado ? s.pastasNovas(d.id).length : 0
  const esquecido = discoEsquecido(d)
  if (termo && copias.length === 0) return null
  const mostradas = tudo || termo ? copias : copias.slice(0, MOSTRAR_POR_DISCO)
  const aberto = !recolhido || !!termo

  return (
    <div className={`overflow-hidden rounded-lg border border-borda bg-painel ${d.status !== 'ativo' ? 'opacity-60' : ''}`}>
      <div
        role="button"
        tabIndex={0}
        onClick={aoAbrir}
        onKeyDown={(e) => e.key === 'Enter' && aoAbrir()}
        className="flex w-full cursor-default items-center gap-4 px-4 py-3 text-left hover:bg-elevado/50"
      >
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${conectado ? 'bg-emerald-400' : 'bg-borda'}`}
          title={conectado ? 'Conectado neste Mac' : 'Não conectado aqui'}
        />
        <div className="w-52 min-w-0 shrink-0">
          <div className="flex items-center gap-2 font-semibold">
            <span className="truncate">{d.nome}</span>
            {d.status === 'defeito' && <span className="shrink-0 text-[11px] font-normal text-red-300">com defeito</span>}
            {d.status === 'inativo' && <span className="shrink-0 text-[11px] font-normal text-apagado">inativo</span>}
          </div>
          <div className="truncate text-[12px] text-apagado">{d.finalidade || d.marca || '—'}</div>
        </div>
        <div className="min-w-0 flex-1">
          <BarraEspaco capacidade={d.capacidade_bytes} livre={d.livre_bytes} />
          <div className={`mt-1 truncate text-[12px] ${lotando ? 'text-red-300' : 'text-suave'}`}>
            {d.capacidade_bytes
              ? `${tamanhoLegivel(d.livre_bytes)} livres de ${tamanhoLegivel(d.capacidade_bytes)}`
              : 'Espaço ainda não lido'}
            {lotando && ' · lotando'}
          </div>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation()
            alternar()
          }}
          title={aberto ? 'Recolher a lista de projetos' : 'Mostrar a lista de projetos'}
          className="flex w-32 shrink-0 items-center justify-end gap-1.5 rounded-md px-2 py-1 text-[12px] whitespace-nowrap text-suave hover:bg-elevado hover:text-texto"
        >
          {total} {total === 1 ? 'projeto' : 'projetos'}
          <span className={`text-[10px] transition-transform ${aberto ? 'rotate-180' : ''}`}>▾</span>
        </button>
        <div className="w-40 shrink-0 text-right text-[12px] whitespace-nowrap text-apagado">
          {conectado ? (
            <span className="text-emerald-300">conectado agora</span>
          ) : (
            <span
              className={esquecido ? 'text-amber-300' : ''}
              title={esquecido ? 'Faz mais de 6 meses que ninguém conecta este disco. Vale conectar para ver se ele ainda funciona.' : undefined}
            >
              visto {quando(d.ultimo_scan_em)}
              {quem && ` · ${quem.split(' ')[0]}`}
            </span>
          )}
        </div>
        <span className="shrink-0 text-apagado">›</span>
      </div>

      {aberto && mostradas.length > 0 && (
        <div className="grid grid-cols-2 gap-x-6 border-t border-borda/70 bg-fundo/40 px-4 py-2">
          {mostradas.map(({ c, p }) => (
            <button
              key={c.id}
              onClick={() => aoAbrirProjeto(c.projeto_id)}
              className="group flex min-w-0 items-center gap-2 rounded px-1 py-1 text-left hover:bg-elevado/60"
              title={c.caminho_relativo}
            >
              <span className={`h-3 w-1 shrink-0 rounded-full ${p ? BARRA_STATUS[p.status] : 'bg-borda'}`} />
              <span className="min-w-0 flex-1 truncate">
                <span className="text-apagado">{p?.cliente?.nome} · </span>
                <span className="group-hover:text-texto">{p?.nome ?? '…'}</span>
              </span>
              <span className={`shrink-0 text-[11px] ${c.estado === 'completo' ? 'text-emerald-300/80' : 'text-amber-300/80'}`}>
                {c.estado === 'completo' ? 'completa' : 'só bruto'}
              </span>
              <span className="w-16 shrink-0 text-right text-[11px] text-apagado">{tamanhoLegivel(c.tamanho_bytes)}</span>
            </button>
          ))}
        </div>
      )}
      {aberto && !termo && copias.length > MOSTRAR_POR_DISCO && (
        <button
          onClick={() => setTudo(!tudo)}
          className="w-full border-t border-borda/70 px-4 py-1.5 text-left text-[12px] text-suave hover:bg-elevado/50 hover:text-texto"
        >
          {tudo ? 'Mostrar menos' : `Ver todos os ${copias.length} projetos`}
        </button>
      )}
      {novas > 0 && (
        <button
          onClick={aoAbrir}
          className="w-full border-t border-borda/70 bg-sky-500/10 px-4 py-1.5 text-left text-[12px] text-sky-200 hover:bg-sky-500/15"
        >
          {novas} {novas === 1 ? 'pasta nova parece' : 'pastas novas parecem'} projeto. Abrir o disco para vincular ›
        </button>
      )}
      {aberto && total === 0 && novas === 0 && (
        <div className="border-t border-borda/70 px-4 py-2 text-[12px] text-apagado">
          Nenhuma pasta vinculada ainda.{conectado ? ' Abra o disco para vincular.' : ''}
        </div>
      )}
    </div>
  )
}


function Titulo({ cor, children }: { cor: string; children: ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 font-medium">
      <span className={`h-3 w-1 rounded-full ${cor}`} />
      {children}
    </h2>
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

// =====================================================================
// Detalhe do disco
// =====================================================================
type ProjetoResumo = { id: string; nome: string; status: StatusProjeto; cliente: { nome: string } | null }

function DetalheDisco({
  id,
  aoVoltar,
  aoAbrirProjeto
}: {
  id: string
  aoVoltar: () => void
  aoAbrirProjeto: (id: string) => void
}) {
  const s = useSincronizacao()
  const { perfil } = useSessao()
  const { pessoas, porId } = useEquipe()
  const disco = s.discos.find((d) => d.id === id)
  const volume = s.volumeDoDisco(id)
  const pastas = s.pastas.get(id) ?? []
  const copias = s.copias.filter((c) => c.disco_id === id)
  const [erro, setErro] = useState<string | null>(null)
  const [vinculando, setVinculando] = useState<PastaEncontrada | null>(null)
  const [todas, setTodas] = useState(false)
  const [busca, setBusca] = useState('')
  const h = useHistorico()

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

  const { dados: projetos } = useConsulta<ProjetoResumo[]>(
    () => supabase.from('projetos').select('id,nome,status,cliente:clientes(nome)'),
    [],
    ['projetos']
  )
  const projetoPorId = new Map((projetos ?? []).map((p) => [p.id, p]))

  const naoVinculadas = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return pastas
      .filter((p) => !p.projetoId && (todas || p.pareceProjeto))
      .filter((p) => !termo || p.caminho_relativo.toLowerCase().includes(termo))
      .sort((a, b) => Number(novasAqui.has(b.caminho_relativo)) - Number(novasAqui.has(a.caminho_relativo)))
  }, [pastas, todas, busca, novasAqui])

  if (!disco) return null
  const salvar = async (campos: Partial<Disco>) => {
    setErro(await h.editar('discos', id, campos, descrever(campos, disco.nome)))
    s.recarregarDiscos()
  }
  const quem = disco.ultimo_scan_por ? porId.get(disco.ultimo_scan_por)?.nome : null

  return (
    <div className="mx-auto w-full max-w-5xl p-8">
      <button onClick={aoVoltar} className="mb-4 text-suave hover:text-texto">
        ← Discos
      </button>
      <div className="mb-4 flex items-center gap-3">
        <PilulaTipo tipo={disco.tipo} />
        <h1 className="text-[22px] font-semibold tracking-tight">{disco.nome}</h1>
        {volume ? (
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">conectado</span>
        ) : (
          <span className="text-[12px] text-apagado">
            visto {quando(disco.ultimo_scan_em)}
            {quem && ` com ${quem}`}
          </span>
        )}
        <div className="flex-1" />
        {volume && (
          <>
            <Botao onClick={() => window.director.discos.mostrarNoFinder(volume.caminho, '')}>Abrir no Finder</Botao>
            <Botao onClick={() => s.reconferir(id)}>Conferir tamanhos agora</Botao>
          </>
        )}
      </div>

      <div className="mb-6 rounded-lg border border-borda bg-painel p-4">
        <BarraEspaco capacidade={disco.capacidade_bytes} livre={disco.livre_bytes} className="h-2.5" />
        <div className="mt-2 flex text-[12px] text-suave">
          <span>{tamanhoLegivel(disco.livre_bytes)} livres</span>
          <span className="flex-1" />
          <span>
            {tamanhoLegivel(disco.capacidade_bytes)} · {disco.formatacao || 'formatação desconhecida'}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-[110px_1fr_110px_1fr] items-center gap-x-4 gap-y-2.5">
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
          <div className="col-span-3">
            <CampoTexto valor={disco.observacoes} aoSalvar={(v) => salvar({ observacoes: v })} />
          </div>
        </div>
      </div>

      {erro && <div className="mb-4"><Mensagem tipo="erro">{erro}</Mensagem></div>}
      <StatusMedicao />

      <Secao titulo="Projetos neste disco" detalhe={copias.filter((c) => c.presente).length} className="mb-8">
        {copias.length === 0 && (
          <div className="p-4 text-suave">
            Nenhuma pasta vinculada ainda.{volume ? ' Vincule as pastas de projeto aí embaixo.' : ' Conecte o disco para vincular pastas.'}
          </div>
        )}
        {copias
          .sort((a, b) => a.caminho_relativo.localeCompare(b.caminho_relativo))
          .map((c) => {
            const p = projetoPorId.get(c.projeto_id)
            return (
              <div key={c.id} className={`flex items-center gap-4 px-4 py-2.5 ${c.presente ? '' : 'opacity-50'}`}>
                <div className="min-w-0 flex-1">
                  <button onClick={() => aoAbrirProjeto(c.projeto_id)} className="truncate text-left font-medium hover:text-destaque">
                    {p ? `${p.cliente?.nome ?? ''} · ${p.nome}` : '…'}
                  </button>
                  <div className="truncate font-mono text-[11px] text-apagado">{c.caminho_relativo}</div>
                </div>
                {!c.presente && <span className="text-[11px] text-red-300">não encontrada</span>}
                <span className="w-20 text-[12px] text-suave">{c.papel === 'trabalho' ? 'Trabalho' : 'Arquivo'}</span>
                <span className={`w-20 text-[12px] ${c.estado === 'completo' ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {c.estado === 'completo' ? 'Completa' : 'Só bruto'}
                  {c.parcial && ' (parte)'}
                </span>
                <span className="w-24 text-right text-[12px] text-suave">{tamanhoLegivel(c.tamanho_bytes)}</span>
                <span className="w-28 text-right text-[12px] whitespace-nowrap text-apagado">
                  {c.qtd_arquivos !== null ? `${c.qtd_arquivos.toLocaleString('pt-BR')} arquivos` : '—'}
                </span>
              </div>
            )
          })}
      </Secao>

      {volume && (
        <>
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
          <div className="max-h-[420px] overflow-auto rounded-lg border border-borda bg-painel">
            {naoVinculadas.length === 0 && <div className="p-4 text-suave">Nada por aqui.</div>}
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
        </>
      )}

      {perfil?.papel === 'admin' && (
        <div className="mt-12 border-t border-borda pt-4 text-[12px] text-apagado">
          Admin:{' '}
          <button
            className="text-red-300 hover:underline"
            onClick={async () => {
              if (!confirm(`Remover "${disco.nome}" do Director? As cópias registradas nele somem do app. Nada é apagado no disco.`)) return
              const falha = await escrever(supabase.from('discos').delete().eq('id', id))
              if (falha) setErro(falha)
              else {
                s.recarregarDiscos()
                aoVoltar()
              }
            }}
          >
            remover disco do Director
          </button>
        </div>
      )}

      {vinculando && volume && (
        <ModalVincular disco={disco} volume={volume} pasta={vinculando} aoFechar={() => setVinculando(null)} />
      )}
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
