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
- Gibt es für ein Issue keinen Screen, wird er **zuerst in Figma** erstellt (Light und Dark), dann umgesetzt.
- Weicht der Issue-Text von Figma ab, gilt Figma. Die Abweichung im PR nennen.
- UI aus den Bausteinen in `src/app/core/ui/` bauen, Farben und Abstände nur über die Tokens (`tailwind.config.js`), keine Hex-Werte.

## Issue-first

1. Vor jeder Implementierung existiert ein GitHub-Issue.
2. Ein Branch pro Issue, abgezweigt von `dev` (z. B. `feat/statistics-60-figma`).
3. PR gegen `dev`, im Text `Closes #N`.
4. Issue immer mit Kommentaren lesen: `gh issue view <N> --json title,body,comments,labels`.
5. Labels: `type:bug`, `type:feature`, `type:chore` und `priority: high|medium|low`. Issues mit `needs-info` oder `in-progress` nicht aufnehmen.
6. Ist etwas unklar, nicht raten: `gh issue comment` mit der Frage, Label `needs-info` setzen, Issue liegen lassen.
7. Issues werden nie gelöscht, nur geschlossen (`gh issue close`, Board auf `Done`).
8. Gemerged wird nur mit ausdrücklichem OK des Users, nie eigenmächtig nach `dev` oder `main`.
9. Standardmäßig keinen Screenshot an die Abschlussnachricht oder das Issue anhängen. Nur bei ausdrücklichem Wunsch oder wenn der Diff die visuelle Änderung nicht ausreichend prüfbar macht.

## Issue-Ablauf

1. Issue erstellen und auf dem richtigen Board auf `Todo` setzen.
2. Issue aufnehmen, beschreiben/ergänzen und auf `In Progress` setzen.
3. Branch und PR bearbeiten; währenddessen den Board-Status aktuell halten.
4. Nach ausdrücklichem Merge-OK des Users mergen.
5. Nach dem Merge lokale und remote Feature-Branches löschen.
6. Issue abschließend bearbeiten, den PR am Issue verlinken, Issue schließen und Board auf `Done` setzen.

## Board pflegen

Project #7 „DN WebApp“, gesetzt mit `scripts/issue-status.sh <N> "<Status>"`:

| Wann | Status |
| --- | --- |
| Arbeit beginnt | `In Progress` |
| PR ist offen | `In Review` |
| PR ist gemerged | `Done` |

## API-Vertrag

- Der Vertrag ist `hanmaum-dn-ops/api/openapi.yaml`. Der Server erzeugt ihn, das Web richtet sich danach und ändert ihn nie.
- Endpunkt **vor** der Nutzung dort prüfen.
- Fehlt er, ist das ein Server-Thema: Server-Issue anlegen bzw. umsetzen, danach im Server `./gradlew syncOpenApiToOps` (braucht Docker mit Postgres und Keycloak) und die Spec in ops committen.
- Nicht clientseitig nachbauen, was ein Endpunkt liefern müsste. Die Lücke im Issue kommentieren.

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
- Projekt-Key: `HDN` · Board: GitHub Project #7 (SJinKim) · Rolle dieses Repos: web
- Verwandte Repos: `HanmaumChurch/hanmaum-dn-server`, `HanmaumChurch/hanmaum-dn-mobile-app`
- Architektur: `docs/architecture/` (overview, ADRs, patterns) – **vor jeder Implementierung lesen; Abweichungen nur per Entscheidungsvorlage.**
- Produktentscheidungen: `docs/product/decisions.md` – gelten verbindlich.
- Designs: Figma https://www.figma.com/design/KSEMYc00jcgvyQ6qWt1cm4/DN-Web · technische Feature-Designs in `docs/design/` bzw. im Issue.
- Erkenntnisse: `tasks/lessons.md` – vor der Arbeit überfliegen; `[lesson]`-Punkte aus Reviews hier eintragen.
- Basis-Branch ist `dev`: Worktrees von `origin/dev` abzweigen, PRs gegen `dev` (siehe „Issue-first“ in `CLAUDE.md`).
- Arbeit nur in eigenen Worktrees unter `../.worktrees/` – nie im Haupt-Checkout.
- Merge-bereit = Label `ready-to-merge`; gemergt wird nur von Jin (außer `auto_merge: true`).
- Produkt- und wichtige Technikentscheidungen trifft **nur Jin** (Skill `team-decision`).
- Lücken in Story/Design nie erfinden – nachfragen.

### Review guidelines
Für das Codex-GitHub-Review dieses Repos (nur Server-Repos, `codex_cloud_review` ≠ `off`):
- **P0/P1 (blockierend):** Sicherheitslücken (AuthN/AuthZ, IDOR, Injection, Secrets im Code/Log),
  Datenverlust, Verstöße gegen `docs/architecture/` (Schichten, Muster, ADRs), nicht erfüllte
  Akzeptanzkriterien des verlinkten Issues, fehlende Tests für neue Logik.
- **P2/P3:** Lesbarkeit, Fehlerbehandlung, Randfälle, kleinere Abweichungen.
- Keine Stil-Kommentare zu Dingen, die Linter prüfen.

### Befehle
- Build: `npx ng build` · Tests: `npx ng test --watch=false --browsers=ChromeHeadless` · Lint: `npx ng lint` · Architekturtests: – (noch keine)
- Lokal starten: `npx ng serve` (:4200, proxied `/api` → :8080, Keycloak :8091)
<!-- ai-dev-team:end -->
