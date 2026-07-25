# Firemní dashboard — co je potřeba k propojení na reálná data

**Projekt:** apex-dashboard (`C:\Users\servis\apex-dashboard`) — složka byla 26. 7. 2026 přejmenována z `apex-os-recovered`
**Datum analýzy:** 25. 7. 2026
**Cíl:** Z apex-os udělat firemní workspace, který ukazuje reálná data čtyř firem — **Effitex, Replion, Eniq, Speekly** — na jednom místě.

---

## 1. Shrnutí na jeden odstavec

Apex-os je dnes **osobní produktivní nástroj pro jednoho člověka**, ne firemní workspace. Běží celý v prohlížeči, žádná data neukládá na server, žádný zdroj pravdy nemá a **pojem „firma" v datovém modelu vůbec neexistuje**. Metriky, které chceš vidět, tedy nejde spočítat — ne proto, že chybí graf, ale proto, že v datech není podle čeho firmy rozdělit. Dobrá zpráva: tvůj druhý projekt `cold-outreach` už reálná data z Google Sheets čte a **už dnes počítá 80 % čísel, která chceš** — jen je dělí podle člověka, ne podle firmy. Napojení je proto hlavně otázka datového modelu a definic, ne stavby nové aplikace od nuly.

---

## 2. Co apex-os je dnes — audit

### 2.1 Technický stav

| Vlastnost | Stav |
|---|---|
| Framework | Next.js 15.5.19, React 18.3.1, TypeScript |
| UI | Tailwind 3.4, Radix UI, framer-motion, lucide ikony |
| Grafy | recharts, `@xyflow/react` (flow canvasy), TanStack Table + Virtual |
| Zdroj dat | **žádný server** — zustand store persistovaný do IndexedDB |
| Zdrojových souborů | 81 |
| Stránek (rout) | 12 + `/api/login` |
| Build | ✅ prochází, všech 14 rout, TypeScript bez chyb |
| Git | ✅ inicializován, první commit `c19dbc0` |

### 2.2 Stránky, které existují

| Route | Co dělá | Reálná data? |
|---|---|---|
| `/` Přehled | 8 KPI karet + 5 grafů | ❌ **vše nuly** (viz 2.4) |
| `/cold-calling` | Plnohodnotný spreadsheet leadů, taby, filtry, detail panel | ✅ ano, 34 758 leadů |
| `/outreach` | Vizuální playbook outreach workflow (flow canvas) | ⚠️ statická definice |
| `/business-roadmap` | Firmy → databáze jako flow diagram | ⚠️ **statická dekorace** |
| `/tasks`, `/habits`, `/notes` | Osobní úkoly, návyky, znalostní báze | ⚠️ prázdné/osobní |
| `/performance` | Heatmapa výkonu hodina × den | ❌ **dopočítaná z ničeho** |
| `/assistant` | AI asistent (chat) | ⚠️ lokální parser, ne LLM |
| `/settings` | Nastavení, import/export | ✅ |
| `/login` | Heslo z `.env.local` | ✅ |

### 2.3 Kde jsou data teď

- **Store:** zustand + `persist`, IndexedDB pod klíčem `apex-os-store`, **verze schématu 14**.
- **Leady:** `public/seed/outreach-leady.csv` — **34 758 řádků**, ale jen tři sloupce: `Name, Website, Email`. Nic víc.
- **Poznámky:** `public/seed/notes-batch-2.json` — **605 záznamů** klíčovaných doménou, s polem `note` a `firstEmailDate`.
- Import se děje jednorázově v prohlížeči (`src/components/auto-importer.tsx`) a je zamčený flagem `seededOutreach`.

**Důsledek:** data existují **jen v prohlížeči, na jednom počítači, v jednom profilu**. Jiný člověk, jiný prohlížeč nebo smazaná historie = jiná (nebo žádná) čísla. Pro firemní dashboard, na který se má tým dívat, je to nepoužitelné.

### 2.4 Proč je Přehled prázdný

