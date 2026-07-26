# CLAUDE.md — apex-dashboard

Instructions for any agent or developer working in this repository. Read this
before changing anything.

---

## 1. Purpose

`apex-dashboard` is the internal company workspace for four brands:

| Brand | What it sells |
|---|---|
| **Effitex** | automation, AI automation, process digitalisation, custom apps, AI assistants |
| **Replion** | AI e-mail assistant that answers inbound mail |
| **Eniq** | AI assistants across 7 channels (web chat, voice, phone, e-mail, WhatsApp, Instagram, Messenger) |
| **Speekly** | voice assistant embedded on a website (newest, no domain yet) |

It answers, per brand: how many leads are available, how many were contacted,
how many replied, how many meetings were booked and held, and how many clients
were won.

This project is the **single source of truth** for company/account data, brand
leads, contacts, owners, mailbox configuration, campaigns, sent and inbound
messages, business events, meetings, clients, metrics, dashboard APIs and sync
logic.

---

## 2. Hard prohibitions

These are not preferences. Violating any of them invalidates the work.

### 2.1 The legacy `cold-outreach` project is off limits

There is an old folder at `D:\cold-outreach`. **Never**:

- read from it, copy code out of it, or use it as a reference for new code;
- modify, delete or run anything in it (no build, no tests, no migrations, no git);
- use its configuration, environment variables or credentials;
- reference it from this project or create any runtime dependency on it.

Not even as a fallback. If a needed answer seems to live only there, report the
gap instead of reaching for it.

> The shell's default working directory may be `D:\cold-outreach`. Always use
> absolute paths into `C:\Users\servis\apex-dashboard`.

The Google service account is named `cold-outreach-sheets@…iam.gserviceaccount.com`.
That is an external Google identity that happens to contain the string — it is
**not** a reference to the local folder and is fine to use.

### 2.2 Google Sheets is READ-ONLY without explicit approval

No write, update, append, clear, batchUpdate, cell change, sheet creation or
sheet deletion. Ever, unless the owner explicitly approves it in writing for a
specific task.

Read-only is enforced four independent ways (`src/server/sheets/`):
1. the OAuth scope is `spreadsheets.readonly` only;
2. every request goes through one private `getJson()` that hardcodes `GET`;
3. the URL is checked against an allowlist that rejects `:batchUpdate`,
   `:append` and `:clear` custom methods;
4. the transport interface exposes no method capable of writing.

`tests/sheets/no-write-guarantee.test.ts` fails if any of that regresses.

### 2.3 No migration or import without explicit approval

Do not run the SQL migration, do not create the database, do not backfill, do
not import production data. `src/server/db/schema.sql` is a **specification**,
not an executed migration.

### 2.4 No mail, no mailbox changes, no Calendly

No sending, no drafts, no mailbox mutation, no Calendly sync — model and tests
only.

### 2.5 Preview data is never a fallback

The main dashboard has a development-only preview mode, gated by
`DASHBOARD_PREVIEW_MODE=true` (that exact string — anything else is OFF).

- Preview numbers are **invented**. They exist to develop and review the UI.
- The gate in `src/server/dashboard/preview-mode.ts` is the ONLY way in.
- A missing source, a failed source, a database error or any other failure must
  **never** reach for preview data. Missing → `unavailable`, broken → `error`,
  both render the empty state with no figures at all.
- Preview must never weaken authentication, connect a mailbox, start an import,
  or write to Sheets or a database.
- Do not enable it in a production environment.

Enforced by `tests/dashboard/preview-mode.test.ts`,
`tests/dashboard/snapshot.test.ts` and `tests/dashboard/preview-isolation.test.ts`
(the last one also fails if the dashboard data layer ever gains a write, a
`fetch`, or an import of the Sheets transport).

### 2.6 A benchmark is never a result

Business-supplied benchmark figures live in `src/server/metrics/benchmark.ts`.
They are a verification sample. **Never** render one as a production figure and
**never** use one as a fallback when the live pipeline produces no value. When
the source cannot be read, return `null` and say why — never a zero, never a
benchmark.

---

## 3. Architecture

```
Google Sheets (read-only) ─▶ src/server/sheets/     transport, headers, parsing
                            ─▶ src/server/transform/ identity, dedupe, lineage
                            ─▶ src/server/metrics/   THE authoritative figures
                            ─▶ src/app/api/…/route   serialise only
                            ─▶ React components      render only
src/server/domain/        entities, enums, business rules
src/server/repositories/  contracts + in-memory reference implementation
src/server/config/        brands, people, sheet map, mailboxes, env
src/server/db/schema.sql  target DDL — NOT executed
```

