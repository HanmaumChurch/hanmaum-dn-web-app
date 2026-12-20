# AGENTS.md – hanmaum-dn-web-app

Projektregeln (Stack, Architektur, Figma, Ticket-first in Jira, API-Vertrag) stehen in `CLAUDE.md` und gelten auch für Codex.

## Arbeitsablauf

Jin arbeitet ein Ticket nach dem anderen ab, jeweils zusammen mit Claude oder Codex. Es gibt keine festen Rollen und keine automatischen Starts.

1. **Ticket in Jira:** Epics, Stories, Bugs und Tasks liegen in Jira (hanmaum.atlassian.net, Projekt `HDT`). Jin und die KI verfeinern das Ticket gemeinsam (Beschreibung, Akzeptanzkriterien). Keine GitHub-Issues anlegen.
2. **Branch nach dem Ticket:** `<type>/HDT-<nr>-<kurz>`, z. B. `feat/HDT-182-course-fields`, abgezweigt von `dev`. Commit-Footer `Refs: HDT-<nr>`.
3. **Umsetzen** in einem eigenen Worktree unter `../.worktrees/`, nie im Haupt-Checkout. Neue Logik bekommt Tests.
4. **PR gegen `dev`:** Titel endet auf `(HDT-<nr>)`, im Text `Jira: HDT-<nr>`. Kein `Closes #…`.
5. **Review durch das andere Modell:** Hat Claude umgesetzt, reviewt Codex, und umgekehrt. Jin startet das Review.
6. **Merge** nur durch Jin.
7. **Test auf st** macht Jin selbst nach dem Deploy.

- Rolle dieses Repos: web
- Verwandte Repos: `HanmaumChurch/hanmaum-dn-server`, `HanmaumChurch/hanmaum-dn-mobile-app`
- Architektur: `docs/architecture/` (overview, ADRs, patterns) – **vor jeder Implementierung lesen; Abweichungen nur nach Rücksprache mit Jin.**
- Produktentscheidungen: `docs/product/decisions.md` – gelten verbindlich.
- Designs: Figma https://www.figma.com/design/KSEMYc00jcgvyQ6qWt1cm4/DN-Web · technische Feature-Designs in `docs/design/` bzw. im Jira-Ticket.
- Erkenntnisse: `tasks/lessons.md` – vor der Arbeit überfliegen; Erkenntnisse aus Reviews hier eintragen.
- Produkt- und wichtige Technikentscheidungen trifft **nur Jin** – im Zweifel im Jira-Ticket nachfragen.
- Lücken in Story/Design nie erfinden – nachfragen.

### Review guidelines
Für jedes Review (anderes Modell oder Codex-GitHub-Review):
- **P0/P1 (blockierend):** Sicherheitslücken (AuthN/AuthZ, IDOR, Injection, Secrets im Code/Log),
  Datenverlust, Verstöße gegen `docs/architecture/` (Schichten, Muster, ADRs), nicht erfüllte
  Akzeptanzkriterien des verlinkten Jira-Tickets, fehlende Tests für neue Logik.
- **P2/P3:** Lesbarkeit, Fehlerbehandlung, Randfälle, kleinere Abweichungen.
- Keine Stil-Kommentare zu Dingen, die Linter prüfen.

### Befehle
- Build: `npx ng build` · Tests: `npx ng test --watch=false --browsers=ChromeHeadless` · Lint: `npx ng lint` · Architekturtests: – (noch keine)
- Lokal starten: `npx ng serve` (:4200, proxied `/api` → :8080, Keycloak :8091)
