# Jak spustit Apex Dashboard na svém počítači

Návod je psaný pro Windows a PowerShell. Postupuj shora dolů, nic nepřeskakuj.

Nikde v tomto dokumentu není žádné skutečné heslo, token ani klíč — všude jsou
jen zástupné hodnoty, které si vyplníš sám.

---

# Jak otevřít PowerShell

Máš dvě možnosti, obě fungují stejně:

1. Stiskni klávesu **Windows**, napiš `powershell` a potvrď **Enter**.
2. Nebo stiskni klávesu **Windows**, napiš `terminal` a otevři **Windows Terminal**.

Otevře se černé (nebo tmavé) okno, do kterého se píšou příkazy. Každý příkaz
potvrzuješ **Enterem**.

---

# Přechod do projektu

```powershell
cd C:\Users\servis\apex-dashboard
```

Pokud příkaz projde bez chyby, jsi na správném místě. Zkontrolovat to můžeš:

```powershell
Get-Location
```

---

# Kontrola Node.js a npm

```powershell
node --version
npm --version
```

Ověřené verze, na kterých dashboard běží:

| Nástroj | Ověřená verze |
|---|---|
| Node.js | `v24.14.1` |
| npm | `11.11.0` |

Projekt nemá `.nvmrc`, `.node-version` ani pole `engines`, takže nevynucuje
konkrétní verzi. Doporučení: **Node.js 20 nebo novější**. Když `node --version`
vypíše chybu, Node.js není nainstalovaný — nainstaluj ho z
<https://nodejs.org> (verze LTS) a potom PowerShell **zavři a otevři znovu**.

---

# Instalace dependencies

Projekt obsahuje platný `package-lock.json`, takže použij:

```powershell
npm ci
```

`npm ci` nainstaluje přesně ty verze, které jsou v lockfile, a je proto
předvídatelnější než `npm install`. Vedlejší efekt: složku `node_modules`
nejdřív smaže a nainstaluje ji znovu, takže trvá déle.

`npm install` použij jen v případě, že do projektu **přidáváš novou závislost**
— tehdy je potřeba, protože `npm ci` lockfile aktualizovat neumí.

---

# Vytvoření `.env.local`

Soubor `.env.local` drží lokální nastavení a je záměrně mimo Git (je v
`.gitignore`), takže se nikdy nedostane do repozitáře.

Vytvoř ho v kořeni projektu, tedy `C:\Users\servis\apex-dashboard\.env.local`.
Můžeš si vzít jako vzor `.env.example`:

```powershell
Copy-Item .env.example .env.local
```

Potom ho otevři a vyplň. Minimální obsah pro preview režim:

```env
# přihlášení do aplikace — zvol si vlastní hodnoty
APP_PASSWORD=YOUR_LOCAL_DEVELOPMENT_PASSWORD
AUTH_TOKEN=YOUR_LOCAL_DEVELOPMENT_TOKEN

# ukázková data na dashboardu
DASHBOARD_PREVIEW_MODE=true
```

K čemu ty proměnné jsou:

| Proměnná | K čemu slouží |
|---|---|
| `APP_PASSWORD` | heslo, kterým se do aplikace přihlásíš na `/login` |
| `AUTH_TOKEN` | hodnota přihlašovací cookie; **jakýkoli** dlouhý náhodný text |
| `DASHBOARD_PREVIEW_MODE` | zapíná ukázková data na dashboardu |

Obě hodnoty si vymysli sám, klidně dlouhý náhodný text. `AUTH_TOKEN` nikdy
nezadáváš ručně do prohlížeče — aplikace si ho nastaví sama po přihlášení.

Google credentials pro živá data teď **nepotřebuješ**. Dashboard se v preview
režimu spustí bez nich i bez databáze.

---

# Zapnutí preview režimu

Preview je aktivní **výhradně** při přesně této hodnotě:

```env
DASHBOARD_PREVIEW_MODE=true
```

Cokoli jiného preview **nezapne**:

| Hodnota | Výsledek |
|---|---|
| `true` | ✅ preview zapnuté |
| `false` | ❌ vypnuté |
| `TRUE` | ❌ vypnuté (musí být malými písmeny) |
| `1` | ❌ vypnuté |
| proměnná chybí | ❌ vypnuté |

Je to schválně striktní. Preview nikdy nenaskočí samo a nikdy nenahradí
chybějící produkční data — když zdroj chybí, dashboard zobrazí prázdný stav.

---

