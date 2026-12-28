# Ponašanje potrošača u turizmu — AI asistent kolegija

Samostalni obrazovni AI asistent za kolegij **Ponašanje potrošača u turizmu**
(Veleučilište Baltazar Zaprešić, studij *Management u turizmu i ugostiteljstvu*).

Asistent odgovara **isključivo prema veleučilišnom priručniku kolegija** i uz svaki
odgovor navodi **poglavlje i stranicu**. Ako u priručniku nema podloge, asistent to
otvoreno kaže i predloži gdje tražiti — umjesto da nagađa.

**Nastavna cjelina = poglavlje.** Sažetak, ciljevi učenja, kartice za učenje,
mediji, kviz, napredak i usmena vježba — sve visi o poglavlju. Odjeljci priručnika
(1.1, 4.4 …) nisu zasebne stranice: oni daju strukturu sažetku cjeline i
granularnost dohvatu, pa svaki citat zna iz kojeg je odjeljka i s koje stranice.

Stack: **Next.js 14 (App Router) + Supabase (Postgres + pgvector) + Claude
(Anthropic Messages API) + OpenAI (embeddinzi, Whisper ASR, TTS)**.

---

## Što je isporučeno

| Cjelina | Stanje |
| --- | --- |
| Struktura kolegija: 11 cjelina, 60 odjeljaka, stvarni brojevi stranica | ✅ `data/sadrzaj.json` |
| Cjelina 12 · TOMAS Hrvatska 2025./2026. (izvan priručnika, iz prezentacije Instituta za turizam) | ✅ `data/cjeline/poglavlje-12-tomas.md` → `npm run ingest:cjelina` |
| Ingest priručnika (DOCX → cjeline, sažetci, odjeljci, isječci, ugradnje) | ✅ `npm run ingest` |
| Ingest dopunskih izvora (PDF) | ✅ `npm run ingest:dopunski` |
| Hibridni RAG (pgvector + full-text) + rerank manjim modelom | ✅ `lib/retrieval.ts` |
| Chat u cjelini i opći chat, uz citate i procjenu pokrića | ✅ `/api/chat` |
| Usmena vježba: pitanje → glas (Whisper) → potvrda transkripta → povratna informacija | ✅ `/usmena-vjezba` |
| Čitanje pitanja i sažetaka naglas (`gpt-realtime-2.1-mini`) | ✅ `/api/govor` |
| Kartice za učenje (pojam → definicija) po cjelini | ✅ (čeka odobrenje — vidi niže) |
| Kviz cjeline + završna provjera znanja | ✅ (čeka pitanja nastavnika — vidi niže) |
| Praćenje napretka po korisniku | ✅ `napredak` |
| Telemetrija (bez sadržaja razgovora) | ✅ `telemetrija`, pogled `telemetrija_sazetak` |
| Autentikacija (Supabase Auth, uloge student/nastavnik) | ✅ implementirana, **namjerno umirovljena** |
| Prošireni prikaz preko cijelog zaslona, Esc vraća alatnu traku | ✅ `components/ProsireniPrikaz.tsx` |

---

## Temeljno načelo: vjernost izvoru

Provedeno na tri razine, tako da nijedna sama ne mora biti savršena:

1. **Dohvat.** Odgovara se samo iz isječaka koji su stvarno dohvaćeni iz priručnika.
   Zadani opseg dohvata su isključivo isječci priručnika; dopunski izvori ulaze
   tek na izričit zahtjev.
2. **Prag pokrića.** Ako najbolji dohvaćeni isječak ne prijeđe `RAG_MIN_SCORE`,
   odgovor se odbija **prije** poziva generativnom modelu i vraća se
   `nedovoljno_konteksta` s prijedlogom odjeljaka. Jeftinije je i pouzdanije nego
   se osloniti na to da model sam prizna neznanje.
3. **Prompt i citati.** Sistemski prompt zabranjuje opće znanje i traži citate.
   Ako model ipak izostavi citate, dopisuju se iz stvarno dohvaćenih isječaka,
   pa odgovor nikad ne ostane bez traga do izvora.

