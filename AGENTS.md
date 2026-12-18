# AGENTS.md – hanmaum-dn-web-app

Projektregeln (Stack, Architektur, Figma, Ticket-first in Jira, API-Vertrag) stehen in `CLAUDE.md` und gelten auch für Codex.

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