Všech 8 KPI karet i grafy čtou z pole `metrics: DayMetric[]`. To pole plní **jen generátor náhodných dat** (`buildSeedMetrics()`), a migrace store na verzi 5 ho úmyslně vymazala („wipe all demo/fake data per user request"). Dnes je tedy `metrics = []` a hlavní stránka ukazuje nuly. `/performance` má stejný problém — heatmapa se navíc **dopočítává matematickou funkcí** (`Math.exp` zvonová křivka v `src/lib/analytics.ts:106`), takže i kdyby data byla, nešlo by o reálné časy hovorů.

To je důležité: **prázdný Přehled není rozbitý kód, je to chybějící zdroj dat.**

### 2.5 Firmy v kódu už jsou — ale jen jako obrázek

`src/data/business-roadmap.ts` obsahuje katalog `COMPANIES`:

```
ENIQ     → CNC VOLAT, COLD CALLING, MŮJ VLASTNÍ SHEET
REPLION  → REPLION LIDY V3
EFITEX   → AUTOMOBILKY
```

Tři problémy:
1. **Speekly tam vůbec není.**
2. **„EFITEX" je překlep** (správně Effitex) a jeho tagline „Automotive a OEM partneři" **nesouhlasí s tím, co firma dělá** — podle webu je to automatizace a digitalizace provozu, ne automotive.
3. Pole `leadCount` je **volitelné a nikdy se neplní**. Katalog není nijak spojený se store leadů. Je to hezký diagram, ne dashboard.

---

## 3. Co ty čtyři firmy dělají (z webů, 25. 7. 2026)

Tohle je podstatné pro návrh — firmy si totiž **překrývají cílovou skupinu**, což má přímý dopad na model dat (viz gap 4).

| Firma | Web | Co dělá | Cílovka |
|---|---|---|---|
| **Effitex** | effitex.eu | Automatizace, AI automatizace, digitalizace procesů, aplikace na míru, AI asistenti. Konzultační model — „Zjednodušujeme digitální provoz firem". | E-shopy, SaaS, realitky, hotely, služby |
| **Replion** | replion.eu | AI e-mailový asistent — automaticky zpracuje příchozí maily a odpoví za tebe. Uvádí 98% přesnost, 2 min odezvu, nasazení do 48 h. | E-commerce, SaaS, hotely, právo/účetnictví, zdravotnictví, realitky |
| **Eniq** | eniq.eu | AI asistenti na 7 kanálech (web chat, voice, telefon, e-mail, WhatsApp, Instagram, Messenger) + jednotný dashboard. Uvádí 15+ klientů, 2 000+ h/měsíc ušetřeno. | Retail, výroba, hotely, zdravotnictví, finance, software |
| **Speekly** | calm-notes-091018.framer.app | Hlasový asistent na webu — návštěvník se ptá mluvením. Integrace na 1 000+ aplikací. **Nejnovější projekt, zatím bez domény.** | Služby, e-shopy, firmy s hodně dotazy |

**Co z toho plyne pro dashboard:**

- Všechny čtyři jsou české B2B AI/automatizační firmy a **loví ve stejném rybníku** (e-shopy, SaaS, hotely, služby). Jeden a tentýž lead může být reálně osloven dvěma firmami. Dashboard to musí umět zobrazit, ne zamlčet.
- **Replion a Eniq si částečně konkurují** — oba dělají e-mailového asistenta. Bude potřeba vědět, kdo má na daný segment přednost.
- **Effitex je konzultační** (delší cyklus, méně leadů, vyšší hodnota), zbytek produktový. Nemá smysl je poměřovat stejnou konverzní metrikou — Effitex bude mít vždy „horší" čísla v počtu a lepší v hodnotě.
- **Speekly je nový** → bude mít skoro nulová čísla. Dashboard musí rozlišit „nula protože se nedaří" od „nula protože jsme nezačali". Doporučuji u každé firmy pole „datum spuštění outreachu".

---

## 4. Co reálně blokuje propojení — 6 mezer

### Mezera 1: V datech není firma 🔴 kritické

`Lead` (`src/types/index.ts`) má tato pole:

```ts
id, company, website, phone, email, status, priority, notes,
lastContact, nextFollowUp, owner, tags, activity, createdAt,
statusTagOverride, pipeline, firstEmailDate
```

`company` = **firma leada** (např. „Decathlon"), tedy koho oslovujeme. `owner` = **člověk** (default `"Matěj Moucha"`).

**Chybí pole, které říká „tenhle lead patří Effitexu".** Bez něj nelze spočítat jediné číslo, které chceš. Tohle je jednořádková změna v typu, ale potřebuje rozhodnutí, **odkud se ta hodnota u 34 758 existujících leadů vezme** (viz sekce 6, otázka A).

### Mezera 2: Neexistuje pojem „klient" 🔴 kritické

Chceš vidět „kolik máme klientů uzavřených" a „kolik je domluvených klientů". V celém kódu **není entita klienta ani smlouvy**. Nejblíž je `LeadStatus`:

```
New | Contacted | Follow-up | Meeting | Won | Lost
```

`Won` by mohlo znamenat uzavřeného klienta — ale v datech ze Sheets se `Won` **nikde nenastavuje** a v cold-outreach modelu takový stav vůbec neexistuje. Reálně tedy počet klientů dnes není zapsaný nikde. Buď se bude zadávat ručně, nebo musí přijít z fakturace/CRM.

### Mezera 3: Dvě aplikace, dva nekompatibilní modely 🟠 vysoká

| | apex-os | cold-outreach |
|---|---|---|
| Kde běží logika | prohlížeč | server |
| Zdroj pravdy | IndexedDB | Google Sheets „Effitex leady v3" |
| Model leada | 17 polí, volný text v `notes` | 12 sloupců A–L, pevné schéma |
| Dělení | podle `pipeline` (české štítky) | podle `owner` (7 lidí) |
| Stav leada | 6 hodnot + 10 pipeline štítků + 10 auto-tagů | `Lead Status`: `ANSWERED_*`, `INVALID_LEAD`, `DO_NOT_SEND` |

Tyto dva světy se musí sladit. Doporučuji **cold-outreach jako zdroj pravdy pro outreach čísla** (už funguje, má service account, cache i ochranu zápisu) a apex-os jako **prezentační vrstvu** — ne obráceně.

### Mezera 4: Deduplikace přes firmy 🟠 vysoká

Protože si firmy překrývají cílovku, tentýž lead může být v databázi několikrát. V historii store je vidět, že se s tím už ručně zápasilo — migrace v7 dělá deduplikaci podle `email + company + website` s odstraněním diakritiky, v8 ji pak částečně vrací zpět.

Pro dashboard je nutné rozhodnout: je „lead" **firma** (Decathlon = 1 lead, oslovený třemi našimi brandy), nebo **kombinace firma × náš brand** (Decathlon = 3 leady)? Obě odpovědi jsou legitimní, ale dávají **úplně jiná čísla** a musí se zvolit jedna. Doporučení v sekci 7.

### Mezera 5: „Odpovědi" jsou dnes odhad, ne fakt 🟠 vysoká

Cold-outreach počítá odpovědi dvěma nezávislými způsoby a **ani jeden není spolehlivý**:

1. **Ze Sheets:** `Lead Status` začíná na `ANSWERED_` (`leadStore.ts:921`). Spolehlivé jen když to někdo doopravdy vyplní.
2. **Z IMAP schránky:** pole `repliesMode: "non_self_estimate"` — tedy „**odhad** podle toho, že mail nepřišel od nás". V názvu je doslova napsáno, že je to estimate.

Počítání příchozích mailů heuristikou nafoukne čísla o automatické odpovědi, out-of-office, bounce a newslettery. Pokud má dashboard ukazovat „přesná data", jak jsi psal, tohle je první věc, kterou je nutné utáhnout — návrh v sekci 7.

### Mezera 6: Žádná historie 🟡 střední

Store drží jen **aktuální stav**. Když se lead přesune z „osloveno" na „odpověděl", informace o tom, *kdy* se to stalo, se nikam nezapíše (kromě `activity[]`, které se plní jen ručně). Proto nelze udělat žádný graf v čase ani srovnání měsíců — a přesně to od firemního dashboardu obvykle chceš nejvíc. Řešení: každou změnu stavu logovat jako událost (append-only), ne jen přepsat pole.

---

## 5. Co už funguje a dá se použít hned ✅

Nechci vytvářet dojem, že se staví od nuly. Použitelné je hodně:

1. **Google Sheets integrace v cold-outreach je hotová a robustní** — service account, resolver názvů listů, cache s TTL 30 s, single-flight proti duplicitním requestům, degradovaný režim při kvótě 429, tvrdý allowlist zápisu (sloupce C/F/I jsou chráněné read-only).
2. **`/api/dashboard` už vrací skoro celý tvůj seznam metrik** — `leads`, `draftsCreated`, `sent`, `answered`, `invalid`, a to jak v součtu, tak per člověk. Stačí to přeskupit z „per člověk" na „per firma".
3. **Spreadsheet v `/cold-calling` je vážně dobrý** — 50 KB komponenty, virtualizovaná tabulka, taby, dynamické pipeline views, detail panel. Tohle bych nepředělával, jen napojil na jiný zdroj.
4. **Design systém je konzistentní** — 18 UI komponent, light/dark, dá se na tom stavět dál bez redesignu.
5. **Auth funguje** — middleware chrání všechny routy, heslo v `.env.local`.

---

## 6. Co potřebuju od tebe

Tohle je jádro dokumentu. Rozdělil jsem to na **rozhodnutí** (musíš říct ty, nedá se to uhodnout z kódu), **přístupy** (technické) a **data**.

### 6.A Rozhodnutí — bez těchto odpovědí nemá smysl začít

| # | Otázka | Proč to potřebuju |
|---|---|---|
| **A1** | **Jak se u leada pozná, které firmě patří?** Je to podle listu v Sheets? Podle člověka, co ho obvolává? Podle e-mailové adresy, ze které se posílá? Nebo to nikde zapsané není? | Bez odpovědi nejde spočítat vůbec nic. Dnes vím jen, že `richtr` → list „RICHTR REPLION LEADY", takže Richtr = Replion. U ostatních šesti lidí („* FIRMY LEADY") firma z názvu nevyplývá. |
| **A2** | **Kdo z těch sedmi lidí dělá pro kterou firmu?** (mikeska, verner, tomasek, richtr, vondracek, prochazka, bartak) Může jeden člověk dělat pro víc firem? | Nejpravděpodobnější způsob, jak firmu odvodit. Pokud jeden člověk dělá pro víc firem, potřebuju jiný klíč. |
| **A3** | **Je „lead" firma, nebo firma × náš brand?** Když oslovíme Decathlon z Effitexu i z Eniq — je to 1 lead, nebo 2? | Zásadně mění všechna čísla (mezera 4). |
| **A4** | **Co přesně je „uzavřený klient" a co „domluvený klient"?** Uzavřený = podepsaná smlouva / první faktura? Domluvený = potvrzená schůzka, nebo dohoda bez podpisu? | V datech to není a jsou to dvě různá čísla, která od sebe potřebuju odlišit. |
| **A5** | **Co se počítá jako „odpověď"?** Jakákoli příchozí reakce (i „nezajímá"), nebo jen relevantní? Počítat automatické odpovědi a out-of-office? | Určuje, jestli číslo bude pravdivé, nebo nafouknuté (mezera 5). |
| **A6** | **Co je „lead k dispozici"?** Všechny v databázi, nebo jen ty ještě neoslovené a nevyřazené? | „Kolik leadů je k dispozici" se dá číst oběma způsoby a rozdíl budou desetitisíce. |
| **A7** | **Kolik lidí se na dashboard bude koukat, a mají všichni vidět všechno?** | Rozhoduje, jestli stačí jedno heslo jako dnes, nebo jsou potřeba účty a práva. Taky rozhoduje, jestli data musí jít ze serveru (nutné pro tým) — dnes jsou v prohlížeči. |
| **A8** | **Má dashboard jen ukazovat, nebo i zapisovat?** Budeš v něm chtít měnit stavy leadů a psát poznámky? | Read-only je řádově jednodušší a bezpečnější. Zápis znamená vyřešit konflikty proti Sheets. |

