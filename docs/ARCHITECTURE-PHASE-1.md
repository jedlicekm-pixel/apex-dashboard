# apex-dashboard — Phase 1 architecture

**Active project:** `C:\Users\servis\apex-dashboard` (renamed from `apex-os-recovered` on 26. 7. 2026)
**Scope of this phase:** domain model, read-only Google Sheets integration, transformation, metrics, tests.
**Explicitly out of scope:** any write, any migration, any backfill, any mail, any Calendly sync.

---

## 1. Legacy project statement

The folder `cold-outreach` is **not used by this project in any way**.

- No file in `apex-dashboard` imports, requires, references or links to it.
- No configuration, environment variable or credential is read from it.
- No code, model or business rule was copied out of it.
- No runtime dependency exists between the two projects.
- Nothing in it was created, modified or deleted.

Verify at any time with:

```bash
grep -ri "cold-outreach" src/ tests/ *.json *.mjs *.ts
```

The only expected hit is the *name* of the Google service account
(`cold-outreach-sheets@…iam.gserviceaccount.com`). That is an external Google
identity whose name happens to contain the string; it is not a reference to the
local folder.

`apex-dashboard` is the single source of truth for company data, brand leads,
contacts, owners, mailbox configuration, campaigns, sent and inbound messages,
business events, meetings, clients, metrics, dashboard APIs and sync logic.

---

## 2. Architecture

```
                      ┌──────────────────────────────────────────┐
  Google Sheets ─────▶│  src/server/sheets/                      │
  (read-only)         │    read-only-client.ts   transport, GET   │
                      │    header-map.ts         column mapping   │
                      │    legacy-row-parser.ts  row → typed      │
                      │    access-check.ts       access report    │
                      └───────────────┬──────────────────────────┘
                                      ▼
                      ┌──────────────────────────────────────────┐
                      │  src/server/transform/                   │
                      │    dedupe.ts    company identity          │
                      │    pipeline.ts  rows → candidates+lineage │
                      └───────────────┬──────────────────────────┘
                                      ▼
                      ┌──────────────────────────────────────────┐
                      │  src/server/metrics/                     │
                      │    legacy-row-metrics.ts  row counts      │
                      │    domain-metrics.ts      domain counts    │
                      │    benchmark.ts           comparison       │
                      │    service.ts   ← THE authoritative one    │
                      └───────────────┬──────────────────────────┘
                                      ▼
        src/app/api/dashboard/metrics/route.ts   (serialise only)
                                      ▼
                             React components (render only)

  src/server/domain/        entities, enums, business rules
  src/server/repositories/  contracts + in-memory reference impl
  src/server/config/        brands, people, sheet map, mailboxes, env
  src/server/db/schema.sql  target DDL (documented, NOT executed)
```

**Layering rule.** Business definitions live in `src/server/domain/rules/` and
`src/server/metrics/`. A React component may render a number but may never
re-derive what `contacted`, `replied` or `available` means. That is why the API
route is a five-line serialiser.

### Key decisions and why

| Decision | Reason |
|---|---|
| No ORM / no database yet | The audited project had neither. Choosing an engine depends on the still-open hosting question, and provisioning one would require running a migration this phase must not run. Contracts + an in-memory reference implementation make the constraints executable now; `db/schema.sql` records the target schema. |
| `brandId` as a literal union | Brand is a closed set; a union makes a typo a compile error instead of a runtime bug. |
| Header-text column matching, not column letters | These sheets are hand-maintained. An inserted column silently shifts a letter-based reader and every number after it is wrong with no error. Text matching fails loudly instead. |
| Read-only enforced four ways | Scope, single GET helper, URL allowlist, and no write method on the interface. Any one of them alone is a single point of failure. |
| `availableLead` derived, never stored | A stored flag drifts the moment a message is sent, and the definition stops being auditable. |
| Legacy `ANSWERED_*` **not** promoted to `REPLIED` | `replied` means a human wrote back, proven by `In-Reply-To` matching plus classification. The hand-maintained flag cannot distinguish a human from an auto-responder or a bounce. |
| Metrics return `NOT_RECORDED`, not `0` | "We measured zero" and "nothing is recorded" are different statements. Conflating them makes a dashboard lie quietly. |

