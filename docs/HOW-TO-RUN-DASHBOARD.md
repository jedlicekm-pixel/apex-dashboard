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

Podporované brandy: `effitex`, `replion`, `eniq`, `speekly`.
Podporovaná období: `3m`, `6m`, `12m`. Neznámá hodnota se bezpečně ignoruje a
použije se výchozí nastavení.

Sekce výkonu (tabulka brandů, tabulka ownerů, datová kvalita) jsou ve spodní
části téže stránky `/`. Route `/performance` je starší osobní analytika a tato
fáze se jí nedotkla.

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

Pozor také na to, že proměnné nastavené přímo v PowerShellu
(`$env:DASHBOARD_PREVIEW_MODE = 'true'`) mají **přednost** před `.env.local`.
Pokud se dashboard chová jinak, než čekáš, zavři okno PowerShellu a otevři
nové — tím se takové proměnné zruší.