### 6.B Přístupy a technické věci

| # | Co potřebuju | Detail |
|---|---|---|
| **B1** | **Google Sheets pro každou firmu** — ID spreadsheetu a názvy listů | Dnes znám jeden: „Effitex leady v3", ID `1SZ0zbvwEco4LiytGBO9WXbEY00O3eqISEgJtSUFKCsw`. Pro Replion, Eniq a Speekly potřebuju stejné údaje — nebo potvrzení, že jsou všechny v tomhle jednom souboru jako další listy. **ID vždy zkopíruj z URL, nepiš ho ručně** (znaky O/0 se pletou a už to způsobilo opakované 404). |
| **B2** | **Service account má přístup ke všem těm listům** | Existující SA je `cold-outreach-sheets@automatizace-emailiu.iam.gserviceaccount.com`. Musí být přidaný jako čtenář u každého spreadsheetu, který chceme napojit. |
| **B3** | **E-mailové schránky per firma** | Ze které adresy se posílá za Effitex, Replion, Eniq, Speekly? IMAP/SMTP host, port, uživatel, app password. Cold-outreach už má strukturu per člověk (`src/lib/mailboxes.ts`), potřebuju mapování na firmy. |
| **B4** | **Zdroj pro počty klientů** | Kde jsou skutečně uzavření klienti? Fakturační systém (Fakturoid, iDoklad…)? CRM? Excel? Nebo nikde a chceš je zadávat ručně v dashboardu? Pokud existuje API, řekni jaké. |
| **B5** | **Kalendář pro schůzky** | Eniq má na webu Calendly. Jestli se schůzky domlouvají přes něj (nebo Google Calendar), dá se „domluvené schůzky" tahat automaticky místo ručního zadávání. Potřebuju vědět který nástroj a přístup k němu. |
| **B6** | **Speekly** | Má vůbec už nějaké leady a schránku, nebo ho zatím jen chceš vidět v dashboardu s nulami a připravený na start? |
| **B7** | **Kde to má běžet** | Dnes to jde jen na tvém počítači. Má se tým koukat přes internet? Pak potřebujeme hosting (Vercel je pro Next.js nejjednodušší) a rozhodnout, kde bude databáze. |