---

## 3. Data dictionary

### Brand
One of our four companies. `id` ∈ `effitex | replion | eniq | speekly`.
Fields: `id`, `slug`, `displayName`, `isActive`, `outreachStartedOn`.
`outreachStartedOn = null` means outreach has not begun — that is why an Eniq
or Speekly zero must not be read as failure.

### Person
A human working in outreach. Stable slug id (`mikeska`, `richtr`, …). The id
deliberately encodes no brand.

### BrandMembership
Join between `Person` and `Brand`. **Many-to-many by design** — one person may
work for several brands later, and nothing may assume otherwise.
Unique `(personId, brandId)`.

### Mailbox
`brandId` + `ownerId` + `emailAddress`. The address is loaded **only** from this
project's environment. `null` = not configured, reported as missing.
`credentialsRef` holds an env variable **name**, never a secret.

### Company
One real organisation, regardless of how many of our brands approach it.
Fields: `displayName`, `normalizedName`, `website`, `primaryDomain`,
`identityKey` (unique), `origin`, timestamps.

### Contact
A person or contact point **at a company**. Attached to `companyId`, not to a
brand lead, so several brands working the same firm share one contact.
Unique on `normalizedEmail` where present.

### BrandLead
One commercial opportunity = **company × brand**.
**Unique `(companyId, brandId)`.**
Fields: `ownerId`, `status`, `primaryContactId`, `source`, timestamps.

### Campaign
`brandId` + `mailboxId` + `ownerId` + `name` + `status`.

### SentMessage
An outbound mail. `messageId` is the RFC 5322 `Message-ID` **without** angle
brackets and is **unique** — it is the join key inbound replies match against.
`sequenceStep` ∈ `FIRST | SECOND | THIRD`. Always carries `brandId`.

### InboundMessage
An inbound mail with `messageId`, `inReplyTo`, `references[]`, `classification`,
`matchedSentMessageId`, `brandLeadId`, `brandId`.

### LeadEvent (append-only)
One immutable business fact. Carries `brandId`, `brandLeadId`, optional
`companyId` / `contactId` / `sentMessageId` / `inboundMessageId`, `type`,
`occurredAt` (real world) **and** `recordedAt` (when we wrote it down), `source`,
`actor`, `metadata`, `idempotencyKey`, `correctsEventId`.

Append-only is structural, not a convention: no update/delete method exists on
the repository interface, stored objects are frozen, and the DDL installs
`BEFORE UPDATE` / `BEFORE DELETE` triggers that raise. A mistake is fixed by
appending a `CORRECTION` event pointing at the original.

### SheetSourceRow (lineage)
`spreadsheetId`, `sheetName`, `rowNumber`, `rawValues`, `rawFingerprint`,
`brandId`, `ownerId`, `fetchedAt`, plus validation and dedupe warnings. Retained
for rejected rows too, so any number can be walked back to its origin.

### ER diagram

```
Brand ──1:N── BrandMembership ──N:1── Person
  │                                     │
  │                                     ├──1:N── Mailbox ──N:1── Brand
  │                                     │
  ├──1:N── Mailbox ──1:N── Campaign
  │
  ├──1:N── BrandLead ──N:1── Company ──1:N── Contact
  │            │  ▲                              │
  │            │  └── UNIQUE (companyId, brandId) │
  │            │                                  │
  │            ├──1:N── SentMessage ──────────────┤ (contactId)
  │            │             ▲                    │
  │            │             │ matchedSentMessageId
  │            │        InboundMessage
  │            │             │
  │            └──1:N── LeadEvent (append-only)
  │                          ▲
  │                          └── correctsEventId → LeadEvent
  │
  └── SheetSourceRow → Company / Contact / BrandLead   (lineage)
```

