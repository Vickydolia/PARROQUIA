const { app, BrowserWindow, Menu, shell } = require("electron");

const APP_URL = "https://parroquia.onrender.com";
const APP_ORIGIN = new URL(APP_URL).origin;
const GOOGLE_CALENDAR_ORIGIN = "https://calendar.google.com";
const WINDOW_SECURITY = {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
  devTools: false,
};

app.setName("Sistema Parroquial");
app.setAppUserModelId("hn.sanjuanbautista.sistemaparroquial");
Menu.setApplicationMenu(null);
let mainWindow = null;

function isGooglePage(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "google.com" || url.hostname.endsWith(".google.com"))
    );
  } catch {
    return false;
  }
}

function openExternal(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "mailto:") {
      void shell.openExternal(url.toString());
    }
  } catch {
    // Ignore malformed navigation targets.
  }
}

function configureCalendarWindow(window) {
  window.setMenuBarVisibility(false);
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (!isGooglePage(url)) {
      openExternal(url);
      return { action: "deny" };
    }

    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        width: 1200,
        height: 850,
        minWidth: 900,
        minHeight: 640,
        title: "Google Calendar",
        autoHideMenuBar: true,
        webPreferences: WINDOW_SECURITY,
      },
    };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!isGooglePage(url)) {
      event.preventDefault();
      openExternal(url);
    }
  });
  window.webContents.on("will-redirect", (event, url) => {
    if (!isGooglePage(url)) {
      event.preventDefault();
      openExternal(url);
    }
  });
}

function createMainWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1000,
    minHeight: 680,
    show: false,
    title: "Sistema Parroquial",
    autoHideMenuBar: true,
    webPreferences: WINDOW_SECURITY,
  });

  window.setMenuBarVisibility(false);
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url === GOOGLE_CALENDAR_ORIGIN || url.startsWith(`${GOOGLE_CALENDAR_ORIGIN}/`)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 1200,
          height: 850,
          minWidth: 900,
          minHeight: 640,
          title: "Google Calendar",
          autoHideMenuBar: true,
          webPreferences: WINDOW_SECURITY,
        },
      };
    }

    openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== APP_ORIGIN) {
      event.preventDefault();
      openExternal(url);
    }
  });
  window.webContents.on("will-redirect", (event, url) => {
    if (new URL(url).origin !== APP_ORIGIN) {
      event.preventDefault();
      openExternal(url);
    }
  });
  window.once("ready-to-show", () => window.show());
  window.on("closed", () => {
    if (mainWindow === window) mainWindow = null;
  });

  void window.loadURL(APP_URL).catch((error) => {
    console.error(`No se pudo abrir ${APP_URL}:`, error);
    if (!window.isDestroyed()) window.show();
  });

  mainWindow = window;
  return window;
}

app.whenReady().then(() => {
  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on("web-contents-created", (_event, contents) => {
  contents.on("did-create-window", (window, details) => {
    if (details.url.startsWith(GOOGLE_CALENDAR_ORIGIN)) {
      configureCalendarWindow(window);
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