### 6.C Data, která potřebuju vidět

| # | Co | Formát |
|---|---|---|
| **C1** | **Ukázka reálného listu leadů z každé firmy** | Export jednoho listu do CSV/XLSX, ideálně 20–50 řádků včetně hlavičky. Potřebuju vidět skutečné názvy sloupců a jak vypadají hodnoty ve stavech. |
| **C2** | **Seznam hodnot, které se objevují v „Lead Status"** | Znám jen `ANSWERED_FIRST/SECOND/THIRD`, `INVALID_LEAD`, `DO_NOT_SEND`. Jestli tam přibyly stavy pro schůzku nebo klienta, potřebuju je znát přesně, včetně diakritiky a velikosti písmen. |
| **C3** | **Aktuální čísla, jak je znáš dnes** | Za každou firmu: kolik leadů, kolik osloveno, kolik odpovědí, kolik klientů. **I hrubým odhadem.** Tohle je můj kontrolní vzorek — když mi po napojení vyjde něco jiného, poznám, že je někde chyba. Bez toho nemám s čím srovnávat a „přesná data" nemám jak ověřit. |
| **C4** | **Od kdy má každá firma běžet** | Datum spuštění outreachu, aby se nula u Speekly nečetla jako propadák. |

---

## 7. Co doporučuju — jako člověk, co tohle staví často