**Layering rule.** Business definitions live in `src/server/domain/rules/` and
`src/server/metrics/`. A React component may display a number but must never
re-derive what `contacted`, `replied`, `available`, `interested` or `client`
means. API routes are thin serialisers.

Stack: Next.js 15.5 App Router, React 18, TypeScript strict, alias `@/*` →
`src/*`. No ORM and no database yet — that is a deliberate, documented decision
(see `docs/ARCHITECTURE-PHASE-1.md`), not an oversight.

---

## 4. Domain definitions

### Company — an outreach target (business account)
**Not** necessarily a legal entity. Hotels, branches, franchises, brands and
business units share a domain but are separate opportunities, so four Clarion
hotels on one website are **four** Companies. `organizationDomain` groups
siblings for reporting and is **never** a merge key.

### Account
Currently the same record as `Company` — the name reflects the semantics above.
A separate `Organization` (legal parent) entity is a planned future split; the
grouping key already exists to make it cheap.

### BrandLead — one commercial opportunity = Account × Brand
Unique `(companyId, brandId)`. Decathlon approached by Effitex and by Eniq is
**one** Company and **two** BrandLeads. Counted once in total accounts, once per
brand in brand performance.

### Contact — a person / contact point at an account
Attached to `companyId`, never to a BrandLead, so contacts are not duplicated
when several brands work the same account. Deduplicated on `normalizedEmail`.

### LeadEvent — append-only business fact
Carries `brandId`, `brandLeadId`, `type`, `occurredAt` (real world) **and**
`recordedAt` (when written down), `source`, `actor`, `metadata`,
`idempotencyKey`, `correctsEventId`.

Append-only is structural: no update/delete on the repository interface, stored
objects are frozen, and the DDL installs `BEFORE UPDATE`/`BEFORE DELETE`
triggers. Fix a mistake by appending a `CORRECTION` event that references the
original — never by editing history.

### ImportRun — the snapshot boundary
One read of the spreadsheet. Every `SheetSourceRow` belongs to exactly one run.
Production metrics always come from **one** run whose status is `COMPLETED`;
`RUNNING` and `FAILED` runs are never reported and never used as a fallback.
Default snapshot = latest `COMPLETED`.

---

## 5. Metric rules

### Lifecycle vocabulary — six separate facts

```
replied         a human wrote back (any sentiment, a refusal included)
interested      the reply expressed real commercial interest
meeting_booked  a meeting was confirmed
meeting_held    the meeting actually happened
client_won      paid cooperation agreed / signed / ordered, in writing
client_lost     the opportunity closed unsuccessfully
```

Never infer one from another:
`meeting_booked ≠ client_won` · `replied ≠ interested` · `interested ≠ meeting_booked`.

Do not use the phrase "domluvený klient" — it is ambiguous.

### Replies
Counts as `replied`: any genuine human message. Never counts: auto-replies,
out-of-office, bounces, undeliverable notices, delivery-failure notifications,
system mail — each gets its own classification.

Match a reply by `In-Reply-To` against a sent `Message-ID` (primary), then
`References` newest-first (secondary). **Never** by subject, sender, recipient or
time proximity. An unmatched reply is reported as unmatched.

### availableLead
A BrandLead is available when **all** hold:
no first e-mail sent · not `INVALID_LEAD` · not `DO_NOT_SEND` ·
not `DO_NOT_CONTACT` · not a duplicate `(company × brand)`.

Derived on read, never a stored flag.

### The availability funnel — report every step

```
rawLeadRows
  − contactedRows        (a first e-mail went out)
  = uncontactedRows
  − invalidRows          (INVALID_LEAD, among the uncontacted only)
  − blockedRows          (DO_NOT_SEND / DO_NOT_CONTACT, uncontacted only)
  = availableRows        (row level)
  → availableBrandLeads  (domain level, after the availableLead rule)
```

**`repliedRows` is never subtracted.** A reply comes from an already-contacted
lead, so `contactedRows` removed it already; subtracting again double-counts.
This was the likely cause of the disputed Effitex figure of 2 014
(2 247 − 211 = 2 036; the 22 gap equals the reply count). That number has been
removed from the authoritative expectations — see `DISPUTED_AVAILABLE_ROWS`.

