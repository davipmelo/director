import { app, BrowserWindow, Menu, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import {
  baixarAtualizacao,
  estadoAtual,
  iniciarAtualizacoes,
  instalarAtualizacao,
  verificarAtualizacoes
} from './updates'

let janela: BrowserWindow | null = null

function criarJanela(): void {
  janela = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'Director',
    backgroundColor: '#0d0e10',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 18 },
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true
    }
  })

  janela.once('ready-to-show', () => janela?.show())

  // Links externos abrem no navegador, nunca dentro do app.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    janela.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    janela.loadFile(join(__dirname, '../renderer/index.html'))
  }

  janela.on('closed', () => {
    janela = null
  })
}

function criarMenu(): void {
  const ehMac = process.platform === 'darwin'
  const verificar = {
    label: 'Verificar atualizações…',
    click: () => verificarAtualizacoes(true)
  }

  const modelo: Electron.MenuItemConstructorOptions[] = [
    ...(ehMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const, label: 'Sobre o Director' },
              verificar,
              { type: 'separator' as const },
              { role: 'hide' as const, label: 'Ocultar Director' },
              { role: 'hideOthers' as const, label: 'Ocultar outros' },
              { role: 'unhide' as const, label: 'Mostrar tudo' },
              { type: 'separator' as const },
              { role: 'quit' as const, label: 'Sair do Director' }
            ]
          }
        ]
      : []),
    {
      label: 'Editar',
      submenu: [
        { role: 'undo', label: 'Desfazer' },
        { role: 'redo', label: 'Refazer' },
        { type: 'separator' },
        { role: 'cut', label: 'Recortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Colar' },
        { role: 'selectAll', label: 'Selecionar tudo' }
      ]
    },
    {
      label: 'Visualizar',
      submenu: [
        { role: 'reload', label: 'Recarregar' },
        ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' as const, label: 'Ferramentas de desenvolvedor' }]),
        { type: 'separator' },
        { role: 'resetZoom', label: 'Tamanho real' },
        { role: 'zoomIn', label: 'Aumentar' },
        { role: 'zoomOut', label: 'Diminuir' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Tela cheia' }
      ]
    },
    {
      label: 'Janela',
      submenu: [
        { role: 'minimize', label: 'Minimizar' },
        { role: 'zoom', label: 'Zoom' },
        ...(ehMac ? [] : [{ type: 'separator' as const }, verificar])
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(modelo))
}

function registrarIpc(): void {
  ipcMain.handle('app:versao', () => app.getVersion())
  ipcMain.handle('atualizacao:estado-atual', () => estadoAtual())
  ipcMain.handle('atualizacao:verificar', () => verificarAtualizacoes(true))
  ipcMain.handle('atualizacao:baixar', () => baixarAtualizacao())
  ipcMain.handle('atualizacao:instalar', () => instalarAtualizacao())
  ipcMain.handle('app:sair', () => app.quit())
}

app.setName('Director')

app.whenReady().then(async () => {
  app.setAboutPanelOptions({ applicationName: 'Director', applicationVersion: app.getVersion() })
  registrarIpc()
  criarMenu()
  criarJanela()
  await iniciarAtualizacoes()

  // Checagem automática alguns segundos depois de abrir, sem atrapalhar.
  setTimeout(() => verificarAtualizacoes(false), 3000)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) criarJanela()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