# Spuštění development serveru

```powershell
npm run dev
```

Ve výstupu uvidíš něco podobného:

```text
   ▲ Next.js 15.5.19
   - Local:        http://localhost:3000
   - Network:      http://192.168.0.109:3000
   - Environments: .env.local

 ✓ Ready in 3.8s
```

**Port si přečti z řádku `Local:`.** Standardně je to `3000`, ale když je port
obsazený, Next.js zvolí jiný. Jiný port si můžeš vynutit:

```powershell
npm run dev -- -p 3210
```

---

# Otevření dashboardu

Otevři v prohlížeči adresu z řádku `Local:`:

```text
http://localhost:3000/
```

Hlavní firemní přehled je na **kořenové route `/`** — žádnou další cestu
nepotřebuješ.

Filtry se propisují do adresy, takže si můžeš konkrétní pohled uložit do
záložek:

| Adresa | Co zobrazí |
|---|---|
| `http://localhost:3000/` | všechny brandy, posledních 6 měsíců |
| `http://localhost:3000/?period=3m` | všechny brandy, poslední 3 měsíce |
| `http://localhost:3000/?period=12m` | všechny brandy, 12 měsíců |
| `http://localhost:3000/?brand=effitex` | jen Effitex |
| `http://localhost:3000/?brand=replion&period=3m` | jen Replion, 3 měsíce |
| `http://localhost:3000/performance` | detail výkonu, všechny brandy, 6 měsíců |
| `http://localhost:3000/performance?brand=effitex&period=12m` | detail výkonu jen pro Effitex, 12 měsíců |

Podporované brandy: `effitex`, `replion`, `eniq`, `speekly`.
Podporovaná období: `3m`, `6m`, `12m`. Neznámá hodnota se bezpečně ignoruje a
použije se výchozí nastavení.

## Dvě stránky, jedna data

Přehled je rozdělený na dvě route, aby ani jedna nebyla tříobrazovkový scroll.
Obě čtou **stejný snapshot ze stejné serverové derivace**, se stejnými filtry a
stejným režimem dat — nejde o dvě různé implementace dashboardu:

| Route | Odpovídá na otázku | Co obsahuje |
|---|---|---|
| `/` | „Jak se nám vede?" | KPI karty, souhrnný vývoj v čase, souhrnný funnel, tabulka brandů |
| `/performance` | „Kde přesně?" | funnel po jednotlivých brandech, vývoj po brandech, tabulka ownerů, datová kvalita |

Nic se mezi nimi nezdvojuje. Odkaz „Otevřít detail výkonu" ve spodní části `/`
přenese aktuální filtry, odkaz „Zpět na hlavní přehled" na `/performance` je
přenese zpět.

## Účty vs. přiřazení — dvě různá čísla

Jeden obchodní účet může vést více ownerů. Proto se v přehledu objevují dvě
odlišná čísla a **nesmí se sčítat dohromady**:

| Pojem | Kde | Význam |
|---|---|---|
| **Obchodní účty** (unikátní) | KPI karta na `/`, sloupec „Účty" v tabulce brandů | kolik účtů existuje; sdílený účet se počítá **jednou** |
| **Přiřazené účty** | sloupec v tabulce ownerů na `/performance` | kolik je vazeb účet–owner; sdílený účet se počítá **za každého ownera** |
| **Z toho sdílené** | sloupec v tabulce ownerů na `/performance` | kolik z účtů daného ownera vede zároveň někdo jiný |

Součet sloupce „Přiřazené účty" proto může být **vyšší** než počet unikátních
účtů v KPI. Není to chyba — je to celý smysl toho rozdělení. V ukázkových datech
má Effitex 2 316 unikátních účtů, 2 491 přiřazení a 175 účtů s více ownery.

---

# Přihlášení

1. Po otevření `http://localhost:3000/` tě aplikace přesměruje na `/login`.
2. Zadej heslo, které jsi si nastavil do `APP_PASSWORD` v `.env.local`.
3. Aplikace ti nastaví přihlašovací cookie a přehled se zobrazí.

Přihlášení chrání **všechny** stránky kromě `/login`. Preview režim na tom nic
nemění a nijak ho neobchází.

Pokud se přihlášení nezdaří, nejčastější příčinou je chybějící `AUTH_TOKEN` —
bez něj přihlašovací endpoint vrátí chybu serveru.

---

# Zastavení serveru

V okně PowerShellu, kde server běží, stiskni:

```text
Ctrl + C
```

