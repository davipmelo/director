// Tipos e regras dos discos e cópias.

export type TipoDisco = 'HD' | 'SSD'
export type StatusDisco = 'ativo' | 'inativo' | 'defeito'
export type PapelCopia = 'trabalho' | 'arquivo'
export type EstadoCopia = 'bruto' | 'completo'

/** Conteúdo do arquivo oculto .director-disk.json na raiz do disco. */
export type IdentificacaoDisco = { director?: 1; id: string; nome: string; tipo: TipoDisco }

/** Conteúdo do arquivo oculto .director.json dentro da pasta do projeto. */
export type IdentificacaoPasta = { director?: 1; projeto_id: string; projeto_nome: string }

/** Disco conectado agora neste Mac. */
export type VolumeExterno = {
  caminho: string
  nome: string
  uuid: string
  formatacao: string
  capacidade: number
  livre: number
  gravavel: boolean
  identificacao: IdentificacaoDisco | null
  /** O macOS não deixou o Director ler o disco (falta a permissão "Volumes removíveis"). */
  semPermissao?: boolean
  /** Reconhecido pelo número de série do volume, sem ler o arquivo de identificação. Nada é lido nem gravado nele. */
  porSerie?: boolean
}

export type PastaEncontrada = {
  caminho_relativo: string
  nome: string
  nivel: number
  pareceProjeto: boolean
  projetoId: string | null
  /** Tinha um .director.json de um projeto que foi excluído: conta como pasta sem vínculo. */
  vinculoOrfao?: boolean
}

export type Disco = {
  id: string
  nome: string
  tipo: TipoDisco
  marca: string
  finalidade: string
  dono_id: string | null
  status: StatusDisco
  formatacao: string
  capacidade_bytes: number | null
  livre_bytes: number | null
  volume_uuid: string | null
  ultimo_scan_em: string | null
  ultimo_scan_por: string | null
  observacoes: string
}

export type Copia = {
  id: string
  projeto_id: string
  disco_id: string
  caminho_relativo: string
  papel: PapelCopia
  estado: EstadoCopia
  parcial: boolean
  tamanho_bytes: number | null
  qtd_arquivos: number | null
  presente: boolean
  visto_em: string
  verificado_em: string | null
  verificado_por: string | null
}

/** Abaixo disso o SSD é considerado "lotando". */
export const LIMITE_LIVRE = 0.15

/** 1234567890 → "1,23 GB" (base 1000, como o Finder). */
export function tamanhoLegivel(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '—'
  const unidades = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = bytes
  let i = 0
  while (v >= 1000 && i < unidades.length - 1) {
    v /= 1000
    i++
  }
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 && i > 0 ? 2 : v < 100 ? 1 : 0 })} ${unidades[i]}`
}

/** Tenta ler "AAAA_MM_DD - Cliente - Projeto" do nome da pasta. */
export function lerNomeDePasta(nome: string): { data: string | null; cliente: string; projeto: string } {
  const m = nome.match(/^(\d{4})_(\d{2})_(\d{2})\s*-\s*(.+)$/)
  if (!m) return { data: null, cliente: '', projeto: nome.trim() }
  const [, a, mes, d, resto] = m
  const valida = Number(mes) >= 1 && Number(mes) <= 12 && Number(d) >= 1 && Number(d) <= 31
  const partes = resto.split(/\s+-\s+/)
  return {
    data: valida ? `${a}-${mes}-${d}` : null,
    cliente: partes.length > 1 ? partes[0].trim() : '',
    projeto: (partes.length > 1 ? partes.slice(1).join(' - ') : resto).trim()
  }
}
