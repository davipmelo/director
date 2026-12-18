// Código compartilhado entre o app desktop e a futura versão web.
// Aqui ficam tipos e regras de negócio. Nada que mexa em disco.

export const STATUS_PROJETO = [
  { id: 'planejamento', nome: 'Planejamento' },
  { id: 'producao', nome: 'Em produção' },
  { id: 'pos', nome: 'Em pós' },
  { id: 'entregue', nome: 'Entregue' },
  { id: 'arquivado', nome: 'Arquivado' },
  { id: 'cancelado', nome: 'Cancelado' }
] as const

export const STATUS_ETAPA = [
  { id: 'a_fazer', nome: 'A fazer' },
  { id: 'fazendo', nome: 'Fazendo' },
  { id: 'feito', nome: 'Feito' }
] as const

export const STATUS_ENTREGA = [
  { id: 'a_fazer', nome: 'A fazer' },
  { id: 'em_edicao', nome: 'Em edição' },
  { id: 'revisao_interna', nome: 'Revisão interna' },
  { id: 'com_cliente', nome: 'Com o cliente' },
  { id: 'alteracao', nome: 'Alteração' },
  { id: 'aprovada', nome: 'Aprovada' }
] as const

export type StatusProjeto = (typeof STATUS_PROJETO)[number]['id']
export type StatusEtapa = (typeof STATUS_ETAPA)[number]['id']
export type StatusEntrega = (typeof STATUS_ENTREGA)[number]['id']

/** Compara duas versões no formato 1.2.3. Retorna 1 se a > b, -1 se a < b, 0 se iguais. */
export function compararVersoes(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split('-')[0].split('.').map(Number)
  const pb = b.replace(/^v/, '').split('-')[0].split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const x = pa[i] || 0
    const y = pb[i] || 0
    if (x !== y) return x > y ? 1 : -1
  }
  return 0
}

/** Nome de pasta padrão do job: AAAA_MM_DD - Cliente - Nome do Projeto */
export function nomeDePasta(dataGravacao: Date, cliente: string, projeto: string): string {
  const d = dataGravacao
  const data = `${d.getFullYear()}_${String(d.getMonth() + 1).padStart(2, '0')}_${String(d.getDate()).padStart(2, '0')}`
  const limpar = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').replace(/\s+/g, ' ').trim()
  return `${data} - ${limpar(cliente)} - ${limpar(projeto)}`
}

/** Estados da checagem de atualização, compartilhados entre o processo principal e a interface. */
export type EstadoAtualizacao =
  | { tipo: 'ocioso' }
  | { tipo: 'verificando'; manual: boolean }
  | { tipo: 'atualizado'; versaoAtual: string; manual: boolean }
  | {
      tipo: 'disponivel'
      versaoAtual: string
      versaoNova: string
      novidades: string
      urlPagina: string
      simulacao: boolean
      /** Windows: o download começa sozinho. Mac: a pessoa clica em "Baixar". */
      downloadAutomatico: boolean
    }
  | { tipo: 'baixando'; versaoNova: string; progresso: number }
  | { tipo: 'baixado-mac'; versaoNova: string; caminho: string; simulacao: boolean }
  | { tipo: 'pronto-windows'; versaoNova: string }
  | { tipo: 'erro'; mensagem: string; manual: boolean }
export * from './supabase'
export * from './projetos'
export * from './discos'
export * from './sugestoes'
