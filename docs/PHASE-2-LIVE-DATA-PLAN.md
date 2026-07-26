# Fáze 2 — plán napojení reálných dat

**Stav: NESPUŠTĚNO.** Tento dokument je příprava. V runu, který vytvořil preview
dashboard, nebylo z fáze 2 provedeno nic — žádná credentials, žádný import,
žádná migrace, žádný zápis kamkoli.

Účelem tohoto oddělení je, aby se vývojové preview nemohlo nepozorovaně
proměnit v produkční datový proces bez samostatného auditu a schválení.

---

## 1. Cíl fáze 2

Nahradit ukázková data **skutečnými čísly** z Google Sheets, a to tak, aby:

1. dashboard ukazoval reálný stav napříč brandy Effitex, Replion, Eniq a Speekly,
2. Google Sheets zůstal po celou fázi **read-only**,
3. proběhl nejdřív **dry-run** s reportem k ručnímu odsouhlasení,
4. do databáze se nic nezapsalo, dokud výsledek dry-runu neschválíš,
5. rozdíl proti dnes známým kontrolním číslům byl vysvětlený, ne zahlazený.

Fáze 2 **nezahrnuje** mailboxy, odpovědi z IMAP ani Calendly. To je fáze 3 —
`replied`, `interested`, `meeting_booked` a `client_won` zůstanou po fázi 2 dál
`NOT_RECORDED`, protože pro ně ve Sheets není spolehlivý zdroj.

---

## 2. Předpoklady

Nic z fáze 2 se nesmí spustit, dokud neplatí všechny body:

| # | Předpoklad | Jak se ověří |
|---|---|---|
| 1 | **Samostatně schválené read-only credentials.** Service account má vlastní klíč vytvořený pro tento účel. | Klíč je v `.env.local`, nikdy v Gitu. |
| 2 | **Potvrzený přístup ke spreadsheetu.** Service account je nasdílený u `Effitex leady v3`. Pro fázi 2 stačí **Viewer**. | `npm run verify:sheets` vrátí `VERIFIED`. |
| 3 | **Potvrzená databázová strategie.** Vybraný engine (PostgreSQL / SQLite) a hosting. | Písemné rozhodnutí — dnes otevřená otázka. |
| 4 | **Záloha.** Export spreadsheetu do XLSX/CSV před jakoukoli operací. | Soubor uložený mimo projekt, s datem. |
| 5 | **Samostatný audit oprávnění.** Kontrola, kdo všechno má k spreadsheetu přístup a s jakou rolí. | Screenshot sdílení + seznam účtů. |
| 6 | **Čistý Git stav.** | `git status` je prázdný, HEAD je známý commit. |
| 7 | **Výslovné schválení.** Písemné „ano, spusť fázi 2". | Bez toho se nespouští nic. |

Kritická poznámka k bodu 2: **ID spreadsheetu vždy kopíruj z URL, nikdy
nepřepisuj ručně.** Znaky `O` a `0` se v něm pletou a špatné ID selže jako
neprůhledná chyba 404.

---

## 3. Navržený live data flow

```text
Google Sheets read-only adapter        (už hotový, scope spreadsheets.readonly)
        ↓
mapování hlaviček podle textu          (už hotové, header-map.ts)
        ↓
parsování řádků + validace             (už hotové, legacy-row-parser.ts)
        ↓
normalizace + identita účtu            (už hotové, dedupe.ts)
        ↓
deduplikace (domain + name)            (už hotové, nikdy destruktivní)
        ↓
dry-run ImportRun                      ← FÁZE 2 začíná tady
        ↓
review report (companies / brand leads / duplicity / nejednoznačnosti)
        ↓
    ⛔ RUČNÍ SCHVÁLENÍ ČLOVĚKEM ⛔
        ↓
teprve potom případný databázový import
```

Podstatné: prvních pět kroků už v projektu existuje a je pokryto testy. Fáze 2
k nim přidává jen **spuštění nad reálnými daty**, sestavení reportu a — až po
schválení — persistenci.