One company, two brands:

```
Company "Decathlon"
   ├── BrandLead (Decathlon × Effitex)   ← counts once for Effitex
   └── BrandLead (Decathlon × Eniq)      ← counts once for Eniq
Unique companies: 1.   Brand leads: 2.
```

---

## 4. Metric definitions

### Legacy row metrics — reconciliation only

Counted over spreadsheet **rows**, using the agreed legacy control rules.

| Metric | Definition |
|---|---|
| `sourceRows` | every row returned by the API, blanks included |
| `leadRows` | rows with a company name **or** an e-mail |
| `contactedRows` | lead rows whose `First Email SENT?` says `SENT` |
| `repliedRows` | lead rows whose `Lead Status` is exactly `ANSWERED_FIRST` / `ANSWERED_SECOND` / `ANSWERED_THIRD` |
| `excludedRows` | lead rows with `INVALID_LEAD` / `DO_NOT_SEND` / `DO_NOT_CONTACT` |
| `availableRows` | lead rows that are neither contacted nor excluded |
| `recordedClients` | **always 0** — the source has no reliable client field, and a client is never inferred from a reply or a meeting |

Normalisation of `SENT` is robust (whitespace, case, diacritics, wrapping
punctuation) but the meaning is not widened: a negated value (`NOT SENT`,
`NESENT`) never counts, and a non-exact match that is accepted is reported as a
warning so the deviation stays visible.

### Domain metrics

| Metric | Definition |
|---|---|
| `uniqueCompanies` | distinct organisations — a firm worked by two brands counts **once** |
| `brandLeads` | distinct company × brand opportunities — that firm counts once **per brand** |
| `uniqueContacts` | distinct normalized e-mails |
| `availableBrandLeads` | brand leads passing the `availableLead` rule |
| `duplicateBrandLeadRows` | rows rejected because the pair was already present |
| `ambiguousRecords` | rows whose company identity is not deterministic |
| `replied` | distinct brand leads with a `REPLIED` event |
| `interested` | distinct brand leads with an `INTERESTED` event |
| `meetingBooked` / `meetingHeld` | distinct brand leads with the matching event |
| `clientWon` / `clientLost` | distinct brand leads with the matching event |

Event metrics count **leads, not events** — three replies from one company is one
company that replied. With no events recorded they return
`{ status: "NOT_RECORDED", value: null, reason: … }`.

### Lifecycle vocabulary

The phrase *"domluvený klient"* is not used anywhere: it is ambiguous. The six
facts are tracked separately and none may be inferred from another:

```
replied         a human wrote back (any sentiment, refusal included)
interested      the reply expressed real commercial interest
meeting_booked  a meeting was confirmed
meeting_held    the meeting actually happened
client_won      paid cooperation agreed / signed / ordered, in writing
client_lost     the opportunity closed unsuccessfully
```

`meeting_booked ≠ client_won`. `replied ≠ interested`. `interested ≠ meeting_booked`.

### Reply definition

Counts as `replied`: any genuine human message — positive, neutral, a refusal, a
"call me later", anything hand-written by the recipient.

Never counts as `replied`, and gets its own classification instead:
auto-replies, out-of-office, bounces, undeliverable notices, delivery-failure
notifications, system-generated mail.

Matching is by `In-Reply-To` against a sent `Message-ID` (primary) and
`References`, newest first (secondary). **Never** by subject, sender, recipient
or time proximity. An unmatched reply is reported as unmatched — a wrong link
poisons every metric downstream of it.

---

## 5. Google Sheets mapping

Spreadsheet: `Effitex leady v3`, id `1SZ0zbvwEco4LiytGBO9WXbEY00O3eqISEgJtSUFKCsw`.

The one and only map lives in `src/server/config/legacy-sheets.ts`:

