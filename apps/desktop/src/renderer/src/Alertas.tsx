import { LIMITE_LIVRE, type Disco, type StatusProjeto } from '@director/core'
import { supabase } from './supabase'
import { useConsulta } from './dados'
import { useSincronizacao } from './sincronizacao'
import { problemasDasCopias } from './Copias'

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

/** Disco esquecido: ativo e sem ser conectado há mais de 6 meses. */
export const DIAS_DISCO_ESQUECIDO = 180
export function discoEsquecido(d: Disco): boolean {
  if (d.status !== 'ativo' || !d.ultimo_scan_em) return false
  return Date.now() - new Date(d.ultimo_scan_em).getTime() > DIAS_DISCO_ESQUECIDO * 86_400_000
}
