import { useRef, useState } from 'react'
import { tamanhoLegivel, type Copia, type EstadoCopia, type PapelCopia } from '@director/core'
import { useEquipe } from './dados'
import { useSincronizacao } from './sincronizacao'
import { Alerta, Botao, Dica, Mensagem, MenuFlutuante, PilulaTipo, Seletor, quando } from './ui'
import { ModalEscolherPasta, desvincularCopia } from './Discos'
import { descrever, useHistorico } from './historico'
import { copiar, useMenuContexto } from './menuContexto'

/** Problemas de backup de um projeto, a partir das cópias. */
export function problemasDasCopias(copias: Copia[]): string[] {
  const presentes = copias.filter((c) => c.presente)
  const problemas: string[] = []
  const discosDistintos = new Set(presentes.map((c) => c.disco_id))
  if (presentes.length > 0 && discosDistintos.size < 2) problemas.push('Cópia única: o projeto só está em um disco.')
  const medidas = presentes.filter((c) => !c.parcial && c.estado === 'completo' && c.tamanho_bytes !== null)
  for (let i = 0; i < medidas.length; i++)
    for (let j = i + 1; j < medidas.length; j++)
      if (medidas[i].tamanho_bytes !== medidas[j].tamanho_bytes || medidas[i].qtd_arquivos !== medidas[j].qtd_arquivos) {
        problemas.push('Cópias completas com tamanho ou quantidade de arquivos diferentes.')
        i = medidas.length
        break
      }
  if (presentes.some((c) => c.parcial)) problemas.push('Há cópia dividida em partes: confira à mão se está tudo lá.')
  return problemas
}

/**
 * Cartão "Onde está" na tela do projeto (ao lado dos dados). Os problemas de backup
 * aparecem como um "!" discreto no título; o detalhe vem ao passar o mouse.
 */
