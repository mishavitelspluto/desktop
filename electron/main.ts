import { app, BrowserWindow, Menu, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import path from 'path'

const IS_DEV = !app.isPackaged
const PROD_URL = 'https://plutopitch.com'
const DEV_URL = 'http://localhost:3000'
const ALLOWED_ORIGINS = ['https://plutopitch.com', 'http://localhost:3000']

let mainWindow: BrowserWindow | null = null
let splashWindow: BrowserWindow | null = null

app.setName('Pluto')
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256')
app.commandLine.appendSwitch('disable-features', 'OutOfBlinkCors')

if (!IS_DEV) {
  app.setAsDefaultProtocolClient('pluto')
}

function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return ALLOWED_ORIGINS.some((o) => parsed.origin === new URL(o).origin)
  } catch {
    return false
  }
}

function buildAppMenu() {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        ...(IS_DEV ? [{ role: 'toggleDevTools' as const }] : []),
        { type: 'separator' as const },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' as const },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        { role: 'front' },
        { type: 'separator' },
        { role: 'close' },
      ],
    },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 400,
    height: 300,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  })

  splashWindow.loadFile(path.join(__dirname, '..', 'splash.html'))
  splashWindow.center()
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    show: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 16 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      partition: 'persist:pluto',
    },
  })

  const ses = mainWindow.webContents.session
  ses.webRequest.onHeadersReceived((details, callback) => {
    const url = details.url
    if (url.includes('/_next/static/')) {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'cache-control': ['public, max-age=31536000, immutable'],
        },
      })
    } else {
      callback({ responseHeaders: details.responseHeaders })
    }
  })

  const url = IS_DEV ? DEV_URL : PROD_URL
  mainWindow.loadURL(url)

  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (isAllowedUrl(targetUrl)) {
      return { action: 'allow' }
    }
    shell.openExternal(targetUrl)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedUrl(targetUrl)) {
      event.preventDefault()
      shell.openExternal(targetUrl)
    }
  })

  mainWindow.webContents.on('did-finish-load', () => {
    if (splashWindow) {
      splashWindow.destroy()
      splashWindow = null
    }
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function initAutoUpdater() {
  if (IS_DEV) return

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('update-available', () => {
    mainWindow?.webContents.send('app:update-available')
  })

  autoUpdater.checkForUpdatesAndNotify().catch(() => {})
}

app.on('ready', () => {
  buildAppMenu()
  createSplash()
  createMainWindow()
  initAutoUpdater()
})

app.on('open-url', (_event, url) => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
    mainWindow.webContents.send('app:deep-link', url)
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  if (mainWindow === null) {
    createMainWindow()
  }
})