Pokud se PowerShell zeptá na potvrzení, potvrď `A` (ano pro všechno).

---

# Opětovné spuštění

```powershell
cd C:\Users\servis\apex-dashboard
npm run dev
```

Dependencies znovu instalovat nemusíš. `npm ci` spusť znovu jen tehdy, když se
změnil `package.json` nebo `package-lock.json`.

**Důležité:** po každé změně v `.env.local` musíš server zastavit (`Ctrl + C`)
a spustit znovu. Změny v tomto souboru se za běhu nepřečtou.

---

# Lokální produkční build

Produkční build je rychlejší a ověří, že se projekt skutečně zkompiluje:

```powershell
npm run build
npm run start
```

`npm run start` spustí server na stejné adrese jako `npm run dev`, výchozí port
je opět `3000`. Přesnou adresu si znovu přečti z výstupu příkazu.

Preview režim funguje i v produkčním buildu, protože se rozhoduje na serveru za
běhu. Proměnná `DASHBOARD_PREVIEW_MODE=true` proto **nepatří** na žádné
skutečné produkční prostředí.

Další užitečné příkazy:

```powershell
npm test            # automatické testy
npm run typecheck   # kontrola typů
npm run lint        # kontrola stylu kódu
```

---

# Jak si zobrazit prázdný stav