export function Copias({ projeto }: { projeto: { id: string; nome: string; status: string } }) {
  const s = useSincronizacao()
  const { porId } = useEquipe()
  const [erro, setErro] = useState<string | null>(null)
  const [vinculando, setVinculando] = useState(false)
  const abrirMenu = useMenuContexto()
  const copias = s.copias.filter((c) => c.projeto_id === projeto.id)
  // O cartão mostra uma cópia por vez (as encontradas primeiro, SSD antes de HD); "+X" mostra as outras.
  const tipoDe = (c: Copia) => s.discos.find((d) => d.id === c.disco_id)?.tipo
  const nomeDe = (c: Copia) => s.discos.find((d) => d.id === c.disco_id)?.nome ?? ''
  const ordenadas = [...copias].sort(
    (a, b) =>
      Number(b.presente) - Number(a.presente) ||
      Number(tipoDe(b) === 'SSD') - Number(tipoDe(a) === 'SSD') ||
      nomeDe(a).localeCompare(nomeDe(b), 'pt-BR', { numeric: true })
  )
  const [escolhidaId, setEscolhidaId] = useState<string | null>(null)
  const mostrada = ordenadas.find((c) => c.id === escolhidaId) ?? ordenadas[0]
  const outras = ordenadas.filter((c) => c !== mostrada)

  // Função (não componente) para não recriar o cartão a cada atualização.
  function copiaMostrada(c: Copia) {
    const disco = s.discos.find((d) => d.id === c.disco_id)
    const volume = disco ? s.volumeDoDisco(disco.id) : undefined
    const outro = disco ? s.comQuem(disco.id) : null
    const comOutro = outro ? (porId.get(outro)?.nome.split(' ')[0] ?? 'outra pessoa') : null
    const medindoAgora = s.medindo?.copiaId === c.id
    return (
      <div
        className="px-4 pt-4 pb-3.5"
        onContextMenu={(ev) =>
          abrirMenu(ev, [
            c.presente && !!volume && { rotulo: 'Mostrar no Finder', aoClicar: () => window.director.discos.mostrarNoFinder(volume!.caminho, c.caminho_relativo) },
            { rotulo: 'Copiar caminho da pasta', aoClicar: () => copiar(c.caminho_relativo) },
            !c.presente && s.disponivel && { rotulo: 'Localizar pasta…', aoClicar: () => setVinculando(true) },
            'separador',
            {
              rotulo: 'Papel',
              submenu: [
                { rotulo: 'Trabalho', marcado: c.papel === 'trabalho', aoClicar: () => salvar(c.id, { papel: 'trabalho' }) },
                { rotulo: 'Arquivo', marcado: c.papel === 'arquivo', aoClicar: () => salvar(c.id, { papel: 'arquivo' }) }
              ]
            },
            {
              rotulo: 'O que tem nela',
              submenu: [
                { rotulo: 'Só bruto', marcado: c.estado === 'bruto', aoClicar: () => salvar(c.id, { estado: 'bruto' }) },
                { rotulo: 'Completa', marcado: c.estado === 'completo', aoClicar: () => salvar(c.id, { estado: 'completo' }) }
              ]
            },
            'separador',
            {
              rotulo: 'Desvincular esta pasta…',
              aoClicar: async () => {
                const nomeDisco = disco?.nome ?? 'disco'
                if (!confirm(`Desvincular a pasta de "${projeto.nome}" no ${nomeDisco}?\n\nA pasta e os arquivos ficam como estão; só o vínculo com o projeto sai.`)) return
                setErro(null)
                try {
                  await desvincularCopia(s, c)
                } catch (err) {
                  setErro(err instanceof Error ? err.message : String(err))
                }
              }
            }
          ])
        }
      >
        {/* 1ª linha: disco, nome, outras cópias e tamanho */}
        <div className="flex items-center gap-2">
          {disco && <PilulaTipo tipo={disco.tipo} />}
          <Dica
            className="min-w-0"
            texto={
              <>
                <div className="font-mono text-[11px] break-all">{c.caminho_relativo}</div>
                <div className="mt-1 text-apagado">
                  {c.presente ? 'conferida' : 'não encontrada na leitura'} {quando(c.verificado_em)}
                  {c.verificado_por && ` por ${porId.get(c.verificado_por)?.nome.split(' ')[0] ?? '?'}`}
                </div>
              </>
            }
          >
            <span className={`truncate font-medium ${c.presente ? '' : 'text-apagado line-through'}`}>{disco?.nome ?? '…'}</span>
          </Dica>
          {(volume || comOutro) && (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" title={comOutro ? `Conectado agora com ${comOutro}` : 'Conectado agora'} />
          )}
          {outras.length > 0 && <OutrasCopias outras={outras} aoEscolher={setEscolhidaId} />}
          <span className="flex-1" />
          <span className="shrink-0 text-[12px] text-suave tabular-nums">
            {!c.presente ? (
              <span className="text-red-300">não encontrada</span>
            ) : medindoAgora ? (
              <span className="text-destaque">conferindo…</span>
            ) : (
              tamanhoLegivel(c.tamanho_bytes)
            )}
          </span>
        </div>
        {/* 2ª linha: papel e o que tem nela */}
        <div className="mt-4 flex items-center gap-2">
          <Seletor<PapelCopia>
            valor={c.papel}
            opcoes={[
              { id: 'trabalho', nome: 'Trabalho' },
              { id: 'arquivo', nome: 'Arquivo' }
            ]}
            aoMudar={(v) => v && salvar(c.id, { papel: v })}
            className="h-[28px] text-[12px]"
          />
          <Seletor<EstadoCopia>
            valor={c.estado}
            opcoes={[
              { id: 'bruto', nome: 'Só bruto' },
              { id: 'completo', nome: 'Completa' }
            ]}
            aoMudar={(v) => v && salvar(c.id, { estado: v })}
            className={`h-[28px] text-[12px] ${c.estado === 'completo' ? 'text-emerald-300' : 'text-amber-300'}`}
          />
        </div>
        {/* 3ª linha: só parte e Finder */}
        <div className="mt-2 flex items-center gap-2">
          <button
            role="checkbox"
            aria-checked={c.parcial}
            onClick={() => salvar(c.id, { parcial: !c.parcial })}
            title="Marque se esta pasta tem só uma parte do projeto"
            className={`flex h-[28px] items-center gap-1.5 rounded-md border px-2 text-[12px] ${
              c.parcial ? 'border-amber-500/40 bg-amber-500/10 text-amber-300' : 'border-borda bg-painel text-suave hover:border-apagado'
            }`}
          >
            <span
              className={`flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border text-[9px] leading-none ${
                c.parcial ? 'border-amber-400 bg-amber-400 text-black' : 'border-apagado'
              }`}
            >
              {c.parcial && '✓'}
            </span>
            Só parte
          </button>
          {c.presente && volume ? (
            <Botao onClick={() => window.director.discos.mostrarNoFinder(volume.caminho, c.caminho_relativo)} className="h-[28px] px-2 text-[12px]">
              Mostrar no Finder
            </Botao>
          ) : (
            !c.presente &&
            s.disponivel && (
              <Botao onClick={() => setVinculando(true)} className="h-[28px] px-2 text-[12px]">
                Localizar pasta
              </Botao>
            )
          )}
        </div>
      </div>
    )
  }
  const problemas = problemasDasCopias(copias)
  if (['entregue', 'arquivado'].includes(projeto.status) && !copias.some((c) => c.presente && c.papel === 'arquivo' && c.estado === 'completo'))
    problemas.unshift('Projeto entregue, mas ainda sem cópia de arquivo completa num HD.')

  const h = useHistorico()
  async function salvar(id: string, campos: Partial<Copia>) {
    const disco = s.discos.find((d) => d.id === copias.find((c) => c.id === id)?.disco_id)
    setErro(await h.editar('copias', id, campos, descrever(campos, `${projeto.nome} em ${disco?.nome ?? 'disco'}`)))
    s.recarregarCopias()
  }

  return (
    <section className="flex-1 overflow-hidden rounded-lg border border-borda bg-painel">
      <div className="flex h-10 items-center gap-2 border-b border-borda bg-elevado/40 px-3.5">
        <h2 className="font-semibold">Onde está</h2>
        {problemas.length > 0 && (
          <Alerta
            texto={
              <ol className="flex flex-col gap-1">
                {problemas.map((p, i) => (
                  <li key={p} className="flex gap-1.5">
                    <span className="shrink-0 text-apagado tabular-nums">{i + 1}.</span>
                    <span>{p}</span>
                  </li>
                ))}
              </ol>
            }
          />
        )}
        <div className="flex-1" />
        {s.disponivel && (
          <button onClick={() => setVinculando(true)} className="rounded-md px-1.5 py-0.5 text-[12px] text-destaque hover:bg-elevado">
            + Vincular pasta
          </button>
        )}
      </div>
      {erro && (
        <div className="p-2">
          <Mensagem tipo="erro">{erro}</Mensagem>
        </div>
      )}
      {copias.length === 0 && (
        <div className="px-3.5 py-3 text-[12px] leading-relaxed text-apagado">
          Ainda não sabemos em que disco está. {s.disponivel ? 'Conecte o disco e use “Vincular pasta”.' : 'Vincule a pasta num Mac.'}
        </div>
      )}
      {mostrada && copiaMostrada(mostrada)}
      {vinculando && <ModalEscolherPasta projeto={projeto} aoFechar={() => setVinculando(false)} />}
    </section>
  )
}