| Sheet (verbatim) | Brand | Owner |
|---|---|---|
| `RICHTR REPLION LEADY - TEDKA NEPOSILAT ZATIM!!!` | Replion | Tomáš Richtr |
| `VERNER FIRMY LEADY -  TEDKA NEPOSILAT ZATIM!!!` | Effitex | Jakub Verner |
| `MIKESKA FIRMY LEADY` | Effitex | Petr Mikeška |
| `TOMASEK FIRMY LEADY` | Effitex | Michal Tomášek |
| `!! VONDRACEK FIRMY LEADY` | Effitex | Jakub Vondráček |
| `!! PROCHAZKA FIRMY LEADY` | Effitex | Milan Procházka |
| `!! BARTAK FIRMY LEADYY` | Effitex | Filip Barták |
| `Templates` | — | not a lead sheet, never parsed as leads |

Titles are stored exactly as they exist, including the double space in the
Verner title and the doubled `Y` in `LEADYY`. **Do not tidy them.** Matching is
exact first; a whitespace-drift fallback exists but reports
`matchedBy: "normalized"` so a rename stays visible. An unknown sheet resolves to
`unmapped` and its brand is never guessed.

This map is an **adapter for legacy data only**. In the new model `brandId` is
stored on the entity. Brand must not be derived long-term from a sheet title, a
person, an owner, a sending address or a campaign name.

Sheets whose titles contain `NEPOSILAT` are read for analysis and metrics only.
Phase 1 sends no mail from any sheet.

---

## 6. Deduplication rules

Signals, strongest first:

1. **website domain** — a shared registrable host is near-conclusive
2. **corporate e-mail domain** — same reasoning; free providers (gmail, seznam,
   outlook, …) are excluded, because `info@gmail.com` identifies nobody
3. **normalized company name** — diacritics folded, legal suffixes (`s.r.o.`,
   `a.s.`, `spol. s r.o.`, `gmbh`, `ltd`, …) and punctuation stripped; used as an
   identity only when no domain signal exists
4. **per-row fallback** — a unique key that can never merge with anything

Ambiguity is routed to review, never merged:

| Reason | Handling |
|---|---|
| `SAME_NAME_DIFFERENT_DOMAIN` | kept as **separate** companies + review item |
| `SAME_DOMAIN_DIFFERENT_NAME` | merged (domain match is deterministic) + review item recording the differing names |
| `NO_IDENTITY_SIGNAL` | free-provider e-mail and no company name → review item |

Rationale: merging two genuinely different firms silently destroys two
opportunities and is very hard to detect later. Keeping a duplicate is visible
and cheap to fix. So the code only merges on signals that cannot reasonably be
wrong.

---

## 7. Security constraints

- The Sheets integration requests **only** `spreadsheets.readonly`. A token
  minted from it cannot write even if the account holds Editor.
- Read-only is additionally enforced by a single GET-only helper, a URL
  allowlist, and the absence of any write method on the client interface.
  A colon is excluded from every allowlisted path segment specifically because
  Google's mutating calls are `:batchUpdate`, `:append`, `:clear` custom methods.
- Secrets are read through `readSecret()` and used immediately. They are never
  stored on an object, returned from a status function, serialised into an API
  response, or logged. Error handling logs `error.message` only, never the error
  object, so key material cannot leak through a stack.
- `src/server/config/env.ts` throws if it is ever evaluated in a browser bundle.
- `.env.local` is git-ignored; `.env.example` documents the schema with empty
  values.
- The `/api/dashboard/metrics` route is behind the existing app-wide middleware
  and returns env variable **names** only.

---

## 8. Known gaps in the current data

1. **Clients are not recorded anywhere.** Not in the sheets, not in any
   connected system. `recordedClients` is 0 by definition and must not be
   inferred from a reply or a meeting.
2. **Meetings are not recorded** — `meeting_booked` / `meeting_held` have no
   source yet.
3. **Interest is not recorded** — `interested` needs a human judgement or an
   explicitly-labelled classifier.