Nejsou to hotové věci, jen doporučení k odsouhlasení.

### 7.1 Architektura: apex-os jako prezentace, ne jako databáze

```
Google Sheets (per firma)  ─┐
E-mailové schránky (IMAP)  ─┤
Fakturace / CRM            ─┼─→  server + databáze  ─→  apex-os UI
Kalendář                   ─┘     (zdroj pravdy,        (jen zobrazuje)
                                   historie událostí)
```

Proč: dokud data žijí v IndexedDB, dashboard je osobní a nepřenositelný. Jakmile se na něj má koukat tým, **musí** být na serveru. Cold-outreach už tu serverovou část z 80 % má.

### 7.2 Datový model: přidat brand a události

Dvě změny, které odblokují všechno ostatní:

```ts
// 1) Lead dostane brand — čí lead to je
brandId: "effitex" | "replion" | "eniq" | "speekly"

// 2) Nová append-only tabulka událostí — nikdy se nepřepisuje
LeadEvent {
  leadId, brandId,
  type: "imported" | "contacted" | "replied" | "meeting_booked"
      | "client_won" | "lost" | "invalid",
  at: datum a čas,
  source: "sheets" | "imap" | "manual" | "calendar"
}
```

Události jsou tu klíčové. Každé číslo, které chceš, je pak **jen dotaz nad událostmi** — a dostaneš k tomu vývoj v čase zdarma. Bez nich budeš mít navždy jen momentku bez historie (mezera 6).

### 7.3 „Lead" doporučuju vést jako firma × brand (odpověď na A3)

Tedy Decathlon oslovený Effitexem i Eniq = **2 leady**, ale UI umí ukázat „tahle firma je oslovená i odjinud". Důvod: každý brand má vlastní sekvenci, vlastní schránku a vlastní konverzi — kdyby to byl jeden lead, čísla jednotlivých firem by se nesčítala do celku a nešlo by měřit výkon firmy zvlášť. Varování o překryvu je pak funkce, ne problém.

### 7.4 Odpovědi měřit správně (odpověď na A5)

