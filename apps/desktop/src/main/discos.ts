// Leitura dos discos externos (só no Mac).
//
// REGRA DE OURO: este arquivo NUNCA apaga, move ou renomeia material da produtora.
// As únicas escritas possíveis são dois arquivinhos de identificação,
// sempre por ação explícita da pessoa no app:
//   · .director-disk.json  na raiz do disco   (registrar disco)
//   · .director.json       dentro de uma pasta (vincular pasta a projeto)
// Eles são criados com a opção "wx", que falha se o arquivo já existir,
// então nada é sobrescrito sem um pedido explícito de "substituir".
// A única remoção possível é a do próprio .director.json ao "desvincular", e só
// quando ele é um arquivo comum que aponta para o projeto informado.

import { BrowserWindow, dialog, shell } from 'electron'
import { tratar } from './seguranca'
import { execFile, spawn } from 'node:child_process'
import { promises as fsp, realpathSync, watch, statfsSync, type FSWatcher } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import type {
  IdentificacaoDisco,
  IdentificacaoPasta,
  PastaEncontrada,
  VolumeExterno
} from '@director/core'

const RAIZ_VOLUMES = '/Volumes'
const ARQUIVO_DISCO = '.director-disk.json'
const ARQUIVO_PASTA = '.director.json'
const PROFUNDIDADE_MAXIMA = 4
const IGNORAR = new Set([
  '$RECYCLE.BIN',
  'System Volume Information',
  'Library',
  'Applications',
  'Backups.backupdb'
])

const ehMac = process.platform === 'darwin'

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
function executar(comando: string, argumentos: string[]): Promise<string> {
  return new Promise((ok, falha) => {
    execFile(comando, argumentos, { maxBuffer: 4 * 1024 * 1024 }, (erro, saida) =>
      erro ? falha(erro) : ok(saida)
    )
  })
}

/** Converte a saída plist do diskutil em objeto, usando o plutil do próprio macOS. */
function plistParaJson(plist: string): Promise<Record<string, unknown>> {
  return new Promise((ok, falha) => {
    const p = spawn('plutil', ['-convert', 'json', '-o', '-', '--', '-'])
    let saida = ''
    p.stdout.on('data', (d) => (saida += d))
    p.on('error', falha)
    p.on('close', (codigo) => {
      if (codigo !== 0) return falha(new Error('plutil falhou'))
      try {
        ok(JSON.parse(saida))
      } catch (e) {
        falha(e)
      }
    })
    p.stdin.end(plist)
  })
}

/**
 * Garante que o caminho fica dentro de um disco externo.
 * Confere o texto (contra "../") e também o caminho real, seguindo atalhos: o
 * "Macintosh HD" aparece em /Volumes mas aponta para o disco do próprio Mac, e um
 * atalho dentro do disco poderia levar para fora dele.
 */
