// Tipos e regras dos projetos (compartilhados com a futura versão web).
import type { StatusEntrega, StatusEtapa, StatusProjeto } from './index'

export type TipoTrabalho = 'foto' | 'video' | 'live' | 'outro'

export const TIPOS_TRABALHO: { id: TipoTrabalho; nome: string }[] = [
  { id: 'video', nome: 'Vídeo' },
  { id: 'foto', nome: 'Foto' },
  { id: 'live', nome: 'Live' },
  { id: 'outro', nome: 'Outro' }
]

export type Cliente = { id: string; nome: string }

export type Projeto = {
  id: string
  cliente_id: string
  nome: string
  tipos: TipoTrabalho[]
  gravacao_inicio: string | null
  gravacao_fim: string | null
  status: StatusProjeto
  gestor_id: string | null
  criativo_id: string | null
  acervo: boolean
  criado_em: string
  atualizado_em: string
}

export type Etapa = {
  id: string
  projeto_id: string
  nome: string
  status: StatusEtapa
  responsavel_id: string | null
  automatica: 'backup_bruto' | 'arquivamento' | null
  concluida_em: string | null
  ordem: number
}

export type Entrega = {
  id: string
  projeto_id: string
  nome: string
  formato: string
  responsavel_id: string | null
  prazo: string | null
  status: StatusEntrega
  rodadas_alteracao: number
  ordem: number
}

export type Modelo = { id: string; nome: string; etapas: { nome: string; automatica?: Etapa['automatica'] }[] }

export type Referencia = {
  id: string
  projeto_id: string
  titulo: string
  url: string
  adicionado_por: string | null
  criado_em: string
}

export type Atividade = {
  id: string
  projeto_id: string
  autor_id: string | null
  tipo: 'comentario' | 'evento'
  texto: string
  criado_em: string
}

/** Status considerados "em andamento" (aparecem por padrão na lista e no Meu trabalho). */
export const STATUS_ATIVOS: StatusProjeto[] = ['planejamento', 'producao', 'pos']

/** Prazo do projeto = prazo da próxima entrega ainda não aprovada. */
export function prazoDoProjeto(entregas: Entrega[]): string | null {
  const prazos = entregas
    .filter((e) => e.status !== 'aprovada' && e.prazo)
    .map((e) => e.prazo as string)
    .sort()
  return prazos[0] ?? null
}

/** Converte 'AAAA-MM-DD' em Date local (sem o problema de fuso). */
export function dataLocal(iso: string): Date {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(a, m - 1, d)
}

/** Dias entre hoje e a data (negativo = atrasado). */
export function diasAte(iso: string): number {
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  return Math.round((dataLocal(iso).getTime() - hoje.getTime()) / 86_400_000)
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** '2026-12-08' → '8 dez' (ou '8 dez 2025' se não for deste ano). */
export function dataCurta(iso: string | null): string {
  if (!iso) return ''
  const d = dataLocal(iso)
  const ano = d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`
  return `${d.getDate()} ${MESES[d.getMonth()]}${ano}`
}

/** Texto amigável para um prazo: "hoje", "amanhã", "em 3 dias", "atrasado 2 dias". */
export function textoPrazo(iso: string | null): string {
  if (!iso) return ''
  const dias = diasAte(iso)
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'amanhã'
  if (dias === -1) return 'ontem'
  if (dias < 0) return `atrasado ${-dias} dias`
  if (dias <= 7) return `em ${dias} dias`
  return dataCurta(iso)
}
