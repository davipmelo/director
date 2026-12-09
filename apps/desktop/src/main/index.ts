import { app, BrowserWindow, Menu, Tray, nativeImage, nativeTheme, shell } from 'electron'
import { join } from 'node:path'

/** Manda ⌘Z / ⇧⌘Z para a janela (a interface decide o que desfazer). */
function enviarEditar(janela: BrowserWindow | undefined, comando: 'desfazer' | 'refazer'): void {
  const alvo = janela ?? BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  alvo?.webContents.send('editar:comando', comando)
}
import {
  baixarAtualizacao,
  estadoAtual,
  iniciarAtualizacoes,
  instalarAtualizacao,
  verificarAtualizacoes
} from './updates'
import { iniciarDiscos, pararDiscos } from './discos'
import { negarPermissoes, protegerJanela, tratar } from './seguranca'

let janela: BrowserWindow | null = null
let bandeja: Tray | null = null
let saindo = false

function mostrarJanela(): void {
  if (!janela) criarJanela()
  else {
    janela.show()
    janela.focus()
  }
}

function criarJanela(): void {
  janela = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1100,
    minHeight: 600,
    show: false,
    title: 'Director',
    backgroundColor: '#111214',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 18 },
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true
    }
  })

  // No Mac, se o app abriu junto com o login, começa escondido na barra de menus.
  const abriuNoLogin = process.platform === 'darwin' && app.getLoginItemSettings().wasOpenedAtLogin
  janela.once('ready-to-show', () => {
    if (!abriuNoLogin) janela?.show()
  })

  // Fechar a janela só esconde: o app continua na barra de menus, de olho nos discos.
  janela.on('close', (evento) => {
    if (process.platform === 'darwin' && !saindo) {
      evento.preventDefault()
      janela?.hide()
    }
  })

  protegerJanela(janela.webContents)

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
        // Desfazer/refazer vão para a interface, que decide: texto sendo digitado ou ação do app.
        {
          label: 'Desfazer',
          accelerator: 'CmdOrCtrl+Z',
          click: (_item, janela) => enviarEditar(janela as BrowserWindow | undefined, 'desfazer')
        },
        {
          label: 'Refazer',
          accelerator: process.platform === 'darwin' ? 'Shift+Cmd+Z' : 'Ctrl+Y',
          click: (_item, janela) => enviarEditar(janela as BrowserWindow | undefined, 'refazer')
        },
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
  tratar('app:versao', () => app.getVersion())
  tratar('atualizacao:estado-atual', () => estadoAtual())
  tratar('atualizacao:verificar', () => verificarAtualizacoes(true))
  tratar('atualizacao:baixar', () => baixarAtualizacao())
  tratar('atualizacao:instalar', () => instalarAtualizacao())
  tratar('app:sair', () => app.quit())
  tratar('app:tema', (_e, modo: 'escuro' | 'claro' | 'sistema') => {
    nativeTheme.themeSource = modo === 'escuro' ? 'dark' : modo === 'claro' ? 'light' : 'system'
    for (const j of BrowserWindow.getAllWindows()) j.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#111214' : '#ffffff')
  })
}

function criarBandeja(): void {
  if (process.platform !== 'darwin') return
  const icone = nativeImage.createFromPath(join(app.getAppPath(), 'resources', 'trayTemplate.png'))
  icone.setTemplateImage(true)
  bandeja = new Tray(icone)
  bandeja.setToolTip('Director')
  bandeja.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir o Director', click: mostrarJanela },
      { label: 'Verificar atualizações…', click: () => verificarAtualizacoes(true) },
      { type: 'separator' },
      { label: 'Sair do Director', click: () => app.quit() }
    ])
  )
}

app.on('before-quit', () => {
  saindo = true
  pararDiscos()
})

app.setName('Director')

app.whenReady().then(async () => {
  // Rodando em desenvolvimento (npm run dev): mostra o ícone do Director no Dock.
  // No app instalado o ícone vem de build/icon.icns.
  if (!app.isPackaged && process.platform === 'darwin') app.dock?.setIcon(join(__dirname, '../../build/icon.png'))
  app.setAboutPanelOptions({ applicationName: 'Director', applicationVersion: app.getVersion() })
  negarPermissoes()
  registrarIpc()
  iniciarDiscos()
  criarMenu()
  criarJanela()
  criarBandeja()

  // Abre junto com o Mac (só no app instalado, não no modo de desenvolvimento).
  if (app.isPackaged && process.platform === 'darwin') {
    app.setLoginItemSettings({ openAtLogin: true })
  }
  await iniciarAtualizacoes()

  // Checagem automática alguns segundos depois de abrir, sem atrapalhar.
  setTimeout(() => verificarAtualizacoes(false), 3000)

  app.on('activate', () => {
    mostrarJanela()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