4. **Replies cannot be verified from the sheets.** The `ANSWERED_*` flag is
   hand-maintained and cannot separate a human reply from an auto-responder or a
   bounce. It is preserved as `legacyAnsweredStatus` and surfaced as a
   `NEEDS_REVIEW` event candidate, never as a domain fact.
5. **No mailbox is configured** in this project, so nothing about sending or
   receiving is measurable yet. Addresses must be supplied through env; they are
   never derived from names.
6. **Eniq and Speekly have no lead sheet and no mailbox.** Their zeros mean "not
   started".
7. **`sent at` date columns are unvalidated**, so no event candidate asserts a
   timestamp. `occurredAt` stays `null` rather than guessing a format.
8. **Row counts are not company counts.** The benchmark figures are row-level;
   after normalisation the brand-lead count will be lower.

---

## 9. Planned next phases (not started)

### 9.1 Migration of historical leads
1. Choose the database engine and hosting (open decision).
2. Translate `db/schema.sql` into the chosen migration tool; run the
   **structural** migration only.
3. Dry-run the transformation over the real sheets and publish the candidate
   report — companies, brand leads, contacts, duplicates, ambiguities — for human
   sign-off **before** anything is written.
4. Resolve the `dedupe_review` queue by hand. No automatic destructive merge.
5. Import approved candidates inside one transaction, writing a
   `SHEETS_IMPORT` `IMPORTED` event with an `idempotencyKey` per source row so a
   re-run cannot double-insert.
6. Keep Sheets read-only. Reconcile against the benchmark after import.

### 9.2 Manual business events
A small authenticated form to record `interested`, `meeting_booked`,
`meeting_held`, `client_won`, `client_lost` with `occurredAt`, `source` and
`actor`. Server-side validation: no `CLIENT_WON` without a preceding contact, no
event on an unknown lead, `CORRECTION` required to revise. Every write appends;
nothing updates.

### 9.3 Mailbox synchronisation
Per-brand IMAP config from env. Ingest `Message-ID`, `In-Reply-To`, `References`,
`From`, `To`, `Date` and the headers the classifier needs. Match by header, then
classify, then append `REPLIED` / `AUTO_REPLY` / `OUT_OF_OFFICE` / `BOUNCE` /
`DELIVERY_FAILURE`. Store outbound `Message-ID` at send time — without it,
inbound matching cannot work. Unmatched replies go to a review queue.

### 9.4 Calendly
Webhook → `MEETING_BOOKED` with `source: "CALENDLY"`, de-duplicated by the
Calendly event id as `idempotencyKey`. Calendly must remain **one** source among
several: meetings are also agreed by e-mail, by phone and in person, which is why
`source` is mandatory on every event.

### 9.5 Dashboard rewrite
Point the existing `/` overview and `/performance` pages at
`/api/dashboard/metrics`, remove the client-side zeros, and show every figure
with its source and its age. Replace the synthetic heatmap in
`src/lib/analytics.ts` — it is currently generated by a bell curve, not measured.

---

## 10. Commands

```bash
npm run dev            # dev server
npm run build          # production build
npm run typecheck      # tsc --noEmit
npm run lint           # eslint
npm test               # unit + integration tests (no credentials needed)
npm run verify:sheets  # MANUAL, read-only, needs real credentials
```

---

## 11. Phase 1.1 corrections

A corrective interphase applied before any database work. Nothing was migrated,
imported or written; Sheets stayed read-only.

### 11.1 Deduplication was destructive

Phase 1 used the registrable domain **alone** as a company identity, so every
row sharing a domain collapsed into one record. Four Clarion hotels became one
opportunity. Hotels, branches, franchises, brands and business units legitimately
share a domain.

New rule set — only **domain + name together** may auto-merge:

| Situation | Behaviour |
|---|---|
| same normalized name + same domain | automatic match |
| same domain, different name | separate accounts + review item |
| same name, different domain | separate accounts + review item |
| name only, no domain | row-unique + review item |
| domain only, no name | row-unique + review item |
| free-provider e-mail | never a company identifier |

