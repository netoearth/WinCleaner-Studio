const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');

let mainWindow = null;
const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';
let activePort = Number(process.env.PORT) || 3000;

function findAvailablePort(startPort) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => {
      resolve(findAvailablePort(startPort + 1));
    });
    server.listen(startPort, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function waitForServerReady(port, retries = 30) {
  return new Promise((resolve) => {
    const attempt = (left) => {
      const req = http.get(`http://127.0.0.1:${port}/api/system/drives`, (res) => {
        res.resume();
        resolve(true);
      });
      req.on('error', () => {
        if (left <= 0) return resolve(false);
        setTimeout(() => attempt(left - 1), 250);
      });
      req.setTimeout(1500, () => {
        req.destroy();
        if (left <= 0) return resolve(false);
        setTimeout(() => attempt(left - 1), 250);
      });
    };
    attempt(retries);
  });
}

async function startBackendServer() {
  if (isDev) {
    return;
  }

  try {
    // Critical: force production mode so bundled server serves static dist/ instead of loading Vite
    process.env.NODE_ENV = 'production';
    activePort = await findAvailablePort(activePort);
    process.env.PORT = String(activePort);

    const bundledServerPath = path.join(__dirname, '../dist/server.cjs');
    if (fs.existsSync(bundledServerPath)) {
      require(bundledServerPath);
      console.log('[Electron] In-process production Express server started on port', activePort);
      await waitForServerReady(activePort);
    } else {
      console.warn('[Electron] bundled server not found at', bundledServerPath);
    }
  } catch (err) {
    console.error('[Electron] Error starting production backend:', err);
  }
}

function createWindow() {
  const icoPath = path.join(__dirname, '../src-tauri/icons/icon.ico');
  const pngPath = path.join(__dirname, 'icon.png');
  const windowIcon = process.platform === 'win32' && fs.existsSync(icoPath) ? icoPath : pngPath;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#020617',
    title: 'WinCleaner Studio - Windows 深度系统清理与性能优化大师',
    autoHideMenuBar: true,
    frame: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
    icon: windowIcon,
    show: false,
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const targetUrl = `http://127.0.0.1:${activePort}`;
  const loadPage = () => {
    mainWindow.loadURL(targetUrl).catch(() => {
      setTimeout(loadPage, 400);
    });
  };

  loadPage();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Enforce single instance for portable desktop usage
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    await startBackendServer();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
