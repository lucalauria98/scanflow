// scanflow – Brücke zwischen Oberfläche und Hauptprozess (window.desktop)
const { contextBridge, ipcRenderer } = require("electron");

const fsCall = async (op, ...args) => {
  const r = await ipcRenderer.invoke("fs", op, args);
  if (r.err) throw new Error(r.err); // Meldung bleibt z. B. "ENOENT: no such file …"
  return r.v;
};

// Prozess-Ereignisse an die passenden Listener verteilen
const listeners = new Map(), early = new Map();
ipcRenderer.on("proc", (_e, { id, type, data }) => {
  const l = listeners.get(id);
  if (!l) { if (!early.has(id)) early.set(id, []); early.get(id).push([type, data]); return; } // kam vor der Anmeldung an
  l.emit(type, data);
  if (type === "close" || type === "error") listeners.delete(id);
});
function makeProc(cmd, args, asPty) {
  const h = { stdout: [], stderr: [], close: [], error: [], data: [], exit: [] };
  const entry = { emit:(type, data) => {
    if (type === "stdout") { h.stdout.forEach(f => f(data)); h.data.forEach(f => f(data)); }
    else if (type === "stderr") { h.stderr.forEach(f => f(data)); h.data.forEach(f => f(data)); }
    else if (type === "close") { h.close.forEach(f => f(data)); h.exit.forEach(f => f({ exitCode: data })); }
    else if (type === "error") { const e = new Error(data); h.error.forEach(f => f(e)); h.exit.forEach(f => f({ exitCode: -1 })); }
  } };
  let id = null;
  ipcRenderer.invoke("spawn", cmd, args, asPty).then(i => {
    id = i;
    const q = early.get(i) || []; early.delete(i);
    if (!q.some(([t]) => t === "close" || t === "error")) listeners.set(i, entry);
    q.forEach(([t, d]) => entry.emit(t, d));
  }, e => entry.emit("error", e.message));
  const kill = async () => { if (id != null) await ipcRenderer.invoke("kill", id); };
  return { h, kill };
}

contextBridge.exposeInMainWorld("desktop", {
  fs: {
    readFile: (p, enc) => fsCall("readFile", p, enc),
    writeFile: (p, d, enc) => fsCall("writeFile", p, d, enc),
    appendFile: (p, d, enc) => fsCall("appendFile", p, d, enc),
    readdir: p => fsCall("readdir", p),
    mkdir: (p, o) => fsCall("mkdir", p, o),
    exists: p => fsCall("exists", p),
    rename: (a, b) => fsCall("rename", a, b),
    rm: p => fsCall("rm", p),
    rmdir: p => fsCall("rmdir", p),
    stat: p => fsCall("stat", p),
    lstat: p => fsCall("lstat", p),
  },
  childProcess: {
    spawn: (cmd, args) => {
      const { h, kill } = makeProc(cmd, args || [], false);
      return {
        stdout: { on: (ev, f) => { if (ev === "data") h.stdout.push(f); } },
        stderr: { on: (ev, f) => { if (ev === "data") h.stderr.push(f); } },
        on: (ev, f) => { if (h[ev]) h[ev].push(f); },
        kill,
      };
    },
  },
  pty: {
    spawn: (cmd, args) => {
      const { h, kill } = makeProc(cmd, args || [], true);
      return { onData: f => h.data.push(f), onExit: f => h.exit.push(f), onError: f => h.error.push(f), kill };
    },
  },
  shell: {
    openPath: p => ipcRenderer.invoke("openPath", p),
    trashItem: p => ipcRenderer.invoke("trashItem", p),
  },
  os: { homedir: () => ipcRenderer.invoke("homedir") },
  app: { dock: { setIcon: dataUrl => ipcRenderer.invoke("setDockIcon", dataUrl) } },
  window: { setOptions: async () => {} },
  Menu: { setApplicationMenu: async () => {} },
  permissions: { state: async () => "granted" },
});
