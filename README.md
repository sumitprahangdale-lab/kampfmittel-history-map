# Kampfmittel History Map

A website that turns WWII chronologies, diaries and reports into events on a map, and writes a
*historisch-genetische Rekonstruktion* for any area: sequence of events, ordnance likely used, possible finds.

- **Owner (you):** sign in, upload documents. Files are kept in private Supabase storage, map points in the Supabase database. You also get the AI assistant.
- **Visitors:** can use the map and add **their own** documents. Those are read in their browser and stay in their browser. They can't change your data.
- **Built-in data:** THOR air raids (11,534 attacks), Carter chronology points, 2,109 ground actions by unit (U.S. Army Chronology), 58,000 German towns and villages, 12th Army Group situation maps.

## How it works

| Part | Where | What |
|---|---|---|
| Website | Vercel (free) | `index.html`, `backend.js`, data files |
| Database + file storage + login | Supabase (free) | table `docs`, bucket `files` |
| AI assistant | Vercel function `api/ai.js` | calls Claude with your API key, **owner only** |
| Address search | OpenStreetMap Nominatim | free, no key |

Security: the rules in `supabase/schema.sql` let everyone *read* the map points, but only the user listed in `app_owner` can write, upload or open files. The AI function checks your login too, so nobody else can spend your API credit.

---

## Setup (about 20 minutes)

### 1. Supabase: database and login
1. Go to <https://supabase.com> → **Start your project** → sign in with GitHub.
2. **New project** → Name `kampfmittel-map` → choose a database password (save it) → Region **Central EU (Frankfurt)** → **Create new project**. Wait about 2 minutes.
3. Left menu **SQL Editor** → **New query** → open `supabase/schema.sql` from this folder, copy everything, paste → **Run**. It should say "Success".
4. Left menu **Authentication** → **Users** → **Add user** → **Create new user** → your e-mail + a strong password → tick **Auto Confirm User** → **Create user**.
5. Back in **SQL Editor** → New query → paste this, with your e-mail → **Run**:
   ```sql
   insert into public.app_owner (user_id) select id from auth.users where email = 'your@email.de';
   ```
6. **Authentication** → **Sign In / Providers** (or **Settings**) → turn **off** "Allow new users to sign up" → Save. Now nobody else can even create an account.
7. **Project Settings** (gear icon) → **API** (or **Data API**). Copy the **Project URL** and the **anon public** key.

### 2. Put your values into `config.js`
Open `config.js` and replace the three values:
```js
supabaseUrl: "https://abcd1234.supabase.co",
supabaseAnonKey: "eyJhbGciOi…",
ownerEmail: "your@email.de"
```
(The anon key is meant to be public; the database rules protect your data.)

### 3. GitHub
Put this folder into a GitHub repository (for example `kampfmittel-history-map`, can be **private**).

### 4. Vercel: put it online
1. Go to <https://vercel.com> → **Sign up** with GitHub.
2. **Add New…** → **Project** → pick the `kampfmittel-history-map` repository → **Import**.
3. Framework Preset: **Other**. Leave the build settings empty.
4. Open **Environment Variables** and add:
   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your key from <https://console.anthropic.com> → API Keys |
   | `SUPABASE_URL` | same Project URL as in config.js |
   | `SUPABASE_ANON_KEY` | same anon key |
   | `OWNER_EMAIL` | your e-mail |
5. **Deploy**. After about a minute you get a link such as `kampfmittel-history-map.vercel.app`.

### 5. First use
1. Open your link → **Owner sign-in** (top right) → e-mail + password.
2. **Sources** tab → **Add documents** → choose your folder `sourcesfor munition`. Known documents are recognised by their fingerprint (SHA-256) and attached to their existing entries (Carter, Map Room files, …).
3. **Sources** tab → **Import page-text bundle** → choose `page-texts.json.gz` (the OCR text of your scanned PDFs, made earlier).
4. Use **Map dates & places** (free, no AI) or **Read with Claude** (more precise) on a chronology.

### AI for visitors (optional)
By default only you can use the AI. To let visitors use it too (reading their own documents into map points, the area chat), add in Vercel → Settings → Environment Variables, then Redeploy:

| Name | Value | Meaning |
|---|---|---|
| `PUBLIC_AI` | `true` | switch the AI on for visitors |
| `PUBLIC_AI_DAILY` | `40` | AI requests per visitor per day (reading one document takes about one request per 9,000 characters) |
| `PUBLIC_AI_TOTAL_DAILY` | `400` | AI requests for all visitors together per day |
| `AI_MODEL_PUBLIC` | `claude-haiku-5-5` | cheaper model for visitors (you keep the stronger one) |

Visitors pay nothing; the cost goes to your Anthropic account. **Set a monthly spend limit in the Anthropic Console (Settings → Limits)** so a busy day can't cost more than you want.

Optional: to make the whole map private, use the commented line in step 3 of `schema.sql`.

## Limits on the free plans
- Supabase free plan: 500 MB database, 1 GB file storage, max 50 MB per file. Large PDFs are split into parts under 20 MB automatically. The project pauses after 7 days without visits; one click in the Supabase dashboard wakes it.
- Vercel free plan (Hobby) is meant for personal, non-commercial use.
- Nominatim address search: fine for normal use (about one search per second).

## Sources and licences
THOR (US Air Force, public domain) · U.S. Army in World War II: Chronology 1941–1945 (public domain) · OpenGeoDB (public domain) · Natural Earth · deutschlandGeoJSON · OpenStreetMap / Nominatim (© OpenStreetMap contributors, ODbL) · Leaflet, pdf.js, pdf-lib, supabase-js.

