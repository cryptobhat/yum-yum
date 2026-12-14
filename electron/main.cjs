const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let mainWindow;

async function startServer() {
  const serverPath = path.join(__dirname, '..', 'src', 'server.js');
  process.env.PORT = process.env.PORT || '3456';
  await import(pathToFileURL(serverPath).href);
}

async function createWindow() {
  await startServer();

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#08080a',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    title: 'YumYum',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadURL(`http://localhost:${process.env.PORT || 3456}`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});
