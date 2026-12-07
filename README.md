# scanflow

**Vom Papierstapel zum fertig klassifizierten Dokument, vollautomatisch und komplett lokal.**

scanflow ist eine Mac-App (Electron), die Scans von einem Netzwerk-Scanner holt, Stapel an Trennblättern in Einzeldokumente zerlegt und sie an [Paperless-ngx](https://docs.paperless-ngx.com/) übergibt. Dort klassifiziert eine **lokale KI** (n8n + Ollama + Gemma 3) jedes Dokument: Titel, Typ, Absender, Tags und Ausstellungsdatum. Es gibt keine Cloud und keine API-Kosten. Die privaten Dokumente verlassen das Heimnetz nicht.

<p align="center">
  <img width="720" alt="scanflow Hauptfenster mit Eingang und Live-Status der KI-Verarbeitung" src="https://github.com/user-attachments/assets/9b4137f0-6689-4b11-9d93-d5500fcf5f57" />
</p>

**Tech-Stack:** Electron · JavaScript (ohne Framework) · pdf.js · pdf-lib · ZXing · eSCL/AirScan · Paperless-ngx REST-API · n8n · Ollama (`gemma3:12b`) · LLM-Prompt-Engineering

---

## Warum das Projekt?

Ich wollte meine Papierpost ohne Handarbeit digital ablegen, und zwar ohne die Dokumente einem Cloud-Dienst anzuvertrauen. Daraus ist eine durchgehende Pipeline geworden: **Hardware (Scanner) → Desktop-App → Dokumentenmanagement → lokales LLM → zurück ins Archiv.**

Das Projekt belegt:

- **KI produktiv einbinden:** Das LLM ist Teil eines Workflows mit Validierung, Fallback und Statusanzeige (`extras/paperless-n8n-v4.json`, `sync()` in `app/index.html`).
- **Full-Stack von Gerät bis UI:** eSCL-Scan, Bonjour-Suche, PDF-Verarbeitung und Oberfläche (`scan()`, `findDevices()`, `splitFile()` in `app/index.html`).
- **Privacy by Design:** Alles läuft lokal, die Bibliotheken liegen in `app/vendor/`, es gibt keine CDN-Abhängigkeit.
- **Pragmatische Technikwahl:** Eine HTML-Datei ohne Framework und ohne Build-Schritt für den Renderer. Der Zugriff auf Dateien und Prozesse läuft nur über die schmale Brücke in `preload.js`.

---

## Architektur im Überblick

```mermaid
flowchart TD
    A["📄 Papier"] --> W{"Welcher Workflow?"}
    W -- "Einzelseiten" --> E1["Ein Dokument einlegen<br/>und scannen"]
    W -- "Bulk" --> B1["Stapel mit Trennblättern<br/>(PATCH-T) einlegen und scannen"]
    E1 --> S["🖨️ Brother-Scanner<br/>legt die PDF im Eingang ab"]
    B1 --> S
    S --> C[("1_Eingang")]
    S -. "Originalscan" .-> R[("3_Gesendet/Rohscans")]

    subgraph APP ["🖥️ scanflow (Mac-App, komplett lokal)"]
        direction TB
        C --> D["Seiten lesen<br/>pdf.js + ZXing"]
        D --> E{"Trennblatt<br/>gefunden?"}
        E -- "ja (Bulk)" --> F["Neues Dokument beginnen"]
        E -- "nein" --> G["Seite zum aktuellen<br/>Dokument hinzufügen"]
        F --> J["Leerseiten entfernen,<br/>zuschneiden, begradigen"]
        G --> J
        J --> K["Einzel-PDFs speichern<br/>z. B. 000123.pdf"]
        K --> L["Vorschau in der App<br/>prüfen und senden"]
    end

    L -- "Knopfdruck" --> M[("2_In Bearbeitung")]
    M -- "curl · REST-API" --> N["📚 Paperless-ngx"]
    N --> O["⚙️ n8n + Ollama (optional)<br/>Titel, Typ, Korrespondent,<br/>Tags per lokaler KI"]
    O --> P["✅ Fertiges Dokument<br/>in Paperless-ngx"]
    P -- "Status-Abgleich alle 10 s" --> Q[("3_Gesendet<br/>30 Tage, dann Papierkorb")]
```

Es gibt zwei Wege, Papier einzuscannen:

| Workflow | Wann | Was passiert |
|---|---|---|
| **Einzelseiten** | ein Dokument pro Scan | Jeder Scan wird genau ein Dokument. Kein Trennblatt nötig. |
| **Bulk** | ganzer Stapel in einem Rutsch | Alles wird als eine PDF gescannt. Ein Trennblatt (`PATCH-T`) zwischen den Dokumenten sagt scanflow, wo ein neues beginnt. |

---

## Features

### Die Desktop-App
- **Direkte Scanner-Anbindung** per AirScan/eSCL mit Geräte-Erkennung im Netz (Bonjour/`dns-sd`) oder manueller IP. Getestet mit dem Brother ADS-4700W.
- **Automatisches Trennen** von Stapeln: Code-128-Trennblätter werden per ZXing erkannt, mit dem nativen `BarcodeDetector` von macOS als schnellem Weg.
- **Bildaufbereitung im Renderer**: Leerseiten entfernen, Papier vor dem Scanner-Hintergrund finden, zuschneiden und schiefe Scans begradigen.
- **Live-Status pro Dokument**: Hochgeladen → Paperless liest → KI analysiert → Fertig. Die App fragt Paperless ab und sortiert fertige Dokumente automatisch um.
- **Ordner-Workflow** (`Eingang` → `In Bearbeitung` → `Gesendet`) und Finder-Tags für die fertigen Dateien.
- **Sicherheitsmodell von Electron**: `contextIsolation` an, kein `nodeIntegration`, IPC nur über eine schmale `window.desktop`-Brücke.

### Die KI-Automatisierung (n8n + Ollama)
Der Workflow [`extras/paperless-n8n-v4.json`](extras/paperless-n8n-v4.json) startet über einen Webhook, den Paperless nach dem Import eines Dokuments aufruft (Trigger in Paperless: offen, nicht im Repo dokumentiert).

<p align="center">
  <img width="900" alt="n8n-Workflow in der Editor-Ansicht: Webhook, Kontext laden, LLM-Chain mit Ollama, Validierung, Update in Paperless" src="https://github.com/user-attachments/assets/ffd16b6b-1ba8-4a89-b77a-be596ed6f668" />
</p>

```mermaid
flowchart LR
    WH["Webhook<br/>(Paperless)"] --> CTX["Kontext laden:<br/>Dokument, Tags,<br/>Typen, Korrespondenten"]
    CTX --> LLM["🧠 LLM-Chain<br/>Ollama · gemma3:12b<br/>temperature 0 · JSON-Modus"]
    LLM --> VAL["Validieren:<br/>nur existierende Tags/Typen,<br/>Datum plausibel?"]
    VAL --> NEW{"Absender<br/>neu?"}
    NEW -- ja --> MK["Korrespondent<br/>anlegen"]
    NEW -- nein --> UP
    MK --> UP["Dokument aktualisieren:<br/>Titel · Typ · Tags · Datum"]
```

Was dabei zählt:

- **Strukturierte Ausgabe**: Das Modell liefert ausschließlich JSON (Temperatur 0, JSON-Modus), das im Workflow geparst wird.
- **Prompt mit Fachlogik**: Das Modell liest zuerst den *Betreff* des Briefs, weil dort die Dokumentart steht. Das ist gezielt auf deutsche Geschäfts- und Behördenpost abgestimmt. Das Geburtsdatum wird ausdrücklich nicht als Ausstellungsdatum gewertet.
- **Halluzinationsschutz**: Tags und Dokumenttypen werden gegen die echten Listen aus Paperless abgeglichen. Erfundene Tags werden verworfen. Das Datum wird auf Format und Plausibilität (Zeitraum, nicht in der Zukunft) geprüft.
- **Menschlicher Fallback**: Ist das Modell unsicher (kein Typ, neuer Absender), bekommt das Dokument den Tag **„Prüfen“**. So landet nichts falsch und unbemerkt im Archiv.
- **Einheitliche Benennung**: Der Titel folgt dem Schema `JJJJ-MM-TT Absender - Dokumentart`, identisch zum Dateinamen im Ordner `3_Gesendet`.

---

## Grenzen & Status

**Funktioniert:** Scannen per eSCL, Trennen an Trennblättern, Leerseiten entfernen, Senden an Paperless-ngx, Status-Abgleich, Klassifizierung per n8n und Ollama im täglichen Einsatz bei mir.

**Grenzen:**
- Nur macOS (nutzt `dns-sd`, `xattr`, `plutil`). Gebaut und getestet auf Apple Silicon.
- Scanner-Anbindung nur mit dem Brother ADS-4700W getestet. Andere eSCL-Geräte sind ungetestet.
- Keine automatisierten Tests.
- Die App ist nicht notarisiert (ad-hoc signiert). Beim ersten Start braucht macOS eine manuelle Freigabe.
- Der API-Token liegt im Klartext in `~/.config/scanflow/config.json`.
- Ein Dokument bleibt in „In Bearbeitung“, wenn die KI es nie umbenennt. Ein Timeout dafür fehlt.
- Der n8n-Workflow muss von Hand importiert und konfiguriert werden.

**Geplant:** offen

---

## Screenshots

<p align="center">
  <img width="360" alt="Einstellungen: Paperless-Adresse, API-Token, Basisordner" src="https://github.com/user-attachments/assets/1fa8b4e6-57e0-4c67-afd6-7693c169d8a5" />
  &nbsp;
  <img width="300" alt="Scanner-Einstellungen: Gerätesuche, Quelle, Auflösung, Farbe, Papier, Leerseiten entfernen" src="https://github.com/user-attachments/assets/32885d52-7284-491f-8be6-56468ec34b99" />
</p>

---

## Architektur

| Datei | Zweck |
|---|---|
| `main.js` | Electron-Hauptprozess: Fenster, Dateizugriff (IPC), `curl`/`dns-sd` starten, Finder, Dock |
| `preload.js` | Brücke: stellt der Oberfläche `window.desktop` bereit |
| `app/index.html` | Die ganze Oberfläche und Logik (Trennen, Senden, Status) |
| `app/vendor/` | pdf.js 3.11.174, pdf-lib 1.17.1, ZXing 0.21.3 (lokal, kein Internet nötig) |
| `build/icon.png` | App-Icon |
| `extras/paperless-n8n-v4.json` | n8n-Workflow: Klassifizierung mit Ollama, inkl. Ausstellungsdatum |
| `extras/paperless-n8n-v3.json` | Vorgängerversion des Workflows |
| `extras/` | außerdem Vorlagen: Trennblatt (`PATCH-T`) und ASN-Etiketten 70×35 mm |

**Entscheidungen:**
- *Kein Framework im Renderer*: weniger Abhängigkeiten, kein Build-Schritt, einfache Wartung.
- *Alles vendored*: Die App läuft auch ohne Internet und ist nachvollziehbar.
- *Dateisystem als Zustand*: Die Ordner zeigen jederzeit, wo ein Dokument steht. Das ist robust und leicht zu debuggen.

---

## Installation

> `npm start` und `npm run dist` sind getestet. Die Schritte zum n8n-Import (3.) sind aus dem Workflow-Export abgeleitet und ungetestet.

**Voraussetzungen:** macOS, Node.js (`brew install node`), eine laufende Paperless-ngx-Instanz. Für die KI-Klassifizierung zusätzlich n8n und Ollama mit `gemma3:12b`.

```bash
git clone https://github.com/lucalauria98/scanflow.git
cd scanflow
npm install
npm start          # Entwicklung
npm run dist       # Mac-App bauen -> dist/scanflow-1.0.0*.dmg
```

Die App ist nur lokal signiert (kein Apple-Entwicklerkonto). Meldet macOS beim ersten Start „nicht verifiziert“: Rechtsklick auf die App → Öffnen. Meldet es „beschädigt“:

```bash
xattr -cr /Applications/scanflow.app
```

**Einrichtung:**
1. In scanflow unter *Einstellungen* die Paperless-Adresse und den API-Token eintragen (Paperless → Profil → API-Token).
2. Scanner suchen lassen oder IP eintragen, *Verbindung testen*.
3. `extras/paperless-n8n-v4.json` in n8n importieren, in den Credential-Knoten die eigenen Zugangsdaten setzen, den Platzhalter `PAPERLESS_HOST` in den HTTP-Knoten durch die eigene Paperless-Adresse ersetzen und den Webhook in Paperless als Workflow-Auslöser eintragen.

## Ordner

Basisordner (Standard `~/Scans`), änderbar in den Einstellungen:

- `1_Eingang`: hier legt der Scanner die Scans ab, scanflow trennt sie automatisch
- `2_In Bearbeitung`: gesendet, Paperless und KI arbeiten noch
- `3_Gesendet`: fertig, mit Paperless-Namen (nach 30 Tagen im Papierkorb)
- `3_Gesendet/Rohscans`: Original-Scans vor dem Trennen
- `4_Paperless`: Verknüpfung zum Paperless-Archiv (nur lesen)

Einstellungen: `~/.config/scanflow/config.json` · Protokoll: `~/Scans/scanflow.log`

---

## Über mich

Ich baue KI-Anwendungen, die im Alltag laufen: von der Anbindung an Hardware und APIs über die Oberfläche bis zum Prompt-Design und zur Absicherung der Modellausgabe. scanflow ist eines dieser Projekte. Ich freue mich über Austausch zu KI-Entwicklung und Full-Stack-Rollen.

[GitHub: @lucalauria98](https://github.com/lucalauria98) · [Portfolio: lucalauria98.github.io](https://lucalauria98.github.io)

## Lizenz

MIT, siehe [LICENSE](LICENSE).