Prázdný stav („Zdroj nepřipojen") je to, co uvidíš bez ukázkových dat. Nemusíš
kvůli tomu upravovat `.env.local` — stačí proměnnou přebít pro jeden běh, protože
hodnota z prostředí má přednost před `.env.local`:

```powershell
$env:DASHBOARD_PREVIEW_MODE = 'false'
npx next dev -p 3100
```

Otevři `http://localhost:3100/`. Uvidíš pomlčky a text `DATA NEJSOU DOSTUPNÁ`,
nikdy nuly. Po skončení proměnnou zruš, ať neovlivní další spuštění:

```powershell
Remove-Item Env:DASHBOARD_PREVIEW_MODE
```

Takhle můžou oba režimy běžet vedle sebe na dvou portech a jde je porovnat.

---

# První otevření `/cold-calling` je pomalé

Starší část aplikace (`/cold-calling`) si při prvním otevření naseeduje ~32 800
leadů ze souboru `public/seed/outreach-leady.csv` do prohlížeče a dosynchronizuje
poznámky a barvy pipeline. Během toho se **vpravo dole objeví malé hlášky** o
průběhu — to je správné chování a děje se to jen jednou; výsledek se uloží do
IndexedDB prohlížeče.

Tyto hlášky se **záměrně nezobrazují na `/` ani na `/performance`**. Dřív se tam
objevovaly a překrývaly funnel, protože byly navěšené na kořenovou route z doby,
kdy `/` byl osobní přehled. Nově jsou vázané na route, kam patří (viz
`src/components/legacy/legacy-sync-routes.ts`).

Pokud chceš mít dashboard rychle bez čekání, prostě `/cold-calling` neotevírej —
firemní přehled na něm nezávisí.

---

# Nejčastější chyby

## `node` není rozpoznán jako název rutiny

```text
node : The term 'node' is not recognized...
```

Node.js není nainstalovaný nebo není v `PATH`. Nainstaluj LTS verzi z
<https://nodejs.org>, potom **zavři a otevři PowerShell znovu**. Nové okno je
nutné, protože `PATH` se načítá při startu.

## Chybějící dependencies

```text
Error: Cannot find module 'next'
```

Neproběhla instalace. Spusť:

```powershell
cd C:\Users\servis\apex-dashboard
npm ci
```

## Chybějící `.env.local`

Projeví se tím, že tě aplikace pořád vrací na `/login`, nebo že přihlašovací
endpoint vrátí chybu serveru. Zkontroluj, že soubor existuje:

```powershell
Test-Path .env.local
```

Musí vypsat `True` a obsahovat `APP_PASSWORD` i `AUTH_TOKEN`.

## Preview badge není vidět

Když se vpravo nahoře nezobrazuje oranžový pruh `PREVIEW DATA`, dashboard
preview data nepoužívá. Zkontroluj v tomto pořadí:

1. Je v `.env.local` přesně `DASHBOARD_PREVIEW_MODE=true`? Malými písmeny, bez
   uvozovek, bez mezer okolo `=`.
2. Restartoval jsi po té změně server? Bez restartu se `.env.local` nepřečte.
3. Nevidíš místo dat prázdný stav „Zdroj dat zatím není připojený"? To znamená,
   že preview je vypnuté — je to korektní chování, ne chyba.

## Port je obsazený

```text
Port 3000 is in use
```

Next.js většinou sám zvolí jiný port a vypíše ho na řádku `Local:`. Můžeš si
také vynutit svůj:

```powershell
npm run dev -- -p 3210
```

Nebo najdi, co port drží, a ukonči to:

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen | Select-Object OwningProcess
Stop-Process -Id <ČÍSLO_PROCESU> -Force
```

## Přihlášení nefunguje

* Heslo musí přesně odpovídat `APP_PASSWORD` v `.env.local` (rozlišují se velká
  a malá písmena).
* `AUTH_TOKEN` nesmí být prázdný.
* Po změně `.env.local` je nutný restart serveru.
* Pomůže i smazat cookies pro `localhost` v prohlížeči a přihlásit se znovu.

## Build selže

Nejdřív si nech vypsat konkrétní chybu:

```powershell
npm run typecheck
npm run lint
```

Když si build nese starý stav, vyčisti cache:

```powershell
Remove-Item -Recurse -Force .next
npm run build
```

## Cache nebo starý development server

Pokud se změny neprojevují nebo se stránka chová divně:

1. Zastav server (`Ctrl + C`).
2. Ověř, že už žádný neběží:

```powershell
Get-Process -Name node -ErrorAction SilentlyContinue
```

3. Smaž `.next` a spusť znovu:

```powershell
Remove-Item -Recurse -Force .next
npm run dev
```

4. V prohlížeči udělej tvrdé obnovení: **Ctrl + Shift + R**.

## Změna `.env.local` se neprojevila

Next.js čte `.env.local` jen při startu. Zastav server (`Ctrl + C`) a spusť
`npm run dev` znovu. Hot reload na tuto změnu nestačí.

Pozor: pokud je stejná proměnná nastavená i v prostředí PowerShellu
(`$env:DASHBOARD_PREVIEW_MODE`), **vyhrává prostředí** a `.env.local` se pro ni
ignoruje. Zkontroluj to takto:

```powershell
$env:DASHBOARD_PREVIEW_MODE
```

Prázdný výstup znamená, že se použije hodnota z `.env.local`.

## Vpravo dole se ukazují hlášky o importu

Jsi na `/cold-calling`. Tam patří — viz *První otevření `/cold-calling` je
pomalé* výše. Na `/` a `/performance` se zobrazovat nemají; kdyby se tam objevily,
je to regrese a pokrývají ji testy v `tests/app/runtime-hygiene.test.ts`.

## Vlevo dole svítí malý kolečkový odznak „N"

To je vývojový indikátor Next.js, ne prvek dashboardu. Objevuje se jen v
`npm run dev` a v produkčním buildu (`npm run start`) není. Proto je vidět i na
screenshotech v `docs/previews/` — schválně se neskrývá, aby snímky odpovídaly
skutečnému běhu.

---

# Co bylo ověřeno

Přehled běží ověřeně bez chyb v konzoli na těchto šířkách okna: **1600 px,
1366 px, 768 px a 390 px**, na `/` i na `/performance`. Stránka na žádné z nich
neroluje do strany; široké tabulky mají vlastní vodorovný posuvník uvnitř své
karty, což je záměr.

Snímky ve `docs/previews/*-fixed.png` jsou z reálného běhu aplikace:

| Soubor | Co zachycuje |
|---|---|
| `dashboard-overview-fixed.png` | `/` v preview režimu, 1600 px |
| `dashboard-performance-fixed.png` | `/performance` v preview režimu, 1600 px |
| `dashboard-mobile-fixed.png` | `/` na 390 px |
| `dashboard-empty-state-fixed.png` | `/` bez preview režimu — prázdný stav |

Snímky se pořizují na okně vysokém jako celý obsah stránky, aby se pevně
ukotvené prvky (patička levého menu, plovoucí tlačítko asistenta) zobrazily tam,
kde je uživatel skutečně vidí, a ne uprostřed obrázku. Nic se pro snímek
neschovávalo ani nedopisovalo.

Pozor také na to, že proměnné nastavené přímo v PowerShellu
(`$env:DASHBOARD_PREVIEW_MODE = 'true'`) mají **přednost** před `.env.local`.
Pokud se dashboard chová jinak, než čekáš, zavři okno PowerShellu a otevři
nové — tím se takové proměnné zruší.
