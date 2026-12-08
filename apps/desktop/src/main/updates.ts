// Checagem de atualizações.
//
// Mac (sem conta Apple): o app consulta o GitHub Releases ao abrir e quando a pessoa
// clica em "Verificar atualizações". Se houver versão nova, baixa o instalador (.dmg)
// para a pasta Downloads e abre; a pessoa arrasta o Director para Aplicativos.
//
// Windows (app instalado): usa o electron-updater, que baixa e instala sozinho.

import { app, BrowserWindow, net, shell } from 'electron'
import { createWriteStream } from 'node:fs'
import { join } from 'node:path'
import { compararVersoes, type EstadoAtualizacao } from '@director/core'

const REPOSITORIO = 'davipmelo/director'

let estado: EstadoAtualizacao = { tipo: 'ocioso' }
let assetMac: { nome: string; url: string } | null = null
let usarElectronUpdater = false

function publicar(novo: EstadoAtualizacao): void {
  estado = novo
  for (const janela of BrowserWindow.getAllWindows()) {
    janela.webContents.send('atualizacao:estado', estado)
  }
}

export function estadoAtual(): EstadoAtualizacao {
  return estado
}

/** Versão fingida para testar a tela de atualização no modo de desenvolvimento. */
function versaoSimulada(): string | null {
  if (app.isPackaged) return null
  return process.env.DIRECTOR_SIMULAR_VERSAO || null
}

export async function iniciarAtualizacoes(): Promise<void> {
  usarElectronUpdater = app.isPackaged && process.platform === 'win32'
  if (!usarElectronUpdater) return

  const { autoUpdater } = await import('electron-updater')
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-available', (info) => {
    publicar({
      tipo: 'disponivel',
      versaoAtual: app.getVersion(),
      versaoNova: info.version,
      novidades: typeof info.releaseNotes === 'string' ? info.releaseNotes : '',
      urlPagina: `https://github.com/${REPOSITORIO}/releases/tag/v${info.version}`,
      simulacao: false,
      downloadAutomatico: true
    })
  })
  autoUpdater.on('download-progress', (p) => {
    const versaoNova = estado.tipo === 'disponivel' || estado.tipo === 'baixando' ? estado.versaoNova : ''
    publicar({ tipo: 'baixando', versaoNova, progresso: p.percent / 100 })
  })
  autoUpdater.on('update-downloaded', (info) => {
    publicar({ tipo: 'pronto-windows', versaoNova: info.version })
  })
}

export async function verificarAtualizacoes(manual: boolean): Promise<EstadoAtualizacao> {
  // Não interrompe um download em andamento nem uma atualização já pronta.
  if (['baixando', 'baixado-mac', 'pronto-windows'].includes(estado.tipo)) {
    publicar(estado)
    return estado
  }

  publicar({ tipo: 'verificando', manual })
  const versaoAtual = app.getVersion()

  try {
    const simulada = versaoSimulada()
    if (simulada) {
      await new Promise((r) => setTimeout(r, 600))
      publicar({
        tipo: 'disponivel',
        versaoAtual,
        versaoNova: simulada,
        novidades:
          '(Simulação de teste)\n\n- Tela de projetos\n- Correções na detecção de discos\n- Melhorias de desempenho',
        urlPagina: `https://github.com/${REPOSITORIO}/releases`,
        simulacao: true,
        downloadAutomatico: false
      })
      return estado
    }

    if (usarElectronUpdater) {
      const { autoUpdater } = await import('electron-updater')
      const resultado = await autoUpdater.checkForUpdates()
      if (!resultado || !resultado.isUpdateAvailable) {
        publicar({ tipo: 'atualizado', versaoAtual, manual })
      }
      return estado
    }

    const resposta = await net.fetch(`https://api.github.com/repos/${REPOSITORIO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' }
    })
    if (resposta.status === 404) {
      // Ainda não existe nenhuma versão publicada.
      publicar({ tipo: 'atualizado', versaoAtual, manual })
      return estado
    }
    if (!resposta.ok) throw new Error(`GitHub respondeu ${resposta.status}`)

    const release = (await resposta.json()) as {
      tag_name: string
      body: string | null
      html_url: string
      assets: { name: string; browser_download_url: string }[]
    }
    const versaoNova = release.tag_name.replace(/^v/, '')

    if (compararVersoes(versaoNova, versaoAtual) <= 0) {
      publicar({ tipo: 'atualizado', versaoAtual, manual })
      return estado
    }

    const dmgs = release.assets.filter((a) => a.name.endsWith('.dmg'))
    const escolhido = dmgs.find((a) => a.name.includes(process.arch)) ?? dmgs[0]
    assetMac = escolhido ? { nome: escolhido.name, url: escolhido.browser_download_url } : null

    publicar({
      tipo: 'disponivel',
      versaoAtual,
      versaoNova,
      novidades: release.body ?? '',
      urlPagina: release.html_url,
      simulacao: false,
      downloadAutomatico: false
    })
  } catch (erro) {
    publicar({
      tipo: 'erro',
      mensagem: erro instanceof Error ? erro.message : String(erro),
      manual
    })
  }
  return estado
}

/** Mac: baixa o instalador para a pasta Downloads e o abre. */
export async function baixarAtualizacao(): Promise<void> {
  if (estado.tipo !== 'disponivel') return
  const { versaoNova, simulacao, urlPagina } = estado

  if (simulacao) {
    for (let i = 1; i <= 20; i++) {
      await new Promise((r) => setTimeout(r, 100))
      publicar({ tipo: 'baixando', versaoNova, progresso: i / 20 })
    }
    publicar({ tipo: 'baixado-mac', versaoNova, caminho: '', simulacao: true })
    return
  }

  if (!assetMac) {
    // Não achou instalador para Mac nessa versão: abre a página no navegador.
    await shell.openExternal(urlPagina)
    return
  }

  try {
    publicar({ tipo: 'baixando', versaoNova, progresso: 0 })
    const resposta = await net.fetch(assetMac.url)
    if (!resposta.ok || !resposta.body) throw new Error(`Download falhou (${resposta.status})`)

    const total = Number(resposta.headers.get('content-length')) || 0
    const caminho = join(app.getPath('downloads'), assetMac.nome)
    const arquivo = createWriteStream(caminho)
    const leitor = resposta.body.getReader()
    let recebido = 0
    let ultimoAviso = 0

    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      recebido += value.length
      if (!arquivo.write(value)) await new Promise((r) => arquivo.once('drain', r))
      const agora = Date.now()
      if (total && agora - ultimoAviso > 150) {
        ultimoAviso = agora
        publicar({ tipo: 'baixando', versaoNova, progresso: recebido / total })
      }
    }
    await new Promise<void>((resolve, reject) => {
      arquivo.on('error', reject)
      arquivo.end(resolve)
    })

    publicar({ tipo: 'baixado-mac', versaoNova, caminho, simulacao: false })
    await shell.openPath(caminho)
  } catch (erro) {
    publicar({
      tipo: 'erro',
      mensagem: erro instanceof Error ? erro.message : String(erro),
      manual: true
    })
  }
}

/** Windows: reinicia o app instalando a versão já baixada. */
export async function instalarAtualizacao(): Promise<void> {
  if (!usarElectronUpdater) return
  const { autoUpdater } = await import('electron-updater')
  autoUpdater.quitAndInstall()
}