Exclusions are counted **only among the uncontacted**, so no row leaves the
funnel twice.

### Never confuse rows with accounts
Report separately: source rows · unique e-mails · accounts (companies) ·
organisation domains · brand leads · duplicates · ambiguous records. A row count
is not an account count.

### An account can have several owners — never add account counts
One business account may be worked by more than one owner, so three different
numbers exist and each answers a different question:

| Field | Question | Rule |
|---|---|---|
| `accounts.uniqueAccounts` | how many accounts are there? | a shared account counts **once** |
| `accounts.assignedAccounts` | how many account–owner relationships? | a shared account counts **once per owner** |
| `accounts.multiOwnerAccounts` | how many accounts are shared? | distinct accounts with ≥ 2 owners |

Hard rules:

- **Never sum per-owner account counts into a total.** That is exactly the bug
  that inflated the old headline figure. There is deliberately no `addStock()`
  helper any more; aggregates call `stockForLanes(lanes)` with the full lane set
  for the level being reported, so account numbers are always derived from
  identities rather than accumulated. Row counts add; account counts do not.
- Deduplicate on **account identity** in the data layer
  (`derive.ts#accountMetricsForLanes`). Never divide, estimate or scale in the
  UI to compensate for double counting.
- Identity spaces are **per brand**. Group by brand before any set arithmetic —
  an Effitex account index and a Replion account index are different accounts.
- Handle three or more owners on one account correctly. The boundary sweep in
  `coverage()` does; pairwise subtraction does not.
- Flow metrics (contacted, replies, interest, meetings, clients) are **never**
  touched by the account model. Sharing an account does not duplicate an e-mail.
- In the UI, name the two figures differently — "Obchodní účty" (unique) vs
  "Přiřazené účty" + "Z toho sdílené" (per owner) — and say so in the card
  description. A column that can legitimately sum higher than the KPI must
  explain why on screen, not only in the code.

### No data ≠ zero
A metric with no evidence returns
`{ status: "NOT_RECORDED", value: null, reason }`. Never estimate. Clients,
meetings and interest are currently not recorded anywhere.

---

## 6. Deduplication rules

Only **domain + name together** may auto-merge. Everything weaker stays a
separate outreach target until a human merges it.

| Situation | Behaviour |
|---|---|
| same normalized name **+** same domain | ✅ automatic match |
| same domain, **different** name | ❌ separate accounts + review item |
| same name, **different** domain | ❌ separate accounts + review item |
| name only, no domain | ❌ row-unique + review item |
| domain only, no name | ❌ row-unique + review item |
| free-provider e-mail (gmail, seznam, …) | ❌ never a company identifier |

Cross-row ambiguities are raised **once per affected domain or name**, not once
per row. Ambiguous cases go to the review queue (`dedupe_review`), never to an
automatic merge: a wrong merge silently destroys two opportunities and is hard
to detect, while a duplicate is visible and cheap to fix.

Name normalisation folds diacritics and strips legal suffixes
(`s.r.o.`, `a.s.`, `spol. s r.o.`, `gmbh`, `ltd`, …).

---

## 7. Source sheets

Spreadsheet **`Effitex leady v3`**, id `1SZ0zbvwEco4LiytGBO9WXbEY00O3eqISEgJtSUFKCsw`.

The one and only mapping lives in `src/server/config/legacy-sheets.ts`:

| Sheet (verbatim) | Brand | Owner |
|---|---|---|
| `RICHTR REPLION LEADY - TEDKA NEPOSILAT ZATIM!!!` | Replion | Tomáš Richtr |
| `VERNER FIRMY LEADY -  TEDKA NEPOSILAT ZATIM!!!` | Effitex | Jakub Verner |
| `MIKESKA FIRMY LEADY` | Effitex | Petr Mikeška |
| `TOMASEK FIRMY LEADY` | Effitex | Michal Tomášek |
| `!! VONDRACEK FIRMY LEADY` | Effitex | Jakub Vondráček |
| `!! PROCHAZKA FIRMY LEADY` | Effitex | Milan Procházka |
| `!! BARTAK FIRMY LEADYY` | Effitex | Filip Barták |
| `Templates` | — | **not a lead sheet**, never parsed as leads |

Rules:
- Titles are stored **verbatim**, including the double space in the Verner title
  and the doubled `Y` in `LEADYY`. Do not tidy them.
- Brand attribution may come from **this map only**. Never derive a brand from a
  sheet title, a person, an owner, a sending address or a campaign name anywhere
  else in the code.
