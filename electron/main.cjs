/**
 * ورودی Electron برای «مسترپلن».
 * یک BrowserWindow می‌سازد و اپ را از سرور نهفتهٔ داخلی (127.0.0.1:<port>) لود می‌کند؛
 * همهٔ مسیرهای /api/* در همان پروسس اجرا می‌شوند. نیازی به ترمینال نیست.
 */
'use strict';
const { app, BrowserWindow, dialog, shell } = require('electron');
const path = require('path');
const { startEmbeddedServer } = require('./server.cjs');

const isPackaged = app.isPackaged;
const distDir = isPackaged
  ? path.join(process.resourcesPath, 'dist')
  : path.join(__dirname, '..', 'dist');
const repoDir = path.join(__dirname, '..');
const appIcon = path.join(repoDir, 'public', 'im-logo.png');

let serverHandle = null;

function setupAutoUpdate(win) {
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.logger = console;
    autoUpdater.on('update-downloaded', async (info) => {
      try {
        const { response } = await dialog.showMessageBox(win, {
          type: 'info',
          buttons: ['الان ری‌استارت و نصب کن', 'بعداً'],
          defaultId: 0,
          cancelId: 1,
          title: 'به‌روزرسانی مسترپلن',
          message: `نسخهٔ جدید مسترپلن (${info?.version || ''}) آمادهٔ نصب است.`,
          detail: 'با تأیید، برنامه بسته و نسخهٔ جدید نصب می‌شود.',
        });
        if (response === 0) autoUpdater.quitAndInstall();
      } catch (err) {
        console.warn('[auto-update] dialog failed:', err);
      }
    });
    autoUpdater.on('error', (err) => console.warn('[auto-update] error:', err?.message || err));
    autoUpdater.checkForUpdatesAndNotify().catch((err) =>
      console.warn('[auto-update] check failed (release not published?):', err?.message || err)
    );
  } catch (err) {
    console.warn('[auto-update] electron-updater در دسترس نیست:', err?.message || err);
  }
}

async function createWindow() {
  try {
    serverHandle = await startEmbeddedServer({
      distDir,
      repoDir,
      isPackaged,
      appVersion: app.getVersion(),
    });
  } catch (err) {
    dialog.showErrorBox(
      'مسترپلن',
      'اجرای برنامه ناموفق بود:\n' + (err instanceof Error ? err.message : String(err))
    );
    app.quit();
    return;
  }

  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 380,
    minHeight: 620,
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
    show: false,
    title: 'مسترپلن',
    icon: appIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => win.show());
  win.setTitle('مسترپلن');
  win.loadURL(`http://127.0.0.1:${serverHandle.port}/`);

  // لینک‌های بیرونی (مثل office.mizito.ir) در مرورگر پیش‌فرض باز شوند
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (isPackaged) setupAutoUpdate(win);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (serverHandle) {
    try {
      serverHandle.close();
    } catch {
      /* ignore */
    }
  }
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
