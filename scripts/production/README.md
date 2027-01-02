# DN Dashboard auf Azure

Unter **Actions → Deploy dashboard to Azure PROD → Run workflow** den Branch
`main` wählen. Der Workflow ist ausschließlich manuell. Ein Merge startet kein
Azure-Deployment. Die automatische Veröffentlichung von `dev` auf IONOS bleibt bestehen.

Der Build läuft auf einem GitHub-Runner mit Node 22. Nur im temporären Checkout
ergänzt der Build den vorhandenen Azure-SSO-Dialog mit Keycloak als Rückfall.
Bei geänderten Login-Aufrufen bricht die Vorbereitung ab. In diesem Fall
`prepare-sso.cjs` und den zugehörigen Test prüfen.

Ein zweiter Job ohne Checkout überträgt das Browser-ZIP mit einem kurzlebigen
GitHub-OIDC-Token an den Azure-Empfänger. Die Audience enthält den SHA-256-Wert
des ZIP. Der Empfänger prüft Repository, Workflow, manuellen Auslöser, Branch,
aktuellen Commit, Inhalt und PROD-Konfiguration. Der Job wartet auf die
Bestätigung für diese Revision. Ist main inzwischen weitergelaufen, einen
neuen Lauf starten. Ein alter Lauf darf keinen neueren Stand überschreiben.

Der Azure-Empfänger wird separat auf der VM verwaltet. Bei Fehlern
`journalctl -u dn-web-publish.service` prüfen. Betrieb und Rollback sind auf
der VM unter `/usr/local/lib/dn-web-publish/README.md` dokumentiert.