- An unmapped sheet resolves to `unmapped`; its brand is never guessed.
- Columns are matched by **header text**, not by column letter — an inserted
  column must fail loudly, not shift every number silently.
- Sheets containing `NEPOSILAT` may be read for analysis only.
- Eniq and Speekly have no lead sheet and no mailbox yet. Their zeros mean
  "not started", not "measured zero".

---

## 8. Secrets

- Secrets are read only through `readSecret()` in `src/server/config/env.ts` and
  used immediately. Never stored on an object, returned from a status function,
  serialised into an API response, or logged.
- Error handling logs `error.message` only — never the error object, which could
  echo key material through a stack.
- `src/server/config/env.ts` throws if evaluated in a browser bundle.
- Mailbox addresses come **only** from environment variables. Never derive one
  from a person's name, a brand name, a sheet title or a guessed format. An
  unset address is reported as missing configuration.
- `.env.local` is git-ignored and must stay that way. `.env.example` documents
  the schema with empty values.
- API responses may contain env variable **names**, never values.

---

## 9. Mandatory checks

Run all four before declaring anything done. Fix what your own changes broke.

```bash
npm test           # unit + integration, no credentials needed
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run build      # next build
```

`npm run verify:sheets` talks to the real spreadsheet (read-only) and needs real
credentials. It is excluded from `npm test` and **must not be run without the
owner's explicit go-ahead**.

Note: `eslint-config-next` is pinned to `^15` to match Next 15. Installing
`latest` pulls v16, whose React Compiler rules report ~22 errors in pre-existing
UI files — a version mismatch, not a finding.

---

## 10. Client runtime rules

These exist because each one was a real defect, not a hypothetical.

### `"use client"` does not stop server execution
A module marked `"use client"` still runs during SSR. Anything that touches a
browser-only global must guard at the **call site**, with `typeof`:

```ts
typeof window !== "undefined" && typeof indexedDB !== "undefined"
```

The zustand store is created at module scope, so `persist` rehydrates on the
server too: `getItem` → `onRehydrateStorage` → `setHydrated(true)` → a state
change → a persist write → `setItem`. Every one of those entry points must be
server-safe. On the server the storage adapter is an honest no-op: reads return
`null` (never fabricated state), writes resolve without pretending to persist.

### Never reject a promise the caller cannot handle
The old `setItem` rethrew `ReferenceError: indexedDB is not defined`, which
surfaced as an `unhandledRejection` on every render. Report a failure only when
nothing worked: if the localStorage fallback did persist the value, resolve.
Equally, do not swallow a genuine failure — an empty `catch` is not a fix.

### Never change the IndexedDB database or store name
Persistence uses `idb-keyval`'s **default** store, which pins the database name
to `keyval-store` and the object store to `keyval`. Passing a custom store, or
introducing `createStore(...)`, silently moves every existing user's data to a
different database and looks like data loss. `tests/lib/idb-storage-browser.test.ts`
asserts the call shape for this reason.

### Legacy one-shot syncers belong to their own route
`AutoImporter`, `NoteSyncer`, `NoteSyncerV2` and `ColorSyncer` seed and reconcile
~32 800 legacy leads. They mount only on the routes listed in
`src/components/legacy/legacy-sync-routes.ts` (currently `/cold-calling`), via
`LegacyLeadSyncers`. Do not mount them in the app shell again: they used to gate
their notices on `pathname === "/"` from the era when `/` was the personal
overview, so two of them stacked on top of each other over the company funnel.

Fix problems like that in the runtime. Do not hide UI with CSS, do not remove
DOM nodes, and never disable an error overlay instead of fixing the error.

### One dashboard implementation, two depths
`/` and `/performance` both render the same `DashboardSnapshot` from the same
server derivation, with the same filters and the same source modes. `/` answers
"how are we doing", `/performance` answers "where exactly", and nothing is
duplicated between them. Do not add a second dashboard, a second data model, or
a page that re-derives a metric the contract already defines.

---

## 11. Working conventions

- Keep business logic on the server; components render.
- Prefer the smallest safe change. Document the reasoning for any significant
  technical decision in the code, next to it.
- Never invent missing data. Use `null`, an explicit unknown state, or a
  validation warning.
- Preserve lineage: every figure must be traceable to `importRunId` +
  `sheetName` + `rowNumber`.
- Do not touch unrelated parts of the codebase.
- Report honestly: if something is unverified, say "unverified" — not zero.
