# hanmaum-dn-web-app — Arbeitsweise

Gilt für jede Session, Mensch oder Agent.

## Repo und Stack

Admin-Dashboard von hanmaum D+N. Backend ist `../hanmaum-dn-server`, der Keycloak-Realm wird mit `../hanmaum-dn-mobile-app` geteilt. Produktumfang: `../hanmaum-dn-ops/docs/MVP.md`.

- Angular 21, standalone Components, Signals
- PrimeNG 21, Tailwind CSS 3 (Tokens in `tailwind.config.js`)
- keycloak-js 26 (OAuth2/PKCE), RxJS, TypeScript strict
- `ng serve` auf :4200 leitet `/api` über `src/proxy.conf.json` an :8080 weiter, Keycloak läuft auf :8091

## Architektur

- `src/app/core/` enthält Services, Guards, Interceptor, Modelle und UI-Bausteine. `src/app/features/<domain>/` enthält je ein Fachgebiet.
- Keine Imports zwischen Features. Was geteilt wird, gehört nach `core/`.
- HTTP nur über `core/services/api.service.ts`, nie `HttpClient` in Components. Es entpackt `ApiResponse<T>`.
- Das JWT setzt `core/interceptors/jwt.interceptor.ts`. Keine eigenen Authorization-Header.
- Jede Datenroute läuft hinter `featureGuard('<FeatureId>')` (`core/guards/feature.guard.ts`). Wer was sehen darf, steht allein in der Rollenmatrix `FEATURE_ACCESS` (`core/navigation/feature-access.ts`); Navigation und Guard lesen dieselbe Zeile. Features werden lazy geladen.
- In URLs steht die `publicId` (UUID), nie die interne `id`.

## Figma ist Single Source of Truth für Design

- Datei **DN-Web**, fileKey `KSEMYc00jcgvyQ6qWt1cm4`, Seite `07 · Screens & Prototype`.
- Gibt es für ein Ticket keinen Screen, wird er **zuerst in Figma** erstellt (Light und Dark), dann umgesetzt.
- Weicht der Ticket-Text von Figma ab, gilt Figma. Die Abweichung im PR nennen.
- UI aus den Bausteinen in `src/app/core/ui/` bauen, Farben und Abstände nur über die Tokens (`tailwind.config.js`), keine Hex-Werte.

## Ticket-first (Jira)

Epics, Stories, Bugs und Tasks liegen in **Jira** (hanmaum.atlassian.net, Projekt `HDT`). GitHub enthält nur Branches und PRs – keine GitHub-Issues anlegen.

1. Vor jeder Implementierung existiert ein Jira-Ticket (Story, Bug oder Task).
2. Ein Branch pro Story, benannt nach dem Ticket und abgezweigt von `dev`: `<type>/HDT-<nr>-<kurz>` (z. B. `feat/HDT-182-course-fields`). Subtasks werden im Branch ihrer Story umgesetzt.
3. PR gegen `dev`, Titel endet auf `(HDT-<nr>)`, im Text `Jira: HDT-<nr>` mit Link. Kein `Closes #N`.
4. Ticket immer mit Kommentaren lesen (Atlassian-MCP oder `jira.py view HDT-<nr> --comments 20` aus dem Skill `team-workflow`).
5. Tickets mit `decision-needed`, `blocked` oder fremdem `agent:*`-Label nicht aufnehmen.
6. Ist etwas unklar, nicht raten: Frage als Kommentar im Jira-Ticket, Ticket liegen lassen.
7. Gemerged wird nur mit ausdrücklichem OK des Users, nie eigenmächtig nach `dev` oder `main`.
8. Standardmäßig keinen Screenshot an die Abschlussnachricht oder das Ticket anhängen. Nur bei ausdrücklichem Wunsch oder wenn der Diff die visuelle Änderung nicht ausreichend prüfbar macht.

## Ticket-Ablauf und Board

Board: Jira HDT. Status setzen mit `jira.py move HDT-<nr> "<Stufe>"`:

| Wann | Jira-Status |
| --- | --- |
| Noch nicht begonnen | `To Do` |
| Arbeit beginnt (auch wenn blockiert oder wartend) | `In Progress` |
| PR ist offen | `Review` |
| PR ist gemerged und fertig | `Done` |

