# Rollen und Zugriff

Für die acht Tabs aus HDT-234 liefert `GET /api/v1/members/me/permissions`
die erlaubten Aktionen je Tab in `data`. Die Web-App lädt sie nach Anmeldung
und nach jeder Token-Erneuerung. Navigation, Direktlinks und Aktionen
verwenden dieselben Freigaben. Ohne `READ` ist der Tab gesperrt, auch bei
fehlgeschlagener Anfrage. Weitere Seiten behalten ihre bisherigen Regeln
in `src/app/core/navigation/feature-access.ts`.

| Tab | API-Schlüssel |
|---|---|
| 공지사항 | `announcements` |
| 사역 | `ministry` |
| 이벤트 | `eventRsvps` |
| 단기 사역 | `serveOpportunities` |
| 주보 | `bulletin` |
| 통계 | `analytics` |
| 기록 | `archive` |
| 출석 | `attendance` |

R = lesen, W = lesen und schreiben, – = kein Zugriff. 양육 hieß bis #214 순.

| Bildschirm | admin / pastor | note_taker | group_leader / leader | newcomer_viewer | newcomer_editor | general_operations_viewer | general_operations_editor | training_viewer | training_editor | member |
|---|---|---|---|---|---|---|---|---|---|---|
| 홈 | W | R¹ | R | R | R | R | R | R | R | R |
| 청년 (members) | W | – | – | – | – | – | – | – | – | – |
| 새가족 (newcomers) | W | – | – | R | W | – | – | – | – | – |
| 양육 (church-groups) | W | – | R | – | – | – | – | R | W | – |
| 공지사항 (announcements) | W | – | C | – | – | – | – | – | – | – |
| 이벤트, 단기 사역, 주보 | W | – | – | – | – | R | E | – | – | – |
| 사역 | W | – | – | – | – | – | – | – | – | – |
| 기록, 통계, 출석 | W | – | – | – | – | – | – | – | – | – |

C = lesen und erstellen, E = lesen und bearbeiten. Erstellen und Löschen
von Events, kurzfristigen Einsätzen und Gemeindebriefen bleiben bei
`admin` und `pastor`.

**Zusätzliche Rechte (HDT-234)**

- Eine aktive Ministry-Mitgliedschaft erlaubt Lesen und Erstellen in 공지사항
  sowie Lesen, Erstellen und Bearbeiten in 사역. Das Backend ermittelt die
  aktive Zuordnung aus der Datenbank über die Identität des aktuellen Tokens.
- Auch `ministry_leader` darf wie `group_leader` und `leader` Ankündigungen
  lesen und erstellen. Eine Leader-Rolle allein öffnet 사역 nicht.
- Die API prüft jede Aktion unabhängig von der Web-App. Die Ministry-Detailantwort
  enthält zusätzlich `canReviewApplications` und `canManageMembers`. Für die
  Historie ist `archive.READ` erforderlich.
- Für die Startseite bleiben aggregierte Zahlen getrennt vom Zugang zum
  출석-Tab. Die mobile App nutzt weiterhin die aktiven Definitionen und
  den aktiven Ministry-Katalog.

¹ `note_taker` sieht auf 홈 die 승인 대기-Zahl, aber keinen 승인하기-Button
  und keinen Link nach 청년 (#205).

- Rollen werden ohne Rücksicht auf Groß- und Kleinschreibung verglichen.
- `admin` und `pastor` (`SUPER_ROLES`) lesen und schreiben alles.
- Was die Matrix nicht erlaubt, fehlt: in der Navigation und als Button
  (DESIGN.md §9, nie nur deaktiviert). Eine direkte URL führt auf `/forbidden`
  (Figma 745:41755). Die Route `new` prüft `CREATE`, die Route `:publicId/edit` prüft `UPDATE`.
- 새가족-Rollen sehen auf 홈 nur 빠른 기록 · 최근 방문 (#202, Figma 1210:121909),
  ohne Bearbeiten oder Löschen. `newcomer_viewer` liest die 대조-Liste und das
  Detail, verknüpft oder verwirft aber nicht; der Button heißt dort 보기.

## Wer in die Web-App kommt

Zugang erhält, wer einen weiteren Bildschirm oder einen rollenspezifischen Home-Block sehen darf (`hasWebAccess`).
Alle anderen, etwa `member` ohne aktive Ministry-Mitgliedschaft, schickt `webAccessGuard` auf die 403-Variante
„화면 준비 중“ (Figma 879:210 Light, 879:370 Dark): Sie nennt die eigenen Rollen
und bietet nur Logout an.

## Neues 사역-Team hinzufügen

1. `FeatureId` für den Bildschirm des Teams anlegen.
2. In `FEATURE_ACCESS` eintragen:
   `{ read: ['<slug>_viewer', '<slug>_editor'], write: ['<slug>_editor'] }`.
3. Route mit `featureGuard('<feature>')` schützen, Schreib-Routen mit `'write'`.
4. Realm-Rollen `<slug>_viewer` und `<slug>_editor` in Keycloak anlegen.

Web-Zugang ergibt sich aus der Zeile allein. Bis es den Bildschirm gibt, sehen
Teammitglieder nichts.

## Keycloak-Voraussetzungen

Rollen werden über Gruppen vergeben, nie direkt am User (server#240,
`KEYCLOAK_RUNBOOK.md` im Server):

| Gruppe | Realm-Rollen |
|---|---|
| `/staff/admins` | `admin` |
| `/staff/pastors` | `pastor` |
| `/staff/note-takers` | `note_taker` |
| `/leaders/groups` | `group_leader` |
| `/ministries/newcomer/viewers` | `NEWCOMER_VIEWER` |
| `/ministries/newcomer/editors` | `NEWCOMER_VIEWER`, `NEWCOMER_EDITOR` |
| `/leaders/ministries` | `ministry_leader` |
| `/ministries/<slug>/viewers` | `<SLUG>_VIEWER` |
| `/ministries/<slug>/editors` | `<SLUG>_VIEWER`, `<SLUG>_EDITOR` |

1. **`pastor` ist serverseitig `admin` gleichgestellt** (RoleHierarchy
   `ROLE_PASTOR > ROLE_ADMIN`). Das Web bildet das über `SUPER_ROLES` ab.
2. **`note_taker`** behält den Home-Block 승인 대기.
3. **순장 ist `group_leader`.** Die Matrix nennt die Rolle `leader`; beide
   Namen werden akzeptiert.
4. **새가족-Rollen** heißen im Realm `NEWCOMER_VIEWER` und `NEWCOMER_EDITOR`.
5. **총괄팀-Rollen** heißen `general_operations_viewer` und
   `general_operations_editor` (#213). Der Viewer bekommt einen 403 auf dem
   체크인 명단, solange `attendance/logs` serverseitig nur `ADMIN` erlaubt
   (server#224). Schreiben ohne 403 erst mit server#306.
6. **양육팀-Rollen** heißen `training_viewer` und `training_editor` (#214).
   Beide sehen nur 홈 und die 양육-Tabelle auf `/church-groups`. Der Viewer
   liest die Tabelle; der 예비순장-Chip bleibt ein Filter, und ein Name öffnet
   keine 양육 기록. Der Editor setzt 예비순장 und bearbeitet die 양육 기록.
   Auf 홈 fehlen ihnen 순별 참석, 현황 und 최근 활동, weil sie keine 청년-Daten
   lesen.