This is a desk-study aid. It does not replace a historical investigation or clearance survey by a qualified Kampfmittel specialist.

## Update 2: text archive and visitor contributions
Run `supabase/update-2-texts-and-contributions.sql` once in the Supabase SQL Editor (it is also included at the end of `schema.sql` for new setups).

- **Text archive:** every document you upload (and the page-text bundle) is also saved page by page in the table `texts`. Search it under Sources → "Search the text of all documents". Only you can read it.
- **Automatic reading:** on upload, dates, places, aircraft and counts (e.g. "120 B-17s"), air forces, units ("100th Inf Div"), armies and skirmishes are picked out of every line; with your API key Claude reads the document instead.
- **Visitor contributions:** if a visitor agrees when uploading, the findings (date, place, force, unit, short quote — never the file) are sent to the table `contributions`. Visitors can only add; only you can read them. Under Sources → "Visitor contributions" you choose **Add to my map** or **Discard**.

## Update 3: Offshore Study Desk
Button **Offshore Study Desk** (top bar; on phones in the bottom bar), or open the site with `#offshore`. No database change is needed.

- `offshore.js`, `offshore.css`: the section itself. `data/sea/events.json`: sea events with source page. `data/sea/sources.json`: list of documents to look for.
- `api/sea.js`: passes a few fixed public EMODnet requests through (finds, dump sites, military areas, wind farms, wrecks, depth profile, sediment). No key needed.
- Visitors see recorded finds grouped into cells of about 2 km and get no coordinates in the exports. Only the owner sees exact positions. (The EMODnet data itself is public.)
- Naval grid: large squares are entered by hand from a chart and stored in the browser. No third-party grid data is included.
- Sources: EMODnet Human Activities, Bathymetry and Geology; UK Hydrographic Office (wrecks). Check their terms before commercial use.

## Update 4: pastel sea map, 1944 town guide and document lists

- **Offshore Study Desk** opens on the Atlas map with a pastel ocean. The depth colours come from EMODnet and are recoloured in the browser by an SVG filter in `offshore.js` (`RAMP` holds the six pastel colours). The land map keeps its own style.
- **Targets in the 1944 town guide**: see Update 5. Data in `data/baedeker.json`.
- **Find more documents**: `data/land_sources.json` (land, tab Sources) and `data/sea/sources.json` (offshore). Fields: `tags` for the filter, `states` or `places` when a document only fits a certain area.

### Licence of the town guide data

`data/baedeker.json` is derived from *The Bomber's Baedeker*, 2nd edition (1944), digital edition by Thorsten Wübbena and Martina Gödel, version v4, Leibniz-Institut für Europäische Geschichte (IEG), https://doi.org/10.5281/zenodo.25542120, licensed **CC BY-SA 4.0**. Changes: reduced to places, sites, priorities and shortened descriptions; town centres matched to the KAMI place list. The derived file is under the same licence. Keep the credit line that the app shows. About 30 towns are left out because their position was not clear.

## Update 5: historical targets and "Load into KAMI"

- **Historical targets (points of interest)** in the Area tab: 3,179 sites in 13 types, each with its own sign, filters for type, 1944 priority and position quality. Code in `targets.js`, data in `data/baedeker.json` and `data/baedeker_text.json` (full entries).
- **Position quality** (`placed`): `d` suburb named in the entry, about ± 2 km; `o` calculated from a distance and direction in the text, about ± 2 km; `t` town centre only. The error values are estimates, not measurements.
- **The whole guide is a document in KAMI** (`data/pages/bomber-baedeker-1944.json`, page numbers as printed), so every target opens at its passage, with a link to the scanned page.
- **Load into KAMI**: `api/fetchdoc.js` fetches one of the PDFs listed in `api/_docs.js` for the signed-in owner and passes it to "Add documents". The database rule `is_owner` decides who may use it, as on the website, so it needs no Vercel variables. If the Supabase project changes, update the address and public key at the top of the file. Check each publisher's terms before you show a document to visitors.

- **Offshore Study Desk is owner-only**: visitors do not see its buttons and cannot open it with `#offshore`. This hides the section; the files in `data/sea/` and the code are still in the repository.

## Update 6: plain target signs and the research agent

- Historical targets have five plain signs and are always off when the site opens.
- **Research agent**: rules in `agent/AGENT.md`, work list in `agent/next.py`, checks in `agent/check.py`. Two scheduled tasks in Claude run it at night in the cloud. It writes only to `results/` on the branch `research`; it has no access to the database or to `main`.
- `research.js` shows the results to the owner (Area tab, "Research agent", and in each event). Accepted positions, published research and accepted new events are saved to the database and only then become visible to visitors. The branch itself is public because the repository is public.
- `vercel.json` switches off previews for the branch `research`.

## Update 7: what each historical target was, and how exact its position is

- Every target opens with "What it was": from the 1944 guide, or from research once it exists. The agent writes `results/sites/<id>.json` (`agent/next.py sites`); published ones are stored in the collection `rules` as `poi-<id>`.
- Every target shows a confidence level and a ± distance. Without research: suburb or stated distance = medium, ± 2 km; town centre = low, ± 3 to 16 km depending on the town. With research: `agent/check.py` enforces the smallest ± for each kind of evidence (coordinates 50 m, map or address 100 m, street 300 m, district 1000 m) and what high or medium confidence needs. All values are estimates.
