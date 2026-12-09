// Travas de segurança do processo principal.
//
// A interface do Director (a página carregada na janela) é a única que pode pedir
// coisas ao computador, como ler discos ou gravar o arquivo de identificação.
// Aqui garantimos que:
//   · a janela nunca troca de página (nem por link, nem arrastando um arquivo para ela);
//   · cada pedido vem mesmo da página do Director, e não de outra coisa carregada por engano;
//   · a janela não ganha permissões extras (câmera, microfone, localização…).

import { app, ipcMain, session, type IpcMainInvokeEvent, type WebContents } from 'electron'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

/** Endereço da página do Director: o servidor de desenvolvimento ou o arquivo dentro do app. */
function enderecoDaInterface(): string {
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) return process.env['ELECTRON_RENDERER_URL']
  return pathToFileURL(join(__dirname, '../renderer/index.html')).href
}

/** O pedido veio da página do Director? */
export function ehDaInterface(url: string | undefined): boolean {
  if (!url) return false
  try {
    const base = enderecoDaInterface()
    // Em desenvolvimento a base é a origem (http://localhost:5173); no app instalado, o arquivo exato.
    if (base.startsWith('http')) return new URL(url).origin === new URL(base).origin
    const limpar = (u: string): string => decodeURI(u.split('#')[0].split('?')[0])
    return limpar(url) === limpar(base)
  } catch {
    return false
  }
}

/** Igual a ipcMain.handle, mas recusa pedidos que não vierem da página do Director. */
export function tratar<A extends unknown[], R>(
  canal: string,
  funcao: (evento: IpcMainInvokeEvent, ...args: A) => R
): void {
  ipcMain.handle(canal, (evento, ...args) => {
    if (!ehDaInterface(evento.senderFrame?.url)) throw new Error('Pedido recusado.')
    return funcao(evento, ...(args as A))
  })
}

/** Travas aplicadas a cada janela. */
export function protegerJanela(conteudo: WebContents): void {
  // Nunca sai da página do Director (links externos já abrem no navegador).
  conteudo.on('will-navigate', (evento, url) => {
    if (!ehDaInterface(url)) evento.preventDefault()
  })
  conteudo.on('will-redirect', (evento, url) => {
    if (!ehDaInterface(url)) evento.preventDefault()
  })
  // Sem páginas embutidas.
  conteudo.on('will-attach-webview', (evento) => evento.preventDefault())
}

// Única permissão que a interface usa: copiar texto (botões "Copiar").
const PERMITIDAS = new Set(['clipboard-sanitized-write'])

/** Nega as permissões do navegador (câmera, microfone, localização…), menos copiar texto. */
export function negarPermissoes(): void {
  session.defaultSession.setPermissionRequestHandler((conteudo, permissao, responder) =>
    responder(PERMITIDAS.has(permissao) && ehDaInterface(conteudo.getURL()))
  )
  session.defaultSession.setPermissionCheckHandler(
    (conteudo, permissao) => PERMITIDAS.has(permissao) && ehDaInterface(conteudo?.getURL())
  )
}
