// "Vincular em lote": todas as pastas sem vínculo de um disco conectado, cada uma com o
// projeto mais provável. Funciona em qualquer conexão do disco (não só na primeira):
// pastas já vinculadas simplesmente não aparecem. Nada é gravado sem a pessoa marcar e
// confirmar, e o lote inteiro pode ser desfeito logo depois.
import { useMemo, useState } from 'react'
import {
  discosNoTexto,
  semPastasDeAgrupar,
  sugerirVinculos,
  traduzirErro,
  type Certeza,
  type Disco,
  type EstadoCopia,
  type PapelCopia,
  type ProjetoParaSugestao,
  type VolumeExterno
} from '@director/core'
import { supabase } from './supabase'
import { useConsulta } from './dados'
import { useSincronizacao } from './sincronizacao'
import { useProjetos } from './Projetos'
import { desvincularCopia } from './Discos'
import { Botao, Mensagem, Modal, Seletor } from './ui'

type Linha = {
  caminho: string
  marcada: boolean
  projetoId: string | null
  papel: PapelCopia
  estado: EstadoCopia
  certeza: Certeza | null
  motivos: string[]
  candidatos: string[]
  orfao: boolean
}
type Feita = { id: string; projeto_id: string; disco_id: string; caminho_relativo: string; presente: boolean }

const ROTULO_CERTEZA: Record<Certeza, string> = { alta: 'certeza alta', media: 'certeza média', baixa: 'certeza baixa' }
const COR_CERTEZA: Record<Certeza, string> = {
  alta: 'bg-emerald-500/15 text-emerald-300',
  media: 'bg-amber-500/15 text-amber-300',
  baixa: 'bg-elevado text-apagado'
}

/** Quantas pastas deste disco têm sugestão de projeto (para o aviso na página do disco). */
export function useSugestoesDoDisco(disco: Disco | undefined) {
  const s = useSincronizacao()
  const { projetos } = useProjetos()
  const { dados: notas } = useConsulta<{ projeto_id: string; dados: { onde_monday?: { ssd?: string; hd?: string } } }[]>(
    () => supabase.from('atividades').select('projeto_id,dados').not('dados->onde_monday', 'is', null),
    [],
    [],
    'notas-onde-monday'
  )
  const pastas = disco ? s.pastas.get(disco.id) ?? [] : []
  return useMemo(() => {
    if (!disco || !projetos) return { sugestoes: [], semVinculo: [] }
    const citados = new Map<string, ProjetoParaSugestao['discosCitados']>()
    for (const n of notas ?? []) {
      const o = n.dados.onde_monday ?? {}
      citados.set(n.projeto_id, [...discosNoTexto(o.ssd ?? '', 'SSD'), ...discosNoTexto(o.hd ?? '', 'HD')])
    }
    const lista: ProjetoParaSugestao[] = projetos
      .filter((p) => p.status !== 'cancelado')
      .map((p) => ({ id: p.id, nome: p.nome, cliente: p.cliente?.nome ?? '', gravacao_inicio: p.gravacao_inicio, discosCitados: citados.get(p.id) }))
    const semVinculo = pastas.filter((p) => !p.projetoId)
    const sugestoes = semPastasDeAgrupar(sugerirVinculos(semVinculo, lista, disco.nome)).filter((x) => x.certeza)
    return { sugestoes, semVinculo }
  }, [disco, projetos, notas, pastas])
}

