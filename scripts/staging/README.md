# Staging für das Web-Dashboard

Ein Push auf `dev` baut mit Node 22 und `npm run build` die Staging-Variante.
Die Umgebungsdatei entsteht im npm-Schritt `prebuild`. Nur wenn Lint, Tests und
Build erfolgreich sind, erhält ein eigener Job Schreibrechte für das Repo.
Er übernimmt ausschließlich den Inhalt von `dist/dn-app-dashboard/browser`.
Das kurzlebige Actions-Artefakt läuft nach einem Tag ab.

`staging-dist` enthält genau einen Commit ohne Eltern. Der Job prüft den
Dateibaum und den aktuellen Stand von `dev` vor dem Push mit Lease.
Der Name `Stage <tree>` ist Teil der Schnittstelle zum ST-Server.
PRs veröffentlichen nichts. Der Produktionsweg bleibt unverändert.

## Betrieb

Der vorhandene Publisher auf ST ruft `fetch.py` als ausführbaren Hook
`build` in einem frischen temporären Verzeichnis auf. Der Hook wird manuell
installiert und niemals aus heruntergeladenen Browserdateien ausgeführt.
Er prüft die erfolgreiche Push-CI für den aktuellen Commit, lädt den Branch
mit Tiefe eins und vergleicht Quellrevision und Git-Baum mit der CI.
Der Publisher prüft vor der Freigabe erneut den Stand von `dev`, die
Staging-Konfiguration und die referenzierten Dateien. Er tauscht
`index.html` zuletzt aus und stellt bei fehlgeschlagenem Smoke-Test
die vorige Version wieder her.

- Lokal prüft `bash scripts/staging/test.sh` den Transfer ohne Netzwerk.
- Auf ST zeigt `journalctl -u dn-st-web.service -n 50` die letzte Prüfung.
  `verified` mit der erwarteten Revision bestätigt das Deployment.
- Bei fehlendem oder abgelaufenem Artefakt die vollständige CI für den
  aktuellen Stand von `dev` wiederholen.
- Der Timer prüft alle fünf Minuten. Bei Bedarf mit
  `systemctl stop dn-st-web.timer` pausieren und mit
  `systemctl start dn-st-web.timer` fortsetzen. Alte Dateien mit Hash im
  Namen bleiben für bereits geöffnete Tabs verfügbar.