Místo heuristiky „mail nepřišel od nás" navrhuju:
1. Párovat příchozí maily podle `In-Reply-To` / `References` hlavičky na konkrétní odeslaný mail — to je spolehlivé, ne odhad.
2. Odfiltrovat automatiky (`Auto-Submitted`, out-of-office, bounce).
3. Rozlišit **„odpověděl"** (přišla reakce) a **„má zájem"** (reakce byla pozitivní). To druhé musí posoudit člověk nebo AI — ale pak to bude označené jako odhad, ne vydávané za fakt.

### 7.5 Metriky, které bych na hlavní stránku dal

Pro každou firmu jeden řádek, plus celofiremní součet nahoře:

| Metrika | Definice | Zdroj |
|---|---|---|
| Leady k dispozici | neoslovené a nevyřazené | Sheets |
| Osloveno | odešel aspoň 1 mail | Sheets (`SENT?`) |
| Odpovědí | spárovaná reakce | IMAP |
| Míra odpovědí | odpovědí ÷ osloveno | dopočet |
| Domluvené schůzky | potvrzený termín | kalendář / ruční |
| Uzavření klienti | podepsáno / fakturováno | fakturace / ruční |
| Konverze | klienti ÷ osloveno | dopočet |

A **u každého čísla vidět, odkud je a jak staré je** — u dashboardu, kterému má člověk věřit, je „naposledy aktualizováno" a „zdroj: Sheets" stejně důležité jako číslo samo.

### 7.6 Postup po etapách

| Etapa | Co | Výsledek |
|---|---|---|
| **0** | Odpovědi na 6.A + přístupy z 6.B | Víme, co stavíme |
| **1** | `brandId` do modelu, katalog firem opravit (Effitex, + Speekly) | Firmy existují v datech |
| **2** | Server + databáze, přesun ze IndexedDB | Tým vidí stejná čísla |
| **3** | Sheets napojený per firma, přeskupení `/api/dashboard` | Leady a osloveno reálně |
| **4** | IMAP párování odpovědí | Odpovědi přesně, ne odhadem |
| **5** | Události + historie | Vývoj v čase, srovnání měsíců |
| **6** | Klienti a schůzky (API nebo ruční zadávání) | Celá voronka |
| **7** | Přehled a `/performance` přepsané na reálná data | Hotový firemní dashboard |

Etapy 1 a 3 dají nejvíc hodnoty za nejmíň práce — po nich už uvidíš reálné leady a osloveno per firma. Etapa 2 je nutná, jen pokud se má koukat víc lidí.

---

## 8. Věci, na které chci upozornit

1. **Ten prázdný Přehled tě může mást.** Nuly nejsou chyba, kterou spravím za hodinu — je to chybějící zdroj dat. Dokud nebude odpověď na A1, žádné číslo tam nedostanu správně.
2. **Přesnost vs. rychlost.** Napsal jsi, že chceš „přesná data". Pak nelze použít stávající IMAP odhad odpovědí. Pokud ti pro start stačí orientační čísla, dá se to udělat rychleji — ale musíme si to říct vědomě a v UI to označit jako odhad.
3. **34 758 leadů v prohlížeči.** Existující dataset je na hraně toho, co IndexedDB a virtualizovaná tabulka rozumně zvládnou. Další dvě firmy navíc a bude to bolet. Další argument pro server.
4. **Store má za sebou 14 migrací** ručních opravárenských zásahů (deduplikace, přesuny mezi listy, mazání pipeline). Znamená to, že se dosavadní data opravovala „za chodu" — než je vezmeme jako základ pro firemní čísla, doporučuji jednorázovou kontrolu kvality.
5. **Zdrojáky projektu byly jen v koši.** Originál dodnes leží v `C:\$Recycle.Bin\...\$RMCA45V\apex-os` a vysypání koše by ho smazalo. Projekt je teď v gitu, takže nejhorší nebezpečí je zažehnané, ale doporučuji ještě remote (GitHub private) — jeden disk je jedna porucha.
6. **`D:\apex-dashboard` se nedá použít.** Tvůj účet `romeo\servis` je běžný uživatel bez práv zápisu na `D:\`. Projekt proto běží z `C:\Users\servis\apex-dashboard`. Přesun na D: je možný jen s administrátorskými právy — viz odstavec na konci.

---

## 9. Nejkratší cesta dál

Stačí mi odpovědět na **A1 a A2** (podle čeho se pozná firma a kdo dělá pro koho) a poslat **C1** (ukázku jednoho reálného listu). To je minimum, se kterým můžu začít etapu 1 a 3 a ukázat ti první reálná čísla per firma. Zbytek doladíme cestou.