Identity keys changed from `domain:<d>` to `acct:<domain>|<name>`, so
`TRANSFORM_RULES_VERSION` moved to `1.1.0` — runs made under 1.0.0 are not
comparable and the version now travels on every `ImportRun`.

Cross-row ambiguities are raised **once per affected domain or name**, not once
per row, so a reviewer gets one actionable item instead of N copies.

### 11.2 Company means "outreach target", not "legal entity"

The smallest safe change was taken deliberately. A full `Organization` /
`Account` split would have churned entities, repositories, the DDL, the pipeline,
every metric and every test, while the actual defect was a single identity rule.
`Company` therefore keeps its name, its **meaning** changes to business account,
and a new `organizationDomain` field groups siblings for reporting **without ever
merging them**. A dedicated `Organization` entity remains a clean future step —
the grouping key already carries the information.

### 11.3 ImportRun — a real snapshot boundary

Every read of the spreadsheet is now an `ImportRun` (`RUNNING` → `COMPLETED` /
`FAILED`) carrying `spreadsheetId`, `transformRulesVersion`, counts
(`fetchedRows`, `validRows`, `rejectedRows`, `ambiguousRows`) and an error.

- every `SheetSourceRow` has a mandatory `importRunId`;
- `transformSheets` throws `MixedSheetInputError` on inputs from two runs;
- `assertSingleImportRun` guards both metric entry points;
- `resolveMetricsSnapshot` picks the latest `COMPLETED` run; a `RUNNING` or
  `FAILED` run is never reported and never used as a fallback;
- requesting a non-completed run explicitly throws
  `ImportRunNotReportableError`;
- a finished run cannot be rewritten.

### 11.4 The availability funnel is explicit

One opaque "available" number became the steps that compose it: `rawLeadRows`,
`contactedRows`, `uncontactedRows`, `invalidRows`, `blockedRows`,
`duplicateRows`, `availableRows`, `availableBrandLeads`.

`repliedRows` is **not** part of the subtraction — a reply comes from an
already-contacted lead, so `contactedRows` removed it already. Exclusions are
counted only among the uncontacted, so no row leaves the funnel twice.

### 11.5 The 2 014 benchmark is disputed, not authoritative

`2 247 − 211 = 2 036`, not `2 014`; the 22 gap equals the reply count, which
suggests replies were subtracted a second time. `availableRows` is now `null` in
every benchmark (so it is never compared against), and the supplied values are
preserved only as documentation in `DISPUTED_AVAILABLE_ROWS` with the reason. The
real figure must come from the read-only pipeline over live data.

### 11.6 Fixture impact

The fixture grew from 10 to 11 source rows to cover the new cases, and the
expected outputs changed because the rules changed:

| Figure | Phase 1 | Phase 1.1 | Why |
|---|--:|--:|---|
| source rows | 10 | 11 | added a true-duplicate row |
| lead rows | 9 | 10 | same |
| accounts | 7 | 8 | `Decathlon` and `Decathlon CZ` on one domain are now two accounts |
| organisation domains | — | 6 | new metric |
| brand leads | 8 | 9 | the extra account brings its own opportunity |
| duplicates | 1 | 1 | now only the genuine same-name-same-domain row |
| review items | 1 | 2 | shared domain + a name-without-domain row |
| available rows | 4 | 5 | one more uncontacted account |
| availableBrandLeads | 3 | 4 | same |

---

## 12. Phase 1.2 corrections — runtime hardening and legacy cleanup

This interphase fixed defects found by actually running the dashboard, plus one
data-model error. No feature was added and no live data was connected.

### 12.1 `indexedDB is not defined` during SSR

**Root cause.** `src/lib/idb-storage.ts` is marked `"use client"`, which puts it
in the client bundle but does **not** prevent it from executing during server
rendering. The zustand store is created at module scope
(`src/store/use-app-store.ts`), so `persist` ran its rehydration on the server as
well: `getItem` resolved to `null`, the `onRehydrateStorage` callback called
`setHydrated(true)`, that state change triggered a persist write, and `setItem`
reached `idb-keyval`.

