/**
 * Optional Electron desktop shell for ClearNote.
 * Starts the shared standalone HTTP+SSE server on 127.0.0.1:0 and opens a native BrowserWindow.
 */
const { app, BrowserWindow, globalShortcut, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let mainWindow = null;
let serverHandle = null;

async function createWindow() {
  const serverModuleUrl = pathToFileURL(path.resolve(__dirname, '../server/standalone-server.mjs')).href;
  const { startStandaloneServer } = await import(serverModuleUrl);
  serverHandle = await startStandaloneServer({ port: 0 });

  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 380,
    minHeight: 560,
    title: 'ClearNote 待办记事本',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadURL(serverHandle.url);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const menu = Menu.buildFromTemplate([
    {
      label: 'ClearNote',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'quit', label: '退出' },
      ],
    },
    { role: 'editMenu', label: '编辑' },
    { role: 'viewMenu', label: '视图' },
  ]);
  Menu.setApplicationMenu(menu);

  globalShortcut.register('CommandOrControl+Shift+T', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible() && mainWindow.isFocused()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(createWindow);

app.on('will-quit', async () => {
  globalShortcut.unregisterAll();
  if (serverHandle) {
    await serverHandle.close();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
  else if (mainWindow) mainWindow.show();
});