export function ModalVincularLote({ disco, volume, aoFechar }: { disco: Disco; volume: VolumeExterno; aoFechar: () => void }) {
  const s = useSincronizacao()
  const { projetos } = useProjetos()
  const { sugestoes, semVinculo } = useSugestoesDoDisco(disco)
  const [mostrarTodas, setMostrarTodas] = useState(false)
  const [busca, setBusca] = useState('')
  const [erros, setErros] = useState<Map<string, string>>(new Map())
  const [andamento, setAndamento] = useState<{ feitas: number; total: number } | null>(null)
  const [feitas, setFeitas] = useState<Feita[] | null>(null)
  const [desfazendo, setDesfazendo] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  const papelPadrao: PapelCopia = disco.tipo === 'SSD' ? 'trabalho' : 'arquivo'
  const estadoDe = (projetoId: string | null): EstadoCopia => {
    const st = projetos?.find((p) => p.id === projetoId)?.status
    return st === 'arquivado' || st === 'entregue' ? 'completo' : 'bruto'
  }

  // As linhas começam com a melhor sugestão; só as de certeza alta vêm marcadas.
  const [linhas, setLinhas] = useState<Map<string, Linha>>(() => new Map())
  const linhaDe = (caminho: string): Linha => {
    const ja = linhas.get(caminho)
    if (ja) return ja
    const sug = sugestoes.find((x) => x.caminho_relativo === caminho)
    const top = sug?.candidatos[0]?.projetoId ?? null
    return {
      caminho,
      marcada: sug?.certeza === 'alta',
      projetoId: top,
      papel: papelPadrao,
      estado: estadoDe(top),
      certeza: sug?.certeza ?? null,
      motivos: sug?.candidatos[0]?.motivos ?? [],
      candidatos: sug?.candidatos.map((c) => c.projetoId) ?? [],
      orfao: !!semVinculo.find((p) => p.caminho_relativo === caminho)?.vinculoOrfao
    }
  }
  const mudar = (caminho: string, campos: Partial<Linha>) =>
    setLinhas((antes) => new Map(antes).set(caminho, { ...linhaDe(caminho), ...campos }))

  const ordemCerteza = { alta: 0, media: 1, baixa: 2 }
  const caminhos = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    const base = mostrarTodas
      ? semVinculo.map((p) => p.caminho_relativo)
      : [...sugestoes]
          .sort((a, b) => ordemCerteza[a.certeza!] - ordemCerteza[b.certeza!] || a.caminho_relativo.localeCompare(b.caminho_relativo, 'pt-BR'))
          .map((x) => x.caminho_relativo)
    return base.filter((c) => !termo || c.toLowerCase().includes(termo))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mostrarTodas, sugestoes, semVinculo, busca])

  const nomeProjeto = (id: string) => {
    const p = projetos?.find((x) => x.id === id)
    return p ? `${p.cliente?.nome ? p.cliente.nome + ' — ' : ''}${p.nome}` : '…'
  }
  const todosProjetos = useMemo(
    () => [...(projetos ?? [])].filter((p) => p.status !== 'cancelado').sort((a, b) => nomeProjeto(a.id).localeCompare(nomeProjeto(b.id), 'pt-BR')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projetos]
  )
  const opcoesProjeto = (l: Linha) => {
    const primeiro = l.candidatos.map((id) => ({ id, nome: nomeProjeto(id) }))
    const resto = todosProjetos.filter((p) => !l.candidatos.includes(p.id)).map((p) => ({ id: p.id, nome: nomeProjeto(p.id) }))
    return [...primeiro, ...resto]
  }

  const marcadas = [...new Set([...sugestoes.map((x) => x.caminho_relativo), ...caminhos, ...linhas.keys()])].map(linhaDe).filter((l) => l.marcada && l.projetoId)

  async function vincularSelecionadas() {
    setAviso(null)
    setErros(new Map())
    const novas: Feita[] = []
    const falhas = new Map<string, string>()
    setAndamento({ feitas: 0, total: marcadas.length })
    for (const [i, l] of marcadas.entries()) {
      const projeto = projetos?.find((p) => p.id === l.projetoId)
      try {
        if (!projeto) throw new Error('Projeto não encontrado.')
        await window.director.discos.vincular(volume.caminho, l.caminho, { projeto_id: projeto.id, projeto_nome: projeto.nome }, l.orfao)
        const { data, error } = await supabase
          .from('copias')
          .upsert(
            { projeto_id: projeto.id, disco_id: disco.id, caminho_relativo: l.caminho, papel: l.papel, estado: l.estado, parcial: false, presente: true },
            { onConflict: 'disco_id,caminho_relativo' }
          )
          .select('id,projeto_id,disco_id,caminho_relativo,presente')
          .single()
        if (error) throw error
        novas.push(data as Feita)
      } catch (err) {
        const msg = err instanceof Error ? err.message : (err as { message?: string })?.message ?? String(err)
        const limpa = msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
        falhas.set(l.caminho, limpa.includes('JA_VINCULADA') ? 'Esta pasta já está vinculada a outro projeto.' : traduzirErro(limpa))
      }
      setAndamento({ feitas: i + 1, total: marcadas.length })
    }
    setAndamento(null)
    setErros(falhas)
    setFeitas(novas)
    s.recarregarCopias()
  }

  async function desfazer() {
    if (!feitas) return
    setDesfazendo(true)
    let falhas = 0
    for (const c of feitas) {
      try {
        await desvincularCopia(s, c)
      } catch {
        falhas++
      }
    }
    setDesfazendo(false)
    setFeitas(null)
    setLinhas(new Map())
    setAviso(falhas ? `${falhas} pasta(s) não puderam ser desvinculadas. Confira no projeto.` : 'Lote desfeito: nenhuma pasta ficou vinculada.')
    s.atualizar()
  }

  function fechar() {
    if (feitas?.length) s.atualizar() // relê as pastas e mede as novas cópias
    aoFechar()
  }

  // Depois de vincular: resumo e "Desfazer este lote".
  if (feitas) {
    return (
      <Modal titulo={`Vincular em lote · ${disco.nome}`} aoFechar={fechar} largura="max-w-2xl">
        <div className="flex flex-col gap-3">
          <Mensagem tipo={feitas.length ? 'ok' : 'aviso'}>
            {feitas.length} pasta{feitas.length === 1 ? '' : 's'} vinculada{feitas.length === 1 ? '' : 's'}.
            {erros.size > 0 && ` ${erros.size} não deu certo (veja abaixo).`} As cópias novas vão ser medidas em seguida.
          </Mensagem>
          {erros.size > 0 && (
            <div className="max-h-48 overflow-y-auto rounded-lg border border-borda bg-fundo p-3 text-[12px]">
              {[...erros].map(([caminho, msg]) => (
                <div key={caminho} className="py-0.5">
                  <span className="font-mono">{caminho}</span> <span className="text-red-300">— {msg}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            {feitas.length > 0 && (
              <Botao perigo onClick={desfazer} desabilitado={desfazendo}>
                {desfazendo ? 'Desfazendo…' : 'Desfazer este lote'}
              </Botao>
            )}
            <Botao principal onClick={fechar}>
              Concluir
            </Botao>
          </div>
        </div>
      </Modal>
    )
  }

  return (
    <Modal titulo={`Vincular em lote · ${disco.nome}`} aoFechar={fechar} largura="max-w-5xl">
      <div className="flex flex-col gap-3">
        <p className="text-[12px] leading-relaxed text-suave">
          Pastas deste disco que ainda não estão ligadas a um projeto, com o projeto mais provável (pela data no nome, pelo cliente, pelas
          palavras do nome e pela nota do Monday sobre o disco). Só as de <b>certeza alta</b> vêm marcadas. Confira, troque o projeto se
          precisar e clique em “Vincular”. Nada muda nos arquivos: o Director só grava o arquivinho de identificação em cada pasta marcada.
        </p>
        {aviso && <Mensagem tipo="ok">{aviso}</Mensagem>}
        <div className="flex items-center gap-2">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar pastas…"
            spellCheck={false}
            className="w-64 rounded-md border border-borda bg-fundo px-2.5 py-1 outline-none placeholder:text-apagado focus:border-destaque/70"
          />
          <Botao onClick={() => setMostrarTodas(!mostrarTodas)}>
            {mostrarTodas ? `Só as com sugestão (${sugestoes.length})` : `Ver todas sem vínculo (${semVinculo.length})`}
          </Botao>
          <span className="flex-1" />
          <button
            onClick={() => caminhos.forEach((c) => linhaDe(c).projetoId && mudar(c, { marcada: true }))}
            className="text-[12px] text-apagado hover:text-texto"
          >
            Marcar todas
          </button>
          <button onClick={() => caminhos.forEach((c) => mudar(c, { marcada: false }))} className="text-[12px] text-apagado hover:text-texto">
            Desmarcar todas
          </button>
        </div>

        <div className="max-h-[52vh] overflow-y-auto rounded-lg border border-borda bg-painel">
          {caminhos.length === 0 && (
            <div className="p-4 text-suave">
              {mostrarTodas ? 'Todas as pastas deste disco já estão vinculadas.' : 'Nenhuma pasta com sugestão. Use “Ver todas sem vínculo” para escolher à mão.'}
            </div>
          )}
          {caminhos.slice(0, 400).map((caminho) => {
            const l = linhaDe(caminho)
            return (
              <div key={caminho} className="flex items-start gap-3 border-b border-borda/60 px-3 py-2.5 last:border-0">
                <input
                  type="checkbox"
                  checked={l.marcada}
                  disabled={!l.projetoId}
                  onChange={(e) => mudar(caminho, { marcada: e.target.checked })}
                  className="mt-1 shrink-0 accent-[var(--color-destaque)]"
                  title={l.projetoId ? '' : 'Escolha um projeto primeiro'}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  {/* Linha 1: a pasta, com o nome inteiro (quebra a linha se for grande). */}
                  <div className="flex min-w-0 items-start gap-2">
                    <div className="min-w-0 flex-1 font-mono text-[12px] leading-snug [overflow-wrap:anywhere]" title={caminho}>
                      {caminho}
                    </div>
                    <button
                      onClick={() => window.director.discos.mostrarNoFinder(volume.caminho, caminho)}
                      className="shrink-0 text-[12px] text-apagado hover:text-texto"
                    >
                      Finder
                    </button>
                  </div>
                  {l.certeza && (
                    <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
                      <span className={`shrink-0 rounded px-1.5 py-px ${COR_CERTEZA[l.certeza]}`}>{ROTULO_CERTEZA[l.certeza]}</span>
                      <span className="truncate text-apagado" title={l.motivos.join(' · ')}>
                        {l.motivos.join(' · ')}
                      </span>
                    </div>
                  )}
                  {/* Linha 2: o projeto escolhido, com espaço para o nome inteiro. */}
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 text-apagado">→</span>
                    <Seletor<string>
                      valor={l.projetoId}
                      opcoes={opcoesProjeto(l)}
                      vazio="Escolher projeto…"
                      titulo={opcoesProjeto(l).find((o) => o.id === l.projetoId)?.nome}
                      aoMudar={(v) => mudar(caminho, { projetoId: v, marcada: !!v, estado: estadoDe(v) })}
                      className="h-[28px] min-w-0 flex-1 text-[12px]"
                    />
                    <Seletor<PapelCopia>
                      valor={l.papel}
                      opcoes={[
                        { id: 'trabalho', nome: 'Trabalho' },
                        { id: 'arquivo', nome: 'Arquivo' }
                      ]}
                      aoMudar={(v) => v && mudar(caminho, { papel: v })}
                      className="h-[28px] w-24 shrink-0 text-[12px]"
                    />
                    <Seletor<EstadoCopia>
                      valor={l.estado}
                      opcoes={[
                        { id: 'bruto', nome: 'Só bruto' },
                        { id: 'completo', nome: 'Completa' }
                      ]}
                      aoMudar={(v) => v && mudar(caminho, { estado: v })}
                      className={`h-[28px] w-24 shrink-0 text-[12px] ${l.estado === 'completo' ? 'text-emerald-300' : 'text-amber-300'}`}
                    />
                  </div>
                  {erros.get(caminho) && <div className="text-[11px] text-red-300">{erros.get(caminho)}</div>}
                </div>
              </div>
            )
          })}
          {caminhos.length > 400 && <div className="p-3 text-[12px] text-apagado">Mostrando 400 de {caminhos.length}. Use o filtro para achar as outras.</div>}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[12px] text-apagado">
            {andamento ? `Vinculando ${andamento.feitas} de ${andamento.total}…` : `${marcadas.length} marcada${marcadas.length === 1 ? '' : 's'}`}
          </span>
          <span className="flex-1" />
          <Botao onClick={fechar}>Cancelar</Botao>
          <Botao principal onClick={vincularSelecionadas} desabilitado={!marcadas.length || !!andamento}>
            {andamento ? 'Vinculando…' : `Vincular ${marcadas.length || ''} selecionada${marcadas.length === 1 ? '' : 's'}`.replace('  ', ' ')}
          </Botao>
        </div>
      </div>
    </Modal>
  )
}
