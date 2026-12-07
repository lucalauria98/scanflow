# Stand (2026-12-07)
- Funktioniert: App startet im Dev-Modus (`npm start`) fehlerfrei, Fenster öffnet sich.
- In Arbeit: Mac-App als echtes Build (`npm run dist`) erzeugen – Nutzer möchte eine laufende, installierte App auf dem Mac statt nur den Dev-Modus.

# Woran gerade gearbeitet wird
AGENTS.md/STATUS.md neu angelegt (fehlten im Projektroot). Als nächstes: `npm run dist` ausführen, DMG in `dist/` prüfen, App ggf. nach `/Applications` installieren.

# Exakter nächster Schritt
Im Projektroot `npm run dist` ausführen (electron-builder --mac). Ergebnis: `dist/scanflow-1.0.0*.dmg`. DMG öffnen und `scanflow.app` nach „Programme“ ziehen. Da nur lokal signiert: beim ersten Start ggf. Rechtsklick → Öffnen, bei "beschädigt"-Meldung `xattr -cr /Applications/scanflow.app` ausführen.

# Danach (priorisiert)
1. Geprüfte Mac-App unter `/Applications/scanflow.app` bestätigen (startet, Fenster erscheint).
2. Funktionstest: Trennen/Senden an Paperless-ngx mit echten Scans (offen, kein Paperless-Zugang in dieser Session bekannt).

# Offene Fragen / bekannte Bugs
- Kein git-Repo im Projektordner (laut Environment) – offen, ob Versionierung gewünscht ist.
- Paperless-ngx-Zugangsdaten/Erreichbarkeit – offen, nicht verifiziert.

# Letzte Änderung
2026-12-07 – ~/Scans/.scanflow-index.json, dist/mac-arm64 – Duplikat-App (dist) entfernt, nur /Applications/scanflow.app bleibt; hängendes Dokument 135 (nie von KI umbenannt, kein Titel/Tags) aus „In Bearbeitung“ nach 3_Gesendet verschoben.
2026-12-07 – AGENTS.md, STATUS.md – Projektgedächtnis neu angelegt, da beide Dateien fehlten.