---

## 4. Čtyři jasně oddělené režimy

| Režim | Zdroj čísel | Zápis | Zapíná se |
|---|---|---|---|
| **preview** | smyšlený deterministický dataset | žádný | `DASHBOARD_PREVIEW_MODE=true` |
| **dry-run** | reálná data z Sheets, jen v paměti | žádný | samostatný script, ruční spuštění |
| **live read-only** | reálná data z Sheets, počítaná při requestu | žádný | až po schválení dry-runu |
| **produkční import** | reálná data zapsaná do databáze | **ANO** | samostatné výslovné schválení |

Tyto režimy se nikdy nesmějí prolnout. Konkrétně:

* preview **nesmí** být fallback pro chybějící live data,
* live režim **nesmí** při chybě spadnout do preview,
* dry-run **nesmí** nic zapsat, ani „jen cache",
* produkční import **nesmí** proběhnout automaticky po dry-runu.

Dnešní kód tohle drží: `getDashboardSnapshot()` má jediné rozhodovací místo a
preview je za výhradní env branou. Chyba vrací režim `error`, nikdy preview.

---

## 5. Požadované bezpečnostní kontroly

Před spuštěním fáze 2:

1. `npm test` — celá sada testů zelená.
2. `npm run typecheck`, `npm run lint`, `npm run build` — vše zelené.
3. `git status` — čistý strom.
4. Ověřit, že `.env.local` **není** v Gitu: `git check-ignore -v .env.local`.
5. Ověřit, že v diffu nejsou žádné secrets.
6. Ověřit, že service account má na spreadsheetu roli **Viewer** (ne Editor).
7. Záloha spreadsheetu vytvořená a uložená.

Během fáze 2:

8. Žádný příkaz nesmí zapisovat do Sheets — viz sekce 6.
9. Dry-run report projít očima, ne jen odklikat.
10. Nejednoznačné deduplikační případy vyřešit ručně, nikdy dávkově.

---

## 6. Jak ověřit, že Sheets adapter nepoužívá write metody

Read-only je vynucené **čtyřmi nezávislými mechanismy** a to je potřeba ověřit,
ne předpokládat:

| # | Mechanismus | Jak ověřit |
|---|---|---|
| 1 | OAuth scope je pouze `spreadsheets.readonly` | `src/server/sheets/auth.ts`, konstanta `SHEETS_READONLY_SCOPE` |
| 2 | Jediný privátní `getJson()` s `method: "GET"` | `src/server/sheets/read-only-client.ts` |
| 3 | Allowlist URL odmítá `:batchUpdate`, `:append`, `:clear` | funkce `isReadOnlySheetsUrl()` |
| 4 | Na rozhraní transportu neexistuje žádná zápisová metoda | `SheetsReadOnlyTransport` |

Automatická kontrola, která spadne, kdyby kdokoli přidal zápis:

```powershell
npx vitest run tests/sheets/no-write-guarantee.test.ts
```

Ten test čte zdrojové soubory a selže, pokud se ve `src/server/sheets/`
objeví `POST`, `PUT`, `PATCH`, `DELETE` nebo zapisovatelný scope.

Ruční kontrola:

```powershell
Select-String -Path src\server\sheets\*.ts -Pattern 'method:\s*"(POST|PUT|PATCH|DELETE)"'
Select-String -Path src\server\sheets\*.ts -Pattern 'batchUpdate|:append|:clear'
```

Obojí musí vrátit prázdno (kromě komentářů a allowlistu, který je odmítá).

Navíc: i kdyby service account měl roli Editor, token vydaný pro
`spreadsheets.readonly` zápis neprovede — Google ho odmítne. Read-only je tedy
vynucené i na straně credentials, ne jen v našem kódu.

---

## 7. Jak ověřit, že benchmark není fallback

Kontrolní čísla od businessu (Effitex 2 247 řádků, 211 osloveno, 26 odpovědí)
jsou **ověřovací vzorek, nikdy výsledek**. Ověření:

