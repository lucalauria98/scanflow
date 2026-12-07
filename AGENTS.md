# Projekt
scanflow – Eigenständige Mac-App (Electron). Trennt Scans an PATCH-T-Trennblättern, erkennt ASN-Etiketten per ZXing und schickt die Dokumente an Paperless-ngx. Läuft komplett lokal, ohne Cloud/CDN.

# Struktur
- `main.js` – Electron-Hauptprozess: Fenster, Dateizugriff (IPC `fs`), Prozesse starten (`curl`/`dns-sd` via IPC `spawn`/`kill`), Finder/Dock/System-Funktionen.
- `preload.js` – Brücke: stellt der Oberfläche `window.desktop` bereit (contextIsolation aktiv, kein nodeIntegration).
- `app/index.html` – gesamte Oberfläche und Logik (Trennen, Senden, Status). Einzige Renderer-Datei, kein Framework.
- `app/vendor/` – lokal vendored: pdf.js 3.11.174, pdf-lib 1.17.1, ZXing 0.21.3 (kein Internet nötig).
- `build/icon.png` – App-Icon für electron-builder.
- `extras/` – `ASN_Etiketten_70x35.pdf`, `Trennblatt_PATCHT.pdf` (Vorlagen), `paperless-n8n-v3.json` (n8n-Workflow, Klassifizierung mit Ollama).
- `package.json` – `npm start` (Dev, `electron .`), `npm run dist` (Mac-Build via electron-builder, Ziel: `dist/*.dmg`).

Laufzeit-Ordner (Standard `~/Scans`, änderbar in den Einstellungen):
- `1_Eingang` – Brother legt Scans ab, scanflow trennt automatisch.
- `2_In Bearbeitung` – gesendet, Paperless/KI arbeiten noch.
- `3_Gesendet` – fertig, mit Paperless-Namen (Papierkorb nach 30 Tagen).
- `3_Gesendet/Rohscans` – Original-Scans vor dem Trennen.
- `4_Paperless` – Verknüpfung zum Paperless-Archiv (nur lesen).

Einstellungen: `~/.config/scanflow/config.json` · Protokoll: `~/Scans/scanflow.log`

# Konventionen

## Architektur ist fest
- Sprache/Frameworks: Electron (main.js + preload.js + einzelne index.html), kein Build-Tool für den Renderer, kein npm-Framework (React/Vue etc.).
- Stil: Alles lokal, keine Cloud-/CDN-Abhängigkeiten im Renderer. Vendor-Libs liegen lokal unter `app/vendor/`.
- IPC läuft ausschließlich über die in `preload.js` definierte `window.desktop`-Brücke; kein `nodeIntegration` im Renderer.
- NICHT tun: kein Web-Build/Artifact-Workflow für die UI – `app/index.html` ist Teil der Electron-App, keine eigenständige Webseite.

- Kern nicht umbauen ohne Rückfrage: IPC-Struktur (`fs`/`spawn`/`kill`), Ordnerstruktur unter `~/Scans`, Paperless-Anbindung.
- Neue Funktionen werden ANGEBAUT (neue IPC-Handler/Module), nicht in den bestehenden main.js-Block eingebaut, wo es vermeidbar ist.
- Umbenennen, Verschieben, Ersetzen von Kernmodulen oder Abhängigkeiten: NUR nach Rückfrage.
- Ist ein Umbau nötig, erst begründen und auf Freigabe warten, auch wenn Bypass aktiviert ist.