`idb-keyval` builds its default store **lazily** — `get`/`set`/`del` take
`customStore = defaultGetStore()` as a *default parameter*, so importing the
module touches nothing. The first real call, however, runs
`createStore('keyval-store', 'keyval')` → `indexedDB.open(...)`, which on Node is
`ReferenceError: indexedDB is not defined`. The old `setItem` rethrew it, so every
render also produced an `unhandledRejection`.

**Fix.** Guard each entry point with
`typeof window !== "undefined" && typeof indexedDB !== "undefined"`. On the server
the adapter is an honest no-op: reads return `null` rather than inventing state,
writes resolve rather than rejecting. A write that fails in a real browser falls
back to localStorage and only surfaces the error if that fallback also failed —
rethrowing after a successful write was itself a source of spurious rejections.

**Deliberately unchanged.** The default `get`/`set`/`del` are still called with no
custom store, so the database (`keyval-store`) and object store (`keyval`) names
are byte-identical and existing browser data is untouched. Verified in a real
browser: after seeding, `keyval-store` / `keyval` / key `apex-os-store` holds
32 788 leads (≈9.8 MB), schema version 14.

### 12.2 Legacy notices parked over the dashboard

**Root cause.** Four one-shot legacy components (`AutoImporter`, `NoteSyncer`,
`NoteSyncerV2`, `ColorSyncer`) were mounted globally in the app shell and each
gated its own floating notice on `pathname === "/"` — a leftover from when `/`
was the personal overview. On the company dashboard they therefore all fired at
once, matching over ~32 800 leads, and `NoteSyncerV2` and `ColorSyncer` share the
`bottom-36` position, so they stacked on top of each other over the funnel.

**Fix.** The mount itself is route-scoped. `LegacyLeadSyncers` renders them only
when `isLegacySyncRoute(usePathname())` matches, and each component's notice is
gated on the same predicate. The predicate lives in its own module
(`legacy-sync-routes.ts`) so the syncers can import it without an import cycle.

**Accepted impact.** The one-shot seed now runs on the first visit to
`/cold-calling` instead of on any page. Persisted `synced*` flags plus the
`triggered` refs keep it from repeating. This is documented in
`docs/HOW-TO-RUN-DASHBOARD.md`.

### 12.3 `/favicon.ico` 404

No icon was declared at all, so the browser probed `/favicon.ico`. Fixed by
adding an original `src/app/icon.svg` (a rounded tile with an ascending chevron;
no third-party mark, no network request) and declaring it in the layout metadata.
The served HTML now carries `<link rel="icon" href="/icon.svg">` and
`rel="shortcut icon"`; a real browser session made **zero** requests to
`/favicon.ico`. The route `/favicon.ico` still returns 404 when requested
directly — nothing requests it.

### 12.4 `/performance` was a second, contradicting dashboard

The route rendered a personal-productivity page (calls, habits, focus hours) that
read the store's `metrics` array, which a store migration had permanently
emptied. It showed nothing useful while presenting itself as "Výkon" right next
to a company dashboard with real (preview) figures — two disagreeing sources of
truth.

It is now a thin server component over the **same** `getDashboardSnapshot()`, and
the split between the two routes is by depth, not by data:

| Route | Answers | Sections |
|---|---|---|
| `/` | how are we doing | KPIs, aggregate trend, aggregate funnel, brand table |
| `/performance` | where exactly | per-brand funnels, per-brand trends, owner table, data quality |

The owner table and the data-quality panel **moved** rather than being copied, so
neither page is a hollow duplicate of the other. Filters carry across both links.

Removed with the old page: `components/performance/perf-heatmap.tsx` and
`analytics.ts#performanceHeatmap`. The heatmap measured nothing — it synthesised
an hour × weekday matrix by spreading a daily call count over a hard-coded bell
curve, so its "best calling hours" were an artefact of the formula.
`statusBreakdown()` was removed at the same time; it had no consumer anywhere.
Also removed as unreferenced after commit `733c8c6`:
`components/dashboard/kpi-card.tsx`, `ai-summary.tsx`, `dashboard-charts.tsx`.

