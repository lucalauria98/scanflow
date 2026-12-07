# scanflow

Teilt Scans an PATCH-T-Trennblättern, erkennt ASN-Etiketten und schickt die Dokumente auf Knopfdruck an Paperless-ngx.
Eigenständige Mac-App (Electron), läuft komplett lokal, ohne Cloud und ohne CDN.
<img width="948" height="672" alt="grafik" src="https://github.com/user-attachments/assets/9b4137f0-6689-4b11-9d93-d5500fcf5f57" />
<img width="978" height="540" alt="grafik" src="https://github.com/user-attachments/assets/1fa8b4e6-57e0-4c67-afd6-7693c169d8a5" />

<img width="492" height="480" alt="grafik" src="https://github.com/user-attachments/assets/32885d52-7284-491f-8be6-56468ec34b99" />

## Was macht scanflow?

Vom Papierstapel zum fertig abgelegten Dokument in Paperless-ngx, ohne Handarbeit dazwischen.

```mermaid
flowchart TD
    A["📄 Papierstapel<br/>mit PATCH-T-Trennblättern<br/>und ASN-Etiketten"] --> B["🖨️ Scanner (Brother)<br/>scannt alles als eine PDF"]
    B --> C[("1_Eingang")]

    subgraph APP ["🖥️ scanflow (Mac-App, komplett lokal)"]
        direction TB
        C --> D["Seiten lesen<br/>pdf.js + ZXing"]
        D --> E{"Trennblatt<br/>gefunden?"}
        E -- ja --> F["Neues Dokument beginnen"]
        E -- nein --> G["Seite zum aktuellen<br/>Dokument hinzufügen"]
        G --> H{"ASN-Etikett<br/>erkannt?"}
        H -- ja --> I["ASN-Nummer merken"]
        H -- nein --> J["Leerseiten entfernen,<br/>zuschneiden, begradigen"]
        I --> J
        F --> J
        J --> K["Einzel-PDFs speichern<br/>000123_ASN00042.pdf"]
        K --> L["Vorschau in der App<br/>prüfen und senden"]
    end

    L -- "Knopfdruck" --> M[("2_In Bearbeitung")]
    M -- "curl · REST-API" --> N["📚 Paperless-ngx"]
    N --> O["⚙️ n8n + Ollama (optional)<br/>Titel, Typ, Korrespondent,<br/>Tags per lokaler KI"]
    O --> P["✅ Fertiges Dokument<br/>in Paperless-ngx"]
    P -- "Status-Abgleich alle 10 s" --> Q[("3_Gesendet<br/>30 Tage, dann Papierkorb")]
    B -. "Originalscan" .-> R[("3_Gesendet/Rohscans")]
```

**Kurz gesagt:** Trennblatt = neues Dokument. ASN-Etikett = feste Archivnummer in Paperless. Alles läuft lokal, nichts geht in eine Cloud.

## Einmalig einrichten

```bash
# Node.js installieren (falls nicht vorhanden): https://nodejs.org oder: brew install node
cd scanflow
npm install
```

## Starten (Entwicklung)

```bash
npm start
```

## Als Mac-App bauen

```bash
npm run dist
```

Danach liegt `dist/scanflow-1.0.0*.dmg` bereit. Öffnen und `scanflow` in „Programme“ ziehen.
Die App ist nur lokal signiert (kein Apple-Entwicklerkonto). Meldet macOS beim ersten Start „nicht verifiziert“:
Rechtsklick auf die App → Öffnen. Meldet es „beschädigt“:

```bash
xattr -cr /Applications/scanflow.app
```
##N8n 

<img width="1289" height="303" alt="grafik" src="https://github.com/user-attachments/assets/ffd16b6b-1ba8-4a89-b77a-be596ed6f668" />

## Aufbau

| Datei | Zweck |
|---|---|
| `main.js` | Hauptprozess: Fenster, Dateizugriff, `curl`/`dns-sd` starten, Finder, Dock |
| `preload.js` | Brücke: stellt der Oberfläche `window.desktop` bereit |
| `app/index.html` | Die ganze Oberfläche und Logik (Trennen, Senden, Status) |
| `app/vendor/` | pdf.js 3.11.174, pdf-lib 1.17.1, ZXing 0.21.3 (lokal, kein Internet nötig) |
| `build/icon.png` | App-Icon |
| `extras/paperless-n8n-v3.json` | n8n-Workflow (Klassifizierung mit Ollama) |

## Ordner

Basisordner (Standard `~/Scans`), änderbar in den Einstellungen:

- `1_Eingang`: hier legt der Brother die Scans ab; scanflow trennt sie automatisch
- `2_In Bearbeitung`: gesendet, Paperless und KI arbeiten noch
- `3_Gesendet`: fertig, mit Paperless-Namen (wird nach 30 Tagen in den Papierkorb gelegt)
- `3_Gesendet/Rohscans`: Original-Scans vor dem Trennen
- `4_Paperless`: Verknüpfung zum Paperless-Archiv (nur lesen)

Einstellungen: `~/.config/scanflow/config.json` · Protokoll: `~/Scans/scanflow.log`