/** "+2": as outras cópias do projeto. Passe o mouse para ver; clique numa para mostrá-la no cartão. */
function OutrasCopias({ outras, aoEscolher }: { outras: Copia[]; aoEscolher: (id: string) => void }) {
  const s = useSincronizacao()
  const ref = useRef<HTMLButtonElement>(null)
  const [aberto, setAberto] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const abrir = () => {
    window.clearTimeout(timer.current)
    setAberto(true)
  }
  const fecharLogo = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAberto(false), 180)
  }
  return (
    <>
      <button
        ref={ref}
        onMouseEnter={abrir}
        onMouseLeave={fecharLogo}
        onClick={abrir}
        className="shrink-0 rounded-md bg-elevado px-1.5 py-px text-[12px] text-suave tabular-nums hover:text-texto"
      >
        +{outras.length}
      </button>
      <MenuFlutuante ancora={ref} aberto={aberto} aoFechar={() => setAberto(false)} largura={220}>
        {(fechar) => (
          <div onMouseEnter={abrir} onMouseLeave={fecharLogo} className="py-1">
            <div className="px-3 pt-1 pb-1 text-[11px] font-semibold tracking-wide text-apagado uppercase">Também está em</div>
            {outras.map((c) => {
              const d = s.discos.find((x) => x.id === c.disco_id)
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    fechar()
                    aoEscolher(c.id)
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-destaque/20 ${c.presente ? '' : 'opacity-50'}`}
                >
                  {d && <PilulaTipo tipo={d.tipo} mini />}
                  <span className="min-w-0 flex-1 truncate">{d?.nome ?? '…'}</span>
                  <span className="shrink-0 text-[11px] text-apagado tabular-nums">
                    {c.presente ? tamanhoLegivel(c.tamanho_bytes) : 'não encontrada'}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </MenuFlutuante>
    </>
  )
}