### 12.5 The account model counted shared accounts once per owner

**Root cause.** Every lane carried a scalar `businessAccounts` count and the
aggregate simply added them. Several Effitex owners work overlapping slices of the
same account list, so the headline figure counted a shared account once per owner
— while the owner table implied each owner had an exclusive book of business.

**Fix — a real identity model, not a correction factor.** Each lane now owns a
half-open range in its **brand's** account index space, and the three figures are
set operations:

```text
uniqueAccounts     = |union of ranges|
assignedAccounts   = sum of |range|
multiOwnerAccounts = |part covered by 2 or more ranges|
```

Union and multi-cover come from a boundary sweep (`coverage()`): cut at every
endpoint, count covering ranges per elementary segment. That is order-independent
and correct for three or more owners on one account, which pairwise subtraction
is not. Ranges are grouped per brand before any arithmetic, because an Effitex
index and a Replion index are different identities.

`addStock()` was deleted. Row counts add, account counts do not, so every
aggregate calls `stockForLanes(lanes)` with the full lane set for its level and
derives account figures from identities instead of accumulating them.

Preview dataset figures:

| Scope | Unique accounts | Assignments | Shared |
|---|--:|--:|--:|
| Effitex | 2 316 | 2 491 | 175 |
| Replion | 388 | 388 | 0 |
| Eniq | 154 | 154 | 0 |
| Speekly | 88 | 88 | 0 |
| **Company** | **2 946** | **3 121** | **175** |

Two invariants are asserted in `tests/dashboard/multi-owner-accounts.test.ts`:
the per-owner `sharedAccounts` sum to `2 x multiOwnerAccounts` (each shared
account is seen from both sides), and flow metrics are provably unchanged by the
account model.

**Terminology.** `OwnerPerformance` gained `sharedAccounts`, and the owner table
renders "Přiřazené účty" plus "Z toho sdílené", with a card description stating
that the column may sum higher than the unique-account KPI. The KPI and the brand
table report unique accounts. `businessAccounts` no longer exists in the contract.

### 12.6 KPI label overflow at 1366 px

Seven KPI cards in one row leave the label roughly 62 px, and "DOMLUVENÉ SCHŮZKY"
is a single ~69 px word once uppercase letter-spacing is applied, so it spilled
past the card padding. Fixed with `break-words` on the label and `flex-wrap` on
the change row. Verified: zero clipped elements at 1600 / 1366 / 768 / 390 px on
both routes, and no horizontal document scrolling at any of them. Wide tables
overflow inside their own `overflow-x-auto` container, which is intended.

### 12.7 What was verified in a real browser

Driven over the Chrome DevTools Protocol against `npm run dev`, logging in
through the real form. Across `/login`, `/`, `/performance`, `/?period=3m`,
`/?period=12m`, `/?brand=effitex`, `/?brand=replion&period=3m`,
`/performance?brand=effitex&period=12m` and `/cold-calling`:

- 0 console errors, 0 console warnings, 0 uncaught exceptions
- 0 failed requests and no response with status >= 400
- 0 requests to `/favicon.ico`; `<title>` is `Apex Dashboard` everywhere
- no `NaN` and no `Infinity` in any rendered page
- `/` watched for 60 s on a fresh browser profile: no legacy notice ever appeared
- `/cold-calling`: the notice does appear ("Naimportováno 32 788 leadů") and the
  data is persisted, so route-scoping did not disable the legacy work
- returning to `/`, including via client-side navigation, stays clean
- the server log for the same session contains no `indexedDB is not defined` and
  no `unhandledRejection`

The empty state was verified on a second server started with
`DASHBOARD_PREVIEW_MODE=false`: mode `unavailable`, label "Zdroj nepřipojen", no
preview badge, dashes instead of numbers.