---

## Postavljanje (korak po korak)

### 1. Supabase

1. Kreirajte **novi, zaseban** projekt na [supabase.com](https://supabase.com) (regija `eu-central-1`).
2. **SQL Editor** → zalijepite sadržaj [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
   (Skripta uključuje `create extension vector` — pgvector.)
3. Mijenjate li model embeddinga, prije izvršavanja uskladite sva pojavljivanja
   `vector(1536)` s dimenzijom svojeg modela (`EMBEDDING_DIM`).
4. Zabilježite **Project URL**, **anon** i **service_role** ključ (Project Settings → API).

### 2. Lokalno pokretanje

```bash
cp .env.example .env.local        # popunite vrijednosti (vidi komentare u datoteci)
npm install

mkdir -p materijali/dopunski
cp <priručnik>.docx materijali/prirucnik.docx     # NE commita se u git

npm run struktura                 # DOCX → data/sadrzaj.json (pregledajte i potvrdite)
npm run ingest                    # cjeline, sažetci, odjeljci, isječci → Supabase
npm run ingest:dopunski           # neobavezno: dopunski izvori iz registra
npm run dev                       # http://localhost:3000
```

### 3. Deploy (Vercel)

Zaseban Vercel projekt, iste ENV varijable kao lokalno. Stranice cjelina su
statičke rute s revalidacijom svakih sat vremena — nakon novog ingesta izmjene se
na CDN-u vide s tim odmakom (ili odmah, uz ručni redeploy).

---

## Autentikacija — namjerno umirovljena

Cijeli sloj je implementiran: Supabase Auth (e-mail/lozinka i magic link),
tablica `profili` s ulogama `student` / `nastavnik`, prijava, registracija,
`auth/callback`, zaštita ruta u `middleware.ts`.

Drži ga isključenim jedna zastavica:

```env
AUTH_ENABLED=false
NEXT_PUBLIC_AUTH_ENABLED=false
```

Dok je isključena, aplikacija radi bez prijave, a napredak se veže uz **anonimni
identifikator gosta** iz kolačića `gost_id`. Tablice `napredak`, `kviz_pokusaji`
i `usmene_vjezbe_pokusaji` zato nemaju strani ključ prema `profili` —
**uključivanje autentikacije ne traži nikakvu migraciju sheme**, samo promjenu
zastavice na `true`.

---

## Radni tijek punjenja sadržaja

Detaljno u [`docs/RADNI-TIJEK.md`](docs/RADNI-TIJEK.md). Za **novu knjigu u istom
stilu** vidi [`docs/PREDLOZAK-NOVE-KNJIGE.md`](docs/PREDLOZAK-NOVE-KNJIGE.md) —
struktura, kostur poglavlja i norme izvedenih elemenata, izmjereni skriptom
`npm run knjiga:mjere`. Ukratko:

1. **Nastavnik isporučuje priručnik** (DOCX) → `materijali/prirucnik.docx`.
2. **Potvrda mapiranja:** `npm run struktura` izvuče cjeline/odjeljke i stvarne
   brojeve stranica u `data/sadrzaj.json`. Datoteka se smije ručno urediti
   (spojiti odjeljke, preimenovati, promijeniti redoslijed) — ingest čita **nju**,
   pa se izvorne oznake iz dokumenta ne uzimaju zdravo za gotovo.
3. **Ingest:** `npm run ingest`. Sažetak cjeline je **doslovni tekst** cijelog
   poglavlja pretvoren u Markdown (odjeljci su `##`, pododjeljci `###`) — ništa se
   ne prepričava ni ne dodaje. Taj je sažetak podloga za kartice i kviz.
4. **Ciljevi, kartice i kviz:** pitanja isporučuje nastavnik (`npm run kviz:uvezi`).
   Skripta `npm run nacrti` može pripremiti **nacrte** iz sažetka cjeline, ali oni
   ostaju `odobreno = false` i **studentima se ne prikazuju** dok ih nastavnik ne
   potvrdi. Asistent nikad sam ne objavljuje pitanja.
5. **Mediji:** nastavnik ih učitava u Supabase Storage prema konvenciji
   `NN-kratki-opis.ext` i upisuje red u tablicu `mediji` (vezan uz **cjelinu**).
   Mediji nisu u gitu.
6. **Svaka promjena koda:** `npm run typecheck` → `npm run lint` → `npm run build`
   → commit → push.

---

## Način rada: chat i usmena vježba

**Chat u cjelini** — dohvat unutar te cjeline, odgovori sažeti, uz citate stranica,
bez općeg disclaimera.

**Opći chat** — dohvat po cijelom priručniku, uz kratku napomenu
*„Odgovaram samo prema udžbeniku."*

**Usmena vježba** (`/usmena-vjezba` ili unutar cjeline) — trening za usmeni ispit,
**bez službenog ocjenjivanja**:

1. asistent postavi jedno pitanje iz odabrane cjeline — težište se svaki put
   nasumično veže uz drugi njezin odjeljak, pa uzastopne vježbe pokrivaju cijelu
   cjelinu (uz TTS čitanje naglas);
2. student odgovara glasom → Whisper transkribira → transkript se prikaže
   **na potvrdu** (može se ispraviti);
3. dohvate se relevantni odlomci i odgovor se usporedi s ključnim točkama iz priručnika;
4. povratna informacija: što je točno, što nedostaje, što je pogrešno, 2–3 savjeta
   i idealan sažeti odgovor — sve s citiranim stranicama.

Procjena je opisna (*uglavnom točno / djelomično / netočno*) uz rubriku 0–2 po
kriteriju: točnost pojmova, pokrivenost ključnih elemenata, terminologija, jasnoća
izlaganja.

---

## Prošireni prikaz

Gumb **⤢ Cijeli zaslon** u zaglavlju razvuče sadržaj preko cijele širine,
skloni zaglavlje i podnožje i zatraži puni zaslon preglednika.

- **Esc vraća sve na uobičajeno** — širinu, alatnu traku i puni zaslon
  odjednom. Postoji samo jedno stanje: prikaz je ili uobičajen ili proširen.
  Preglednik na Esc ionako sam izlazi iz punog zaslona i to se ne može
  presresti; ovako su njegov i naš izlazak ista stvar, pa se ne mogu razići.
- Dok je prikaz proširen, zaglavlje je skriveno pa gumb u njemu nije vidljiv.
  Njegovu ulogu preuzima pilula `Esc · Smanji zaslon` dolje desno — jedini
  vidljivi izlaz za miša.
- **Natpis imenuje radnju, ne stanje**: „Cijeli zaslon" u uobičajenom prikazu,
  „Smanji zaslon" u proširenom.
- **Stupac štiva ostaje uzak** (810 px). Proširenje miče ogradu samo s vanjskih
  spremnika (`--sirina`, `.radni-prostor`) — preko cijele širine redak bi nosio
  150+ znakova. Uske stranice proze (`O priručniku`, `Izvori`, kviz) zato
  zadržavaju svojih 800 px; na njima se dobiva okomiti prostor, ne vodoravni.
- Dok je otvoren modal, **Esc pripada modalu** — inače bi jedan pritisak
  zatvorio modal i usput izašao iz proširenog prikaza.
- Stanje se **ne pamti** između učitavanja; svako učitavanje počinje uobičajeno,
  pa natpis na gumbu uvijek odgovara onome što se vidi.

---

## Privatnost

- **Audio snimke se nikad ne pohranjuju.** Snimka putuje iz preglednika izravno na
  transkripciju (`/api/transkript`), obrađuje se u memoriji i odbacuje — ne zapisuje
  se ni na disk, ni u Storage, ni u bazu.
- Pohranjuje se samo **potvrđeni transkript** i rezultat vrednovanja
  (`usmene_vjezbe_pokusaji`).
- **Telemetrija ne sadrži sadržaj razgovora** — samo vrstu događaja, je li dohvat
  imao kontekst, broj isječaka, najbolji rezultat sličnosti, trajanje i zbroj rubrike.
- Sirovi nastavni materijali (priručnik, dopunski PDF-ovi, mediji) **nisu u gitu**
  (`.gitignore`); obrađuju se lokalno i završavaju samo u Supabaseu.

---

## Skripte

| Naredba | Što radi |
| --- | --- |
| `npm run struktura` | DOCX → `data/sadrzaj.json` (`--provjeri` = bez pisanja) |
| `npm run ingest` | Puni ingest priručnika (`--suho`, `--poglavlje=N`) |
| `npm run ingest:dopunski` | Ingest dopunskih PDF izvora iz registra |
| `npm run ingest:cjelina -- --datoteka=…` | Ingest samostalne cjeline iz Markdowna (`data/cjeline/`; `--suho`, `--slajdovi=mapa`) |
| `npm run nacrti -- --ciljevi --kartice --kviz` | Nacrti ciljeva, kartica i kviz pitanja (`odobreno = false`) |
| `npm run kviz:uvezi -- --datoteka=…` | Uvoz nastavnikovih pitanja (odmah odobrena) |
| `npm run rag:debug -- "pitanje"` | Što bi RAG vratio, bez poziva modelu |
| `npm run typecheck` / `lint` / `build` | Provjere prije commita |

---

## Mjerenje kriterija uspjeha (MVP)

```sql
select * from telemetrija_sazetak;
```

- `postotak_bez_konteksta` — udio upita za koje dohvat nije imao pokrića
  (cilj: ≥ 95 % odgovora s valjanim citatima ⇒ ovaj postotak nizak i objašnjiv);
- `prosjecno_ms` — prosječno vrijeme odgovora (usmena vježba: cilj < 10 s od
  završetka transkripcije);
- `prosjecna_rubrika` — prosječan zbroj rubrike (0–8) u usmenim vježbama.

---

## Kad sadržaja nema na ekranu

Dva različita uzroka daju dva različita ekrana — prije su davali isti, pa je
nedostupna baza izgledala kao neodrađen ingest:

| Ekran | Što se dogodilo | Što učiniti |
| --- | --- | --- |
| „Sadržaj trenutačno nije dostupan" | Supabase nije odgovorio (uspavan projekt na besplatnom planu, istekao ključ, pad mreže) | Osvježiti stranicu. Ako se ponavlja: provjeriti je li projekt aktivan i vrijede li ključevi u Vercelu. **Ingest se NE pokreće ponovno.** |
| „Sadržaj kolegija još nije učitan" | Baza je dostupna, ali prazna | Pokrenuti `npm run struktura` → `npm run ingest` |

Greška se uvijek zapisuje u zapisnik poslužitelja (`[sadrzaj] dohvat poglavlja
nije uspio: …`). Uz `DIAGNOSTIKA=1` kratak, redigiran tehnički trag prikazuje se
i na stranici; u normalnom radu ostaje skriven.

---

## Poznata ograničenja

- **Kvizovi i kartice su prazni dok nastavnik ne isporuči ili ne odobri sadržaj.**
  To je namjerno: pravilo „ne izmišljaj pitanja" ima prednost pred punim MVP-om.
  `npm run nacrti` pripremi prijedloge iz sažetka cjeline, ali oni ne izlaze pred
  studenta bez odobrenja.
- **Ciljevi učenja i kartice za učenje** priručnik ne sadrži kao zaseban tekst; i
  oni se pripremaju kao nacrti i prikazuju tek nakon odobrenja.
- **Brojevi stranica** dolaze iz Wordove paginacije zabilježene u DOCX-u
  (`w:lastRenderedPageBreak`). Ako se priručnik prelomi drukčije, ponovno
  pokrenite `npm run struktura` i `npm run ingest` da citati ostanu točni.
- **Full-text pretraga** koristi `simple` konfiguraciju s prefiksnim upitom na
  skraćenim osnovama riječi — Postgres nema hrvatski stemmer. Dovoljno je za
  padeže, ali nije pravi morfološki stemming.