function dentroDoVolume(volume: string, relativo: string): string {
  const base = resolve(RAIZ_VOLUMES, volume.replace(/^\/Volumes\//, ''))
  if (!base.startsWith(RAIZ_VOLUMES + sep) || base.slice(RAIZ_VOLUMES.length + 1).includes(sep))
    throw new Error('Volume inválido.')
  const alvo = resolve(base, relativo || '.')
  if (alvo !== base && !alvo.startsWith(base + sep)) throw new Error('Caminho fora do disco.')

  const baseReal = realpathSync(base)
  if (!baseReal.startsWith(RAIZ_VOLUMES + sep)) throw new Error('Este não é um disco externo.')
  let alvoReal: string
  try {
    alvoReal = realpathSync(alvo)
  } catch {
    alvoReal = join(realpathSync(dirname(alvo)), basename(alvo)) // arquivo ainda não existe
  }
  if (alvoReal !== baseReal && !alvoReal.startsWith(baseReal + sep)) throw new Error('Caminho fora do disco.')
  return alvo
}

async function lerJson<T>(caminho: string): Promise<T | null> {
  try {
    const texto = await fsp.readFile(caminho, 'utf8')
    const dados = JSON.parse(texto)
    return dados && dados.director === 1 ? (dados as T) : null
  } catch {
    return null
  }
}

/** Erro de "o macOS não deixou" (permissão de Volumes removíveis negada ou não dada). */
const ehSemPermissao = (e: unknown) => ['EPERM', 'EACCES'].includes(String((e as NodeJS.ErrnoException)?.code))

/**
 * Lê o arquivo de identificação do disco. Diferencia "não tem arquivo" de "o Mac não deixou ler":
 * sem a permissão, o disco não pode aparecer como novo (ele pode já estar registrado).
 */
async function lerIdentificacao(caminho: string): Promise<{ identificacao: IdentificacaoDisco | null; semPermissao: boolean }> {
  try {
    const dados = JSON.parse(await fsp.readFile(join(caminho, ARQUIVO_DISCO), 'utf8'))
    return { identificacao: dados && dados.director === 1 ? (dados as IdentificacaoDisco) : null, semPermissao: false }
  } catch (e) {
    if (ehSemPermissao(e)) return { identificacao: null, semPermissao: true }
    // Sem o arquivo: confere se dá para abrir a raiz do disco (sem permissão, às vezes o erro vem como "não existe").
    try {
      await fsp.readdir(caminho)
    } catch (e2) {
      if (ehSemPermissao(e2)) return { identificacao: null, semPermissao: true }
    }
    return { identificacao: null, semPermissao: false }
  }
}

// ---------------------------------------------------------------------
// Volumes conectados
// ---------------------------------------------------------------------
export async function listarVolumes(): Promise<VolumeExterno[]> {
  if (!ehMac) return []
  let nomes: string[] = []
  try {
    nomes = await fsp.readdir(RAIZ_VOLUMES)
  } catch {
    return []
  }

  const volumes: VolumeExterno[] = []
  for (const nome of nomes) {
    if (nome.startsWith('.')) continue
    const caminho = join(RAIZ_VOLUMES, nome)
    try {
      if ((await fsp.realpath(caminho)) === '/') continue // é o disco do próprio Mac
      const info = await plistParaJson(await executar('diskutil', ['info', '-plist', caminho]))
      if (info.Internal === true) continue
      if (String(info.BusProtocol ?? '').toLowerCase().includes('disk image')) continue

      let capacidade = Number(info.TotalSize) || 0
      let livre = Number(info.FreeSpace) || Number(info.APFSContainerFree) || 0
      try {
        const s = statfsSync(caminho)
        capacidade = s.blocks * s.bsize || capacidade
        livre = s.bavail * s.bsize
      } catch {
        /* usa o valor do diskutil */
      }

      volumes.push({
        caminho,
        nome,
        uuid: String(info.VolumeUUID ?? ''),
        formatacao: String(info.FilesystemName ?? info.FilesystemType ?? ''),
        capacidade,
        livre,
        gravavel: info.WritableVolume !== false,
        ...(await lerIdentificacao(caminho))
      })
    } catch {
      /* volume sumiu no meio da leitura ou não é um disco: ignora */
    }
  }
  return volumes
}

// ---------------------------------------------------------------------
// Registrar disco: grava o .director-disk.json (nunca sobrescreve)
// ---------------------------------------------------------------------
export async function registrarDisco(caminhoVolume: string, ident: IdentificacaoDisco): Promise<void> {
  const alvo = join(dentroDoVolume(caminhoVolume, ''), ARQUIVO_DISCO)
  const existente = await lerJson<IdentificacaoDisco>(alvo)
  if (existente) throw new Error(`Este disco já está identificado como "${existente.nome}".`)
  const conteudo = JSON.stringify({ ...ident, director: 1 }, null, 2) + '\n'
  try {
    await fsp.writeFile(alvo, conteudo, { flag: 'wx' })
  } catch (e) {
    const codigo = (e as NodeJS.ErrnoException).code
    if (codigo === 'EROFS' || codigo === 'EACCES' || codigo === 'EPERM')
      throw new Error('O disco está protegido contra gravação (ex.: NTFS no Mac). Não foi possível identificá-lo.')
    if (codigo === 'EEXIST') throw new Error('Já existe um arquivo de identificação neste disco.')
    throw e
  }
}

// ---------------------------------------------------------------------
// Procurar pastas
// ---------------------------------------------------------------------
// Duas coisas acontecem na mesma passada:
//   1. Achar as pastas vinculadas (.director.json) em QUALQUER profundidade,
//      para que renomear ou mover a pasta dentro do disco não a "perca".
//   2. Listar as pastas até 4 níveis, para sugerir e escolher na tela.
// Não entra em pastas vinculadas nem em pastas que parecem projeto
// (o que está dentro delas é material do projeto).

/** "AAAA_MM_DD - Cliente - Projeto": nome no padrão da produtora. */
const PADRAO_PROJETO = /^\d{4}_\d{2}_\d{2}\s*-\s*\S/
/** Nomes típicos de subpasta interna de projeto, depois do número ("01 - Projeto", "02 - Vídeos"…). */
const NOMES_SUBPASTA =
  /^(finalizad[oa]s?|projetos?|videos?|trilhas?|diversos?|audios?|brutos?|fotos?|grafismos?|legendas?|renders?|exports?|assets?)\b/
const PACOTES = /\.(app|photoslibrary|fcpbundle|lrdata|aplibrary|bundle|framework|plugin|dvr)$/i
const LIMITE_VISITAS = 40000 // teto de pastas abertas por disco, para nunca travar

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** "01 - Projeto", "02-Vídeos", "00 - Finalizados" → true; "10 - Outubro" → false. */
export function ehSubpastaDeProjeto(nome: string): boolean {
  const m = nome.match(/^\d{2}\s*-\s*(.+)$/)
  return !!m && NOMES_SUBPASTA.test(normalizar(m[1]))
}

export async function procurarPastas(caminhoVolume: string): Promise<PastaEncontrada[]> {
  const raiz = dentroDoVolume(caminhoVolume, '')
  const encontradas: PastaEncontrada[] = []
  // Cada item da fila é uma pasta a abrir; `indice` aponta para a entrada dela em `encontradas` (-1 = não listada).
  const fila: { relativo: string; nivel: number; indice: number }[] = [{ relativo: '', nivel: 0, indice: -1 }]
  let visitas = 0

  while (fila.length && visitas < LIMITE_VISITAS) {
    const { relativo, nivel, indice } = fila.shift()!
    visitas++
    // Dá um respiro para o app não travar em discos com muitas pastas.
    if (visitas % 300 === 0) await new Promise((r) => setImmediate(r))
    let itens
    try {
      itens = await fsp.readdir(join(raiz, relativo), { withFileTypes: true })
    } catch {
      continue
    }
    const subpastas = itens.filter(
      (item) =>
        item.isDirectory() && // ignora arquivos e atalhos (symlinks)
        !item.name.startsWith('.') &&
        !IGNORAR.has(item.name) &&
        !PACOTES.test(item.name)
    )
    const filhas = await Promise.all(
      subpastas.map(async (item) => {
        const rel = relativo ? `${relativo}/${item.name}` : item.name
        const vinculo = await lerJson<IdentificacaoPasta>(join(raiz, rel, ARQUIVO_PASTA))
        return { nome: item.name, rel, projetoId: vinculo?.projeto_id ?? null }
      })
    )

    // Parece projeto: pelo menos 2 subpastas internas típicas ("01 - Projeto", "02 - Vídeos")
    // e nenhuma subpasta vinculada (se houver, esta é uma pasta que agrupa projetos).
    const temVinculadaDentro = filhas.some((f) => f.projetoId)
    if (nivel > 0 && !temVinculadaDentro && subpastas.filter((p) => ehSubpastaDeProjeto(p.name)).length >= 2) {
      if (indice >= 0) encontradas[indice].pareceProjeto = true
      continue // as subpastas são do projeto: não lista nem desce
    }

    for (const f of filhas) {
      const listar = nivel < PROFUNDIDADE_MAXIMA || !!f.projetoId
      if (listar) {
        encontradas.push({
          caminho_relativo: f.rel,
          nome: f.nome,
          nivel: nivel + 1,
          pareceProjeto: PADRAO_PROJETO.test(f.nome),
          projetoId: f.projetoId
        })
      }
      // Dentro de uma pasta já vinculada não procura mais (as subpastas são do projeto).
      if (!f.projetoId) fila.push({ relativo: f.rel, nivel: nivel + 1, indice: listar ? encontradas.length - 1 : -1 })
    }
  }
  return encontradas
}

// ---------------------------------------------------------------------
// Medir pasta: soma o tamanho e conta os arquivos (ignora ocultos)
// ---------------------------------------------------------------------
const medicoesCanceladas = new Set<string>()

export async function medirPasta(
  caminhoVolume: string,
  relativo: string
): Promise<{ tamanho: number; qtd: number }> {
  const raiz = dentroDoVolume(caminhoVolume, relativo)
  const chave = raiz
  medicoesCanceladas.delete(chave)
  let tamanho = 0
  let qtd = 0
  const pilha = [raiz]
  let passos = 0
  while (pilha.length) {
    if (medicoesCanceladas.has(chave)) throw new Error('Medição cancelada.')
    const pasta = pilha.pop()!
    let itens
    try {
      itens = await fsp.readdir(pasta, { withFileTypes: true })
    } catch (e) {
      if (pasta === raiz) throw e
      continue
    }
    for (const item of itens) {
      if (item.name.startsWith('.')) continue // .DS_Store, ._arquivos, .director.json…
      const caminho = join(pasta, item.name)
      if (item.isDirectory()) pilha.push(caminho)
      else if (item.isFile()) {
        try {
          const st = await fsp.lstat(caminho)
          tamanho += st.size
          qtd++
        } catch {
          /* arquivo sumiu: ignora */
        }
      }
    }
    // Dá um respiro para o app não travar em pastas enormes.
    if (++passos % 200 === 0) await new Promise((r) => setImmediate(r))
  }
  // Se o disco foi desconectado no meio, o resultado não vale.
  await fsp.access(raiz)
  if (medicoesCanceladas.has(chave)) throw new Error('Medição cancelada.')
  return { tamanho, qtd }
}

// ---------------------------------------------------------------------
// Vincular pasta a projeto: grava o .director.json
// ---------------------------------------------------------------------
export async function vincularPasta(
  caminhoVolume: string,
  relativo: string,
  ident: IdentificacaoPasta,
  substituir: boolean
): Promise<void> {
  if (!relativo) throw new Error('Escolha uma pasta, não a raiz do disco.')
  const alvo = join(dentroDoVolume(caminhoVolume, relativo), ARQUIVO_PASTA)
  const existente = await lerJson<IdentificacaoPasta>(alvo)
  if (existente && !substituir) {
    if (existente.projeto_id === ident.projeto_id) return
    throw new Error('JA_VINCULADA')
  }
  const conteudo = JSON.stringify({ ...ident, director: 1 }, null, 2) + '\n'
  try {
    // "wx" falha se já existir; só usa "w" quando a pessoa pediu para substituir
    // um arquivo de identificação do próprio Director.
    await fsp.writeFile(alvo, conteudo, { flag: existente && substituir ? 'w' : 'wx' })
  } catch (e) {
    const codigo = (e as NodeJS.ErrnoException).code
    if (codigo === 'EROFS' || codigo === 'EACCES' || codigo === 'EPERM')
      throw new Error('O disco está protegido contra gravação. Não foi possível vincular a pasta.')
    throw e
  }
}

// ---------------------------------------------------------------------
// Desvincular: apaga SÓ o .director.json da pasta, e só se for do projeto informado
// ---------------------------------------------------------------------
export async function desvincularPasta(caminhoVolume: string, relativo: string, projetoId: string): Promise<void> {
  if (!relativo) throw new Error('Escolha uma pasta, não a raiz do disco.')
  const alvo = join(dentroDoVolume(caminhoVolume, relativo), ARQUIVO_PASTA)
  let info
  try {
    info = await fsp.lstat(alvo)
  } catch {
    return // já não tem arquivo de identificação: nada a apagar
  }
  if (!info.isFile()) throw new Error('O arquivo de identificação da pasta não é um arquivo comum. Nada foi apagado.')
  const existente = await lerJson<IdentificacaoPasta>(alvo)
  if (!existente || existente.projeto_id !== projetoId)
    throw new Error('Esta pasta está vinculada a outro projeto. Nada foi apagado.')
  try {
    await fsp.unlink(alvo)
  } catch (e) {
    const codigo = (e as NodeJS.ErrnoException).code
    if (codigo === 'EROFS' || codigo === 'EACCES' || codigo === 'EPERM')
      throw new Error('O disco está protegido contra gravação. Não foi possível desvincular a pasta.')
    throw e
  }
}

// ---------------------------------------------------------------------
// Escolher uma pasta pelo Finder (janela do próprio macOS)
// ---------------------------------------------------------------------
export async function escolherPastaNoFinder(
  caminhoVolume: string | null
): Promise<{ volume: string; pasta: PastaEncontrada } | null> {
  const janela = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  const opcoes: Electron.OpenDialogOptions = {
    title: 'Escolha a pasta do projeto',
    buttonLabel: 'Escolher',
    defaultPath: caminhoVolume ? dentroDoVolume(caminhoVolume, '') : RAIZ_VOLUMES,
    properties: ['openDirectory']
  }
  const r = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes)
  if (r.canceled || !r.filePaths[0]) return null
  const escolhido = resolve(r.filePaths[0])
  // Só vale pasta dentro de um disco externo: /Volumes/<disco>/<pasta…>
  const partes = relative(RAIZ_VOLUMES, escolhido).split(sep)
  if (escolhido.startsWith(RAIZ_VOLUMES + sep) === false || partes.length < 2 || partes[0] === '..')
    throw new Error('Escolha uma pasta dentro de um HD ou SSD externo (não a raiz do disco).')
  const volume = join(RAIZ_VOLUMES, partes[0])
  const rel = partes.slice(1).join('/')
  try {
    dentroDoVolume(volume, rel)
  } catch {
    throw new Error('Escolha uma pasta dentro de um HD ou SSD externo.')
  }
  const vinculo = await lerJson<IdentificacaoPasta>(join(escolhido, ARQUIVO_PASTA))
  return {
    volume,
    pasta: {
      caminho_relativo: rel,
      nome: basename(escolhido),
      nivel: partes.length - 1,
      pareceProjeto: PADRAO_PROJETO.test(basename(escolhido)),
      projetoId: vinculo?.projeto_id ?? null
    }
  }
}

// ---------------------------------------------------------------------
// Analisar pasta: sugestões para "Criar projeto com esta pasta"
// ---------------------------------------------------------------------
// Para não pesar, olha no máximo alguns milhares de itens e lê a data de
// só alguns vídeos (os primeiros em ordem alfabética, que costumam ser os
// primeiros gravados). Só lê; nunca altera nada.
const EXT_VIDEO = new Set(['.mp4', '.mov', '.mxf', '.braw', '.r3d', '.crm', '.mts', '.m2ts', '.avi', '.insv'])
const EXT_FOTO_RAW = new Set([
  '.cr2', '.cr3', '.nef', '.nrw', '.arw', '.srf', '.sr2', '.raf', '.dng', '.orf', '.rw2', '.pef', '.srw', '.3fr', '.iiq', '.x3f'
])
const LIMITE_ITENS_ANALISE = 6000
/** Pastas de material exportado: os vídeos delas têm a data da edição, não da gravação. */
const PASTA_EXPORTADA = /(finalizad|export|render|entreg|master)/
const VIDEOS_PARA_DATA = 6

export type AnalisePasta = { temVideo: boolean; temFoto: boolean; dataGravacao: string | null }

export async function analisarPasta(caminhoVolume: string, relativo: string): Promise<AnalisePasta> {
  const raiz = dentroDoVolume(caminhoVolume, relativo)
  let temVideo = false
  let temFoto = false
  const videos: string[] = []
  let itens = 0
  const fila = [{ pasta: raiz, exportada: false }]
  while (fila.length && itens < LIMITE_ITENS_ANALISE) {
    const { pasta, exportada } = fila.shift()!
    let lista
    try {
      lista = await fsp.readdir(pasta, { withFileTypes: true })
    } catch {
      continue
    }
    lista.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
    for (const item of lista) {
      if (++itens > LIMITE_ITENS_ANALISE) break
      if (item.name.startsWith('.')) continue
      const caminho = join(pasta, item.name)
      if (item.isDirectory()) {
        if (!PACOTES.test(item.name))
          fila.push({ pasta: caminho, exportada: exportada || PASTA_EXPORTADA.test(normalizar(item.name)) })
        continue
      }
      if (!item.isFile()) continue
      const ext = extname(item.name).toLowerCase()
      if (EXT_VIDEO.has(ext)) {
        temVideo = true
        if (!exportada && videos.length < VIDEOS_PARA_DATA) videos.push(caminho)
      } else if (EXT_FOTO_RAW.has(ext)) temFoto = true
    }
    if (temFoto && videos.length >= VIDEOS_PARA_DATA) break // já sabemos o suficiente
  }

  // Data: a mais antiga entre os vídeos lidos (data gravada pela câmera; senão, a data do arquivo).
  let menor: Date | null = null
  for (const v of videos) {
    const d = (await dataDoVideo(v)) ?? (await dataDoArquivo(v))
    if (d && (!menor || d < menor)) menor = d
  }
  return { temVideo, temFoto, dataGravacao: menor ? dataIsoLocal(menor) : null }
}

function dataIsoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const dataValida = (d: Date) => d.getFullYear() >= 2000 && d.getTime() <= Date.now() + 86_400_000

async function dataDoArquivo(caminho: string): Promise<Date | null> {
  try {
    const st = await fsp.stat(caminho)
    const d = st.birthtime.getTime() > 0 && st.birthtime < st.mtime ? st.birthtime : st.mtime
    return dataValida(d) ? d : null
  } catch {
    return null
  }
}

/** Lê a data de criação gravada dentro de um MP4/MOV (caixa "mvhd"), sem programa externo. */
async function dataDoVideo(caminho: string): Promise<Date | null> {
  const ext = extname(caminho).toLowerCase()
  if (ext !== '.mp4' && ext !== '.mov' && ext !== '.insv') return null
  let arq: Awaited<ReturnType<typeof fsp.open>> | null = null
  try {
    arq = await fsp.open(caminho, 'r')
    const tamanhoArquivo = (await arq.stat()).size
    const ler = async (pos: number, n: number) => {
      const b = Buffer.alloc(n)
      const { bytesRead } = await arq!.read(b, 0, n, pos)
      return b.subarray(0, bytesRead)
    }
    // Percorre as caixas de um nível procurando uma pelo nome.
    const procurar = async (inicio: number, fim: number, nome: string): Promise<{ dados: number; fim: number } | null> => {
      let pos = inicio
      for (let passos = 0; pos + 8 <= fim && passos < 500; passos++) {
        const cab = await ler(pos, 16)
        if (cab.length < 8) return null
        let tam = cab.readUInt32BE(0)
        const tipo = cab.toString('latin1', 4, 8)
        let cabecalho = 8
        if (tam === 1) {
          if (cab.length < 16) return null
          tam = Number(cab.readBigUInt64BE(8))
          cabecalho = 16
        } else if (tam === 0) tam = fim - pos
        if (tam < cabecalho) return null
        if (tipo === nome) return { dados: pos + cabecalho, fim: pos + tam }
        pos += tam
      }
      return null
    }
    const moov = await procurar(0, tamanhoArquivo, 'moov')
    if (!moov) return null
    const mvhd = await procurar(moov.dados, moov.fim, 'mvhd')
    if (!mvhd) return null
    const b = await ler(mvhd.dados, 12)
    if (b.length < 8) return null
    const versao = b[0]
    const segundos = versao === 1 ? (b.length >= 12 ? Number(b.readBigUInt64BE(4)) : 0) : b.readUInt32BE(4)
    if (!segundos) return null
    const d = new Date((segundos - 2_082_844_800) * 1000) // segundos desde 1904 → desde 1970
    return dataValida(d) ? d : null
  } catch {
    return null
  } finally {
    await arq?.close()
  }
}

// ---------------------------------------------------------------------
// Observa /Volumes e avisa a interface quando um disco entra ou sai
// ---------------------------------------------------------------------
let observador: FSWatcher | null = null

export function iniciarDiscos(): void {
  tratar('discos:disponivel', () => ehMac)
  tratar('discos:volumes', () => listarVolumes())
  tratar('discos:registrar', (_e, caminho: string, ident: IdentificacaoDisco) => registrarDisco(caminho, ident))
  tratar('discos:pastas', (_e, caminho: string) => procurarPastas(caminho))
  tratar('discos:medir', (_e, caminho: string, relativo: string) => medirPasta(caminho, relativo))
  tratar('discos:cancelar-medicao', (_e, caminho: string, relativo: string) => {
    medicoesCanceladas.add(dentroDoVolume(caminho, relativo))
  })
  tratar(
    'discos:vincular',
    (_e, caminho: string, relativo: string, ident: IdentificacaoPasta, substituir: boolean) =>
      vincularPasta(caminho, relativo, ident, substituir)
  )
  tratar('discos:desvincular', (_e, caminho: string, relativo: string, projetoId: string) =>
    desvincularPasta(caminho, relativo, projetoId)
  )
  tratar('discos:escolher-pasta', (_e, caminho: string | null) => escolherPastaNoFinder(caminho))
  tratar('discos:analisar', (_e, caminho: string, relativo: string) => analisarPasta(caminho, relativo))
  tratar('discos:mostrar', (_e, caminho: string, relativo: string) => {
    shell.showItemInFolder(dentroDoVolume(caminho, relativo))
  })

  if (!ehMac) return
  let espera: NodeJS.Timeout | undefined
  try {
    observador = watch(RAIZ_VOLUMES, () => {
      clearTimeout(espera)
      espera = setTimeout(() => {
        for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send('discos:mudou')
      }, 1000)
    })
  } catch {
    /* sem /Volumes: nada a observar */
  }
}

export function pararDiscos(): void {
  observador?.close()
}
