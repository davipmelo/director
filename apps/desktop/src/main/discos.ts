// Leitura dos discos externos (só no Mac).
//
// REGRA DE OURO: este arquivo NUNCA apaga, move ou renomeia nada.
// As únicas escritas possíveis são dois arquivinhos de identificação,
// sempre por ação explícita da pessoa no app:
//   · .director-disk.json  na raiz do disco   (registrar disco)
//   · .director.json       dentro de uma pasta (vincular pasta a projeto)
// Eles são criados com a opção "wx", que falha se o arquivo já existir,
// então nada é sobrescrito sem um pedido explícito de "substituir".

import { BrowserWindow, ipcMain, shell } from 'electron'
import { execFile, spawn } from 'node:child_process'
import { promises as fsp, watch, statfsSync, type FSWatcher } from 'node:fs'
import { join, resolve, sep } from 'node:path'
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
const LIMITE_PASTAS = 8000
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

/** Garante que o caminho fica dentro do volume (proteção contra "../"). */
function dentroDoVolume(volume: string, relativo: string): string {
  const base = resolve(RAIZ_VOLUMES, volume.replace(/^\/Volumes\//, ''))
  if (!base.startsWith(RAIZ_VOLUMES + sep)) throw new Error('Volume inválido.')
  const alvo = resolve(base, relativo || '.')
  if (alvo !== base && !alvo.startsWith(base + sep)) throw new Error('Caminho fora do disco.')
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
        identificacao: await lerJson<IdentificacaoDisco>(join(caminho, ARQUIVO_DISCO))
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
// Procurar pastas (até 4 níveis). Não entra em pastas já vinculadas.
// ---------------------------------------------------------------------
/** Subpasta típica de projeto: "00-Finalizados", "01 - Projeto", "02 - Vídeos"… */
const PADRAO_SUBPASTA = /^\d{2}\s*-\s*\S/
const PADRAO_PROJETO = /^\d{4}_\d{2}_\d{2}\s*-\s*\S/

export async function procurarPastas(caminhoVolume: string): Promise<PastaEncontrada[]> {
  const raiz = dentroDoVolume(caminhoVolume, '')
  const encontradas: PastaEncontrada[] = []
  // Cada item da fila é uma pasta a abrir; `indice` aponta para a entrada dela em `encontradas` (-1 = raiz).
  const fila: { relativo: string; nivel: number; indice: number }[] = [{ relativo: '', nivel: 0, indice: -1 }]

  while (fila.length && encontradas.length < LIMITE_PASTAS) {
    const { relativo, nivel, indice } = fila.shift()!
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
        !/\.(app|photoslibrary|fcpbundle)$/.test(item.name)
    )

    // Estrutura de projeto: pelo menos 2 subpastas no formato "00-Texto" ou "00 - Texto".
    if (indice >= 0 && subpastas.filter((p) => PADRAO_SUBPASTA.test(p.name)).length >= 2) {
      encontradas[indice].pareceProjeto = true
      continue // as subpastas são do projeto: não lista nem desce
    }
    if (nivel >= PROFUNDIDADE_MAXIMA) continue // só olhamos a estrutura desta pasta

    for (const item of subpastas) {
      const rel = relativo ? `${relativo}/${item.name}` : item.name
      const vinculo = await lerJson<IdentificacaoPasta>(join(raiz, rel, ARQUIVO_PASTA))
      encontradas.push({
        caminho_relativo: rel,
        nome: item.name,
        nivel: nivel + 1,
        pareceProjeto: PADRAO_PROJETO.test(item.name),
        projetoId: vinculo?.projeto_id ?? null
      })
      // Dentro de uma pasta já vinculada não procura mais (as subpastas são do projeto).
      if (!vinculo) fila.push({ relativo: rel, nivel: nivel + 1, indice: encontradas.length - 1 })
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
// Observa /Volumes e avisa a interface quando um disco entra ou sai
// ---------------------------------------------------------------------
let observador: FSWatcher | null = null

export function iniciarDiscos(): void {
  ipcMain.handle('discos:disponivel', () => ehMac)
  ipcMain.handle('discos:volumes', () => listarVolumes())
  ipcMain.handle('discos:registrar', (_e, caminho: string, ident: IdentificacaoDisco) => registrarDisco(caminho, ident))
  ipcMain.handle('discos:pastas', (_e, caminho: string) => procurarPastas(caminho))
  ipcMain.handle('discos:medir', (_e, caminho: string, relativo: string) => medirPasta(caminho, relativo))
  ipcMain.handle('discos:cancelar-medicao', (_e, caminho: string, relativo: string) => {
    medicoesCanceladas.add(dentroDoVolume(caminho, relativo))
  })
  ipcMain.handle(
    'discos:vincular',
    (_e, caminho: string, relativo: string, ident: IdentificacaoPasta, substituir: boolean) =>
      vincularPasta(caminho, relativo, ident, substituir)
  )
  ipcMain.handle('discos:mostrar', (_e, caminho: string, relativo: string) => {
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
