import type { ReactNode } from 'react'
import { LIMITE_LIVRE, tamanhoLegivel, type StatusProjeto } from '@director/core'
import { supabase } from './supabase'
import { useConsulta } from './dados'
import { useSincronizacao } from './sincronizacao'
import { problemasDasCopias } from './Copias'
import { PilulaTipo, quando } from './ui'
import { discoEsquecido } from './Discos'

type ProjetoAlerta = { id: string; nome: string; status: StatusProjeto; acervo: boolean; cliente: { nome: string } | null }

type Alertas = {
  copiaUnica: ProjetoAlerta[]
  semCopia: ProjetoAlerta[]
  semArquivo: ProjetoAlerta[]
  divergentes: ProjetoAlerta[]
  esquecidos: { id: string; nome: string; tipo: 'HD' | 'SSD'; visto: string | null }[]
  lotando: { disco: { id: string; nome: string; tipo: 'HD' | 'SSD'; livre: number | null; capacidade: number | null }; podemSair: ProjetoAlerta[] }[]
  total: number
}

/** Calcula todos os alertas de backup. Usado na tela e no contador do menu. */
export function useAlertas(): Alertas {
  const s = useSincronizacao()
  const { dados } = useConsulta<ProjetoAlerta[]>(
    () => supabase.from('projetos').select('id,nome,status,acervo,cliente:clientes(nome)'),
    [],
    ['projetos']
  )
  const projetos = dados ?? []
  const copiasDe = (id: string) => s.copias.filter((c) => c.projeto_id === id)

  const copiaUnica: ProjetoAlerta[] = []
  const semCopia: ProjetoAlerta[] = []
  const semArquivo: ProjetoAlerta[] = []
  const divergentes: ProjetoAlerta[] = []

  for (const p of projetos) {
    if (p.status === 'cancelado') continue
    const cs = copiasDe(p.id).filter((c) => c.presente)
    if (cs.length === 0) {
      if (['pos', 'entregue'].includes(p.status) && !p.acervo) semCopia.push(p)
      continue
    }
    if (new Set(cs.map((c) => c.disco_id)).size < 2) copiaUnica.push(p)
    if (['entregue', 'arquivado'].includes(p.status) && !cs.some((c) => c.papel === 'arquivo' && c.estado === 'completo'))
      semArquivo.push(p)
    if (problemasDasCopias(cs).some((x) => x.includes('diferentes'))) divergentes.push(p)
  }

  // SSDs lotando e o que pode sair deles com segurança.
  const lotando = s.discos
    .filter((d) => d.status === 'ativo' && d.capacidade_bytes && d.livre_bytes !== null && d.livre_bytes / d.capacidade_bytes < LIMITE_LIVRE)
    .map((d) => {
      const podemSair = s.copias
        .filter((c) => c.disco_id === d.id && c.presente)
        .map((c) => projetos.find((p) => p.id === c.projeto_id))
        .filter((p): p is ProjetoAlerta => !!p && ['entregue', 'arquivado'].includes(p.status))
        .filter((p) =>
          s.copias.some(
            (c) =>
              c.projeto_id === p.id &&
              c.disco_id !== d.id &&
              c.presente &&
              !c.parcial &&
              c.papel === 'arquivo' &&
              c.estado === 'completo' &&
              c.verificado_em
          )
        )
      return {
        disco: { id: d.id, nome: d.nome, tipo: d.tipo, livre: d.livre_bytes, capacidade: d.capacidade_bytes },
        podemSair
      }
    })

  // Discos que ninguém conecta há mais de 6 meses (HDs parados podem falhar sem ninguém perceber).
  const esquecidos = s.discos
    .filter(discoEsquecido)
    .sort((a, b) => (a.ultimo_scan_em ?? '').localeCompare(b.ultimo_scan_em ?? ''))
    .map((d) => ({ id: d.id, nome: d.nome, tipo: d.tipo, visto: d.ultimo_scan_em }))

  return {
    esquecidos,
    copiaUnica,
    semCopia,
    semArquivo,
    divergentes,
    lotando,
    total: semArquivo.length + divergentes.length + lotando.length + semCopia.length + esquecidos.length
  }
}

