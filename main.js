// scanflow – Electron-Hauptprozess
// Stellt der Oberfläche (app/index.html) Dateizugriff, Prozesse (curl, dns-sd) und Finder-Funktionen bereit.
const { app, BrowserWindow, ipcMain, shell, nativeImage, Menu } = require("electron");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const expand = p => (p === "~" ? os.homedir() : String(p).startsWith("~/") ? path.join(os.homedir(), p.slice(2)) : p);
let win;

// ---------- Dateisystem ----------
const statInfo = s => ({ size: s.size, mtimeMs: s.mtimeMs, isFile: s.isFile(), isDirectory: s.isDirectory(), isSymbolicLink: s.isSymbolicLink() });
const fsOps = {
  readFile: (p, enc) => fs.readFile(expand(p), enc || undefined),
  writeFile: (p, data, enc) => fs.writeFile(expand(p), typeof data === "string" ? data : Buffer.from(data), enc || undefined),
  appendFile: (p, data, enc) => fs.appendFile(expand(p), data, enc || "utf8"),
  readdir: async p => (await fs.readdir(expand(p), { withFileTypes: true }))
    .map(d => ({ name: d.name, isFile: d.isFile(), isDirectory: d.isDirectory(), isSymbolicLink: d.isSymbolicLink() })),
  mkdir: (p, o) => fs.mkdir(expand(p), o || {}),
  exists: p => fs.access(expand(p)).then(() => true, () => false),
  rename: (a, b) => fs.rename(expand(a), expand(b)),
  rm: p => fs.rm(expand(p)),
  rmdir: p => fs.rmdir(expand(p)),
  stat: async p => statInfo(await fs.stat(expand(p))),
  lstat: async p => statInfo(await fs.lstat(expand(p))),
};
ipcMain.handle("fs", async (_e, op, args) => {
  try {
    if (!fsOps[op]) throw new Error("Unbekannte Dateioperation: " + op);
    return { v: await fsOps[op](...args) };
  } catch (e) {
    return { err: e.message };
  }
});

// ---------- Prozesse ----------
const procs = new Map();
let nextId = 1;
function startProc(cmd, args, asPty) {
  const id = nextId++;
  // "Pseudo-Terminal": macOS-script sorgt dafür, dass z. B. dns-sd zeilenweise statt gepuffert ausgibt
  const child = asPty ? spawn("script", ["-q", "/dev/null", cmd, ...args]) : spawn(cmd, args);
  procs.set(id, child);
  const send = (type, data) => { if (win && !win.isDestroyed()) win.webContents.send("proc", { id, type, data }); };
  child.stdout.on("data", d => send("stdout", d.toString("utf8")));
  child.stderr.on("data", d => send("stderr", d.toString("utf8")));
  child.on("error", e => { send("error", e.message); procs.delete(id); });
  child.on("close", code => { send("close", code); procs.delete(id); });
  return id;
}
ipcMain.handle("spawn", (_e, cmd, args, asPty) => startProc(cmd, args || [], !!asPty));
ipcMain.handle("kill", (_e, id) => { const c = procs.get(id); if (c) c.kill(); });

// ---------- Finder, Dock, System ----------
ipcMain.handle("openPath", async (_e, p) => { const err = await shell.openPath(expand(p)); if (err) throw new Error(err); });
ipcMain.handle("trashItem", (_e, p) => shell.trashItem(expand(p)));
ipcMain.handle("homedir", () => os.homedir());
ipcMain.handle("setDockIcon", (_e, dataUrl) => { if (app.dock) app.dock.setIcon(nativeImage.createFromDataURL(dataUrl)); });

// ---------- Fenster ----------
function createWindow() {
  win = new BrowserWindow({
    width: 960, height: 680, minWidth: 520, minHeight: 460,
    titleBarStyle: "hidden", trafficLightPosition: { x: 12, y: 9 },
    backgroundColor: "#00463c", title: "scanflow",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, "app", "index.html"));
  // Links nie in der App öffnen, sondern im Standardbrowser
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", e => e.preventDefault());
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: "appMenu" }, { role: "editMenu" }, { role: "viewMenu" }, { role: "windowMenu" },
  ]));
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { for (const c of procs.values()) c.kill(); app.quit(); });