1. Sporná hodnota `availableRows` je z autoritativních očekávání odstraněná —
   v `BRAND_BENCHMARKS` je `null`. Původní číslo 2 014 zůstává jen jako
   dokumentace v `DISPUTED_AVAILABLE_ROWS` s vysvětlením
   (2 247 − 211 = 2 036, rozdíl 22 se rovná počtu odpovědí).
2. Když zdroj nejde přečíst, vrací se `null` a `matches: null`, ne benchmark.

Automatická kontrola:

```powershell
npx vitest run tests/metrics/import-run.test.ts
```

Obsahuje testy „benchmark není produkční fallback", které kontrolují, že se do
`actual` hodnot žádné benchmarkové číslo nedostane.

Ruční kontrola po zapojení live dat: vypnout credentials, otevřít `/` a potvrdit,
že se zobrazí prázdný stav — **ne** čísla 2 247 / 211 / 26.

---

## 8. Jak otestovat reálná data bez databázového zápisu

Tohle je jádro fáze 2 a dělá se **v tomto pořadí**:

### Krok 8.1 — ověřit přístup

```powershell
npm run verify:sheets
```

Read-only. Vypíše stav přístupu, nalezené a chybějící listy, listy, které mapa
nezná, a plné srovnání s benchmarkem po jednotlivých listech. Nic nezapisuje a
nic neukládá.

Očekávané výsledky:
* `VERIFIED` → pokračuj,
* `MISSING_CREDENTIALS` → chybí klíč v `.env.local`,
* `ACCESS_DENIED` → spreadsheet není nasdílený service accountu,
* `SPREADSHEET_NOT_FOUND` → špatné ID (překontroluj `O` vs `0`).

### Krok 8.2 — dry-run nad reálnými daty

Zapojit `getDashboardSnapshot()` na živý zdroj tak, že načte Sheets read-only a
projde **stejnou** derivační vrstvou (`src/server/dashboard/derive.ts`), kterou
dnes používá preview. Výsledek se jen zobrazí, nikam se neukládá.

Kontrolní seznam k dry-runu:
* počet zdrojových řádků vs. benchmark, po listech,
* počet unikátních e-mailů,
* počet rozpoznaných účtů (bude **nižší** než počet řádků — to je správně),
* počet brandových leadů,
* počet duplicit,
* počet nejednoznačných záznamů k ruční kontrole,
* každý nenulový rozdíl proti benchmarku vysvětlený.

### Krok 8.3 — review report

Vygenerovat report kandidátů (companies, contacts, brand leads, duplicity,
nejednoznačnosti) jako soubor k prohlédnutí. Vyřešit frontu `dedupe_review`
ručně. Automatické destruktivní sloučení firem se neprovádí — pobočky, hotely a
franšízy jedné skupiny sdílejí doménu a jsou to samostatné obchodní cíle.

### Krok 8.4 — teprve potom databáze

Až po schválení reportu:
1. spustit **strukturální** migraci podle `src/server/db/schema.sql`,
2. naimportovat schválené kandidáty v jedné transakci,
3. ke každému zdrojovému řádku zapsat event `IMPORTED` s `idempotencyKey`, aby
   opakované spuštění nemohlo data zdvojit,
4. po importu znovu srovnat s benchmarkem.

---

## 9. Návrh rollbacku

| Co selže | Rollback |
|---|---|
| `verify:sheets` neprojde | Nic se nestalo, žádný rollback není potřeba. |
| Dry-run vrátí nesmyslná čísla | Nic se nezapsalo. Opravit mapování/pravidla a spustit znovu. |
| Migrace selže v polovině | Migrace běží v transakci → automatický rollback. Ověřit `\dt` a spustit znovu. |
| Import zapsal špatná data | `DELETE FROM` podle `import_run_id` — proto má každý řádek povinné `importRunId`. Event log je append-only, takže se opravuje **korekčním eventem**, ne mazáním. |
| Databáze je nepoužitelná | Obnovit ze zálohy z bodu 4 předpokladů. Sheets je nedotčený, protože byl celou dobu read-only. |
| Dashboard po zapojení lže | Vypnout live režim, dashboard se vrátí do prázdného stavu. Preview se nezapne. |