Nach dem Merge lokale und remote Feature-Branches löschen. `scripts/issue-status.sh` (GitHub Project #7) ist Altbestand und wird nicht mehr benutzt.

## API-Vertrag

- Der Vertrag ist `hanmaum-dn-ops/api/openapi.yaml`. Der Server erzeugt ihn, das Web richtet sich danach und ändert ihn nie.
- Endpunkt **vor** der Nutzung dort prüfen.
- Fehlt er, ist das ein Server-Thema: Jira-Ticket für den Server anlegen bzw. umsetzen, danach im Server `./gradlew syncOpenApiToOps` (braucht Docker mit Postgres und Keycloak) und die Spec in ops committen.
- Nicht clientseitig nachbauen, was ein Endpunkt liefern müsste. Die Lücke im Jira-Ticket kommentieren.

## Checks vor dem PR

```bash
npx ng lint
npx ng test --watch=false --browsers=ChromeHeadless
npx ng build
```

Texte gehen über ngx-translate: jeder neue Schlüssel in `public/i18n/ko.json` **und** `public/i18n/en.json`.

## Branches aufräumen

- Nach dem Merge den Branch lokal und remote löschen.
- **`dev` wird nie gelöscht.** Bei `dev → main`-PRs darauf achten, dass GitHubs „Automatically delete head branches“ ihn nicht mitnimmt.

<!-- ai-dev-team:start -->
## KI-Entwicklungsteam

Dieses Repo wird vom KI-Entwicklungsteam GraceOps bearbeitet (Builder, Bezalel, Cornerstone, Shepherd; Entscheidungen: Jin).

- **Vor jeder Team-Aufgabe** den Skill `team-workflow` laden und `.team/config.yml` lesen.
- **Tickets in Jira:** Epics, Stories, Bugs, Tasks und Subtasks liegen in Jira (hanmaum.atlassian.net, Projekt `HDT`). Auf GitHub nur Branches und PRs – **keine GitHub-Issues anlegen**.
- **Branch nach dem Story-Ticket:** `<type>/<KEY>-<kurz>`, z. B. `feat/HDT-182-course-fields`; Commit-Footer `Refs: <KEY>`; PR-Titel endet auf `(<KEY>)`, im PR-Text `Jira: <KEY>`.
- Rolle dieses Repos: web
- Verwandte Repos: `HanmaumChurch/hanmaum-dn-server`, `HanmaumChurch/hanmaum-dn-mobile-app`
- Architektur: `docs/architecture/` (overview, ADRs, patterns) – **vor jeder Implementierung lesen; Abweichungen nur per Entscheidungsvorlage.**
- Produktentscheidungen: `docs/product/decisions.md` – gelten verbindlich.
- Designs: Figma https://www.figma.com/design/KSEMYc00jcgvyQ6qWt1cm4/DN-Web · technische Feature-Designs in `docs/design/` bzw. im Jira-Ticket.
- Erkenntnisse: `tasks/lessons.md` – vor der Arbeit überfliegen; `[lesson]`-Punkte aus Reviews hier eintragen.
- Basis-Branch ist `dev`: Worktrees von `origin/dev` abzweigen, PRs gegen `dev` (siehe „Ticket-first (Jira)“ in `CLAUDE.md`).
- Arbeit nur in eigenen Worktrees unter `../.worktrees/` – nie im Haupt-Checkout.
- Merge-bereit = Label `ready-to-merge` am PR; gemergt wird nur von Jin (außer `auto_merge: true`).
- Produkt- und wichtige Technikentscheidungen trifft **nur Jin** (Skill `team-decision`).
- Lücken in Story/Design nie erfinden – nachfragen.

### Review guidelines
Für das Codex-GitHub-Review dieses Repos (nur Server-Repos, `codex_cloud_review` ≠ `off`):
- **P0/P1 (blockierend):** Sicherheitslücken (AuthN/AuthZ, IDOR, Injection, Secrets im Code/Log),
  Datenverlust, Verstöße gegen `docs/architecture/` (Schichten, Muster, ADRs), nicht erfüllte
  Akzeptanzkriterien des verlinkten Jira-Tickets, fehlende Tests für neue Logik.
- **P2/P3:** Lesbarkeit, Fehlerbehandlung, Randfälle, kleinere Abweichungen.
- Keine Stil-Kommentare zu Dingen, die Linter prüfen.

### Befehle
- Build: `npx ng build` · Tests: `npx ng test --watch=false --browsers=ChromeHeadless` · Lint: `npx ng lint` · Architekturtests: – (noch keine)
- Lokal starten: `npx ng serve` (:4200, proxied `/api` → :8080, Keycloak :8091)
<!-- ai-dev-team:end -->