export function TelaAlertas({
  aoAbrirProjeto,
  aoAbrirDisco
}: {
  aoAbrirProjeto: (id: string) => void
  aoAbrirDisco: (id: string) => void
}) {
  const a = useAlertas()
  const nada = a.total === 0 && a.copiaUnica.length === 0

  const lista = (projetos: ProjetoAlerta[]) =>
    projetos.map((p) => (
      <button
        key={p.id}
        onClick={() => aoAbrirProjeto(p.id)}
        className="block w-full truncate border-b border-borda/60 px-4 py-2 text-left last:border-0 hover:bg-elevado/50"
      >
        <span className="text-apagado">{p.cliente?.nome} · </span>
        {p.nome}
      </button>
    ))

  return (
    <div className="mx-auto w-full max-w-4xl p-8">
      {nada && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-6 text-center text-emerald-200">
          Tudo em ordem com os backups.
        </div>
      )}

      {a.lotando.map(({ disco, podemSair }) => (
        <Grupo
          key={disco.id}
          cor="red"
          titulo={
            <span className="flex items-center gap-2">
              <PilulaTipo tipo={disco.tipo} /> {disco.nome} está lotando
              <span className="font-normal text-suave">
                ({tamanhoLegivel(disco.livre)} livres de {tamanhoLegivel(disco.capacidade)})
              </span>
            </span>
          }
          dica={
            podemSair.length
              ? 'Estes projetos estão entregues e têm cópia de arquivo completa e conferida em outro disco. Podem sair daqui com segurança (apague à mão, no Finder).'
              : 'Nenhum projeto deste disco está pronto para sair ainda (precisa estar entregue e com cópia de arquivo completa e conferida em outro disco).'
          }
        >
          {lista(podemSair)}
        </Grupo>
      ))}

      {a.semArquivo.length > 0 && (
        <Grupo cor="orange" titulo={`Entregues sem cópia de arquivo completa (${a.semArquivo.length})`} dica="Copie o projeto completo para o HD e marque a cópia como “Completa”.">
          {lista(a.semArquivo)}
        </Grupo>
      )}

      {a.divergentes.length > 0 && (
        <Grupo cor="orange" titulo={`Cópias que não batem (${a.divergentes.length})`} dica="Duas cópias completas com tamanho ou número de arquivos diferentes. Pode faltar algo em uma delas.">
          {lista(a.divergentes)}
        </Grupo>
      )}

      {a.semCopia.length > 0 && (
        <Grupo cor="amber" titulo={`Em pós ou entregues sem pasta vinculada (${a.semCopia.length})`} dica="O Director ainda não sabe em que disco estão. Vincule as pastas na tela Discos ou na página do projeto.">
          {lista(a.semCopia)}
        </Grupo>
      )}

      {a.esquecidos.length > 0 && (
        <Grupo
          cor="amber"
          titulo={`Discos sem conectar há mais de 6 meses (${a.esquecidos.length})`}
          dica="HD parado muito tempo pode falhar sem ninguém perceber. Conecte para o Director conferir se está tudo lá e se o disco ainda funciona."
        >
          {a.esquecidos.map((d) => (
            <button
              key={d.id}
              onClick={() => aoAbrirDisco(d.id)}
              className="flex w-full items-center gap-2 border-b border-borda/60 px-4 py-2 text-left last:border-0 hover:bg-elevado/50"
            >
              <PilulaTipo tipo={d.tipo} mini />
              <span className="flex-1 truncate">{d.nome}</span>
              <span className="text-[12px] text-apagado">visto {quando(d.visto)}</span>
            </button>
          ))}
        </Grupo>
      )}

      {a.copiaUnica.length > 0 && (
        <Grupo cor="zinc" titulo={`Projetos com cópia única (${a.copiaUnica.length})`} dica="Estão em um disco só. É o normal depois de limpar o SSD, mas significa que, se esse disco falhar, o projeto se perde.">
          {lista(a.copiaUnica)}
        </Grupo>
      )}
    </div>
  )
}

const CORES = {
  red: 'border-red-500/40 bg-red-500/5 [&_.barra]:bg-red-400',
  orange: 'border-orange-500/40 bg-orange-500/5 [&_.barra]:bg-orange-400',
  amber: 'border-amber-500/30 bg-amber-500/5 [&_.barra]:bg-amber-400',
  zinc: 'border-borda bg-painel [&_.barra]:bg-zinc-500'
}

function Grupo({ cor, titulo, dica, children }: { cor: keyof typeof CORES; titulo: ReactNode; dica: string; children: ReactNode }) {
  return (
    <section className={`mb-6 overflow-hidden rounded-lg border ${CORES[cor]}`}>
      <div className="flex items-start gap-3 px-4 py-3">
        <span className="barra mt-1 h-3 w-1 shrink-0 rounded-full" />
        <div>
          <div className="font-medium">{titulo}</div>
          <div className="mt-0.5 text-[12px] leading-relaxed text-suave">{dica}</div>
        </div>
      </div>
      <div className="border-t border-borda/60 bg-painel">{children}</div>
    </section>
  )
}