Nejsilnější pojistka: **Google Sheets se v celé fázi 2 nemění.** Zdrojová data
tedy nelze poškodit a v nejhorším případě se zahodí databáze a začne se znovu.

---

## 10. Co musíš schválit před spuštěním

Seznam rozhodnutí, která nemůžu udělat za tebe:

1. **Databázový engine a hosting.** PostgreSQL vs. SQLite; kde poběží. Dnes
   otevřená otázka a blokuje persistenci.
2. **Rozsah credentials.** Potvrdit, že service account má na spreadsheetu roli
   **Viewer**, ne Editor.
3. **Definice `client_won`.** Co přesně je uzavřený klient — podpis, první
   faktura, potvrzená objednávka? V Sheets to není a bez toho zůstane
   `NOT_RECORDED`.
4. **Definice `interested`.** Kdo a podle čeho rozhoduje, že odpověď znamená
   obchodní zájem.
5. **Jak řešit nejednoznačné duplicity.** Kdo vlastní frontu `dedupe_review`.
6. **Zda smí fáze 2 vůbec zapisovat do databáze**, nebo se zastaví na live
   read-only a persistence přijde až později.
7. **Odsouhlasení rozdílů proti benchmarku**, které dry-run najde.
8. **Kdo má na dashboard vidět.** Rozhoduje, jestli stačí dnešní jedno heslo.

---

## 11. Příkazy, které se smí spustit až po schválení

Read-only, bezpečné (ale i tak jen po výslovném pokynu):

```powershell
npm run verify:sheets
```

Strukturální migrace — až po schválení bodů 1 a 6:

```powershell
# tvar záleží na vybraném nástroji; příklad pro psql
psql "$env:DATABASE_URL" -f src\server\db\schema.sql
```

Import — až po schválení review reportu:

```powershell
# script, který fáze 2 teprve vytvoří; poběží v transakci a bude idempotentní
npm run import:sheets -- --dry-run     # nejdřív VŽDY tohle
npm run import:sheets -- --confirm     # teprve potom, a jen po kontrole
```

---

## 12. Příkazy, které se v tomto runu spustit nesmějí

Nic z následujícího nebylo spuštěno a bez samostatného schválení se spustit nesmí:

```powershell
npm run verify:sheets          # sahá na reálný spreadsheet
psql ... -f schema.sql         # jakákoli SQL migrace
npx prisma migrate ...         # jakákoli ORM migrace
npx drizzle-kit push ...       # totéž
npm run import:sheets          # produkční import
```

Dále se nesmí:

* zapisovat do Google Sheets (`values.update`, `values.append`, `values.clear`,
  `batchUpdate`),
* vytvářet produkční databázi,
* spouštět historický backfill,
* připojovat mailboxy nebo číst IMAP,
* odesílat e-maily nebo vytvářet drafty,
* připojovat Calendly,
* používat reálná credentials,
* pracovat se starou složkou `cold-outreach`.

---

## 13. Odhad rozsahu

| Krok | Odhad | Blokuje |
|---|---|---|
| 8.1 ověření přístupu | minuty | credentials + sdílení |
| 8.2 dry-run nad reálnými daty | půl dne | 8.1 |
| 8.3 review report + ruční deduplikace | podle počtu nejednoznačností | 8.2 |
| 8.4 migrace + import | půl dne | rozhodnutí o databázi |
| srovnání s benchmarkem a vysvětlení rozdílů | půl dne | 8.4 |

Nejkratší cesta k prvnímu reálnému číslu je **8.1 + 8.2** — to samo o sobě
nevyžaduje databázi a nic nezapisuje.
