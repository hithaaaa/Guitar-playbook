# Fretbook

A local guitar songbook built with React, Vite, Express, and MongoDB.
https://hithaaaa.github.io/Guitar-playbook/

## Run on Windows

Use Node.js 20 or newer and a running local MongoDB instance. If Docker Desktop is already running and port 27017 is free, you can start a local database with:

```powershell
docker run -d --name fretbook-mongo -p 127.0.0.1:27017:27017 -v fretbook-mongo:/data/db mongo:8
```

If MongoDB is installed locally, you can use its existing Windows service instead. To launch it manually, run mongod.exe with --dbpath pointing to a writable data directory, --bind_ip 127.0.0.1, and --port 27017. Keep MongoDB running while using Fretbook.

Open this project directory in PowerShell and run:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [Fretbook](http://127.0.0.1:4173). The app automatically seeds songs and chord shapes at `mongodb://127.0.0.1:27017/guitar` on first use. On first seed, matching songs with a chart in the existing songs collection are imported with their capo, tuning, and chart reference. Existing records stay in place. Reseeding preserves saved edits. To serve a production build locally, run `npm.cmd run build` followed by `npm.cmd start`.

## Library and charts

The library contains all 37 requested titles and the original **Last Light** demo. Direct chart links are included for **Aagi Aagi**, **Perfect**, **Wonderwall**, **Stairway to Heaven**, **Love Story**, **Boulevard of Broken Dreams**, **Remembering Sunday**, and **Therapy**. **Romanza** includes the opening four bars and links to its IMSLP score. Other entries link to Ultimate Guitar search. Ultimate Guitar chart rankings were unavailable.

A fresh database gets short chord-only loops for **Aagi Aagi**, **Perfect**, **Wonderwall**, and **Give Me Some Sunshine**. On the original machine, Fretbook imports the existing **Aagi Aagi** excerpt and 23 other local practice charts, plus the bundled Romanza opening. The other 12 requested titles on that machine are ready for import. The Aagi Aagi opening chord pair is documented by [KhmerChords](https://www.khmerchords.com/en/vivek-sagar/aagi-aagi/guitar). The demo has a complete original lyric-and-chord chart. Use **Import chart** or **Edit chart** to add lyrics and chart content you’re authorized to use.

## Chart format

```text
{start_of_verse: Verse 1}
[G]Take the [D]long way home
{end_of_verse}
{define: Gsus4 frets 3 3 0 0 1 3}
[Gsus4]Hold the last note
```

The bracket marks the chord position. Hover, focus, or tap a chord for a diagram. The capo sets the physical fret while preserving the written chord shapes. The screen scrolls as a normal document, and Autoscroll moves that document at the selected speed. Chord shapes appear in a separate scrollable list.

The `fretbook_chords` collection stores shared voicings as six frets in low-to-high string order. A fret of `-1` means muted and `0` means open. Definitions in a chart are parsed and saved as song-specific diagram data in `fretbook_songs` alongside the chart and capo.







## Import and edit

Open a song and choose **Edit chart** or **Import chart**. Use **Load PDF** for PDFs with selectable text (up to 15 MB and 40 pages). Use **Load link** for publicly accessible pages that include chart text in their HTML. The importer recognizes common chord-over-lyric layouts, ChordPro and text guitar tab. Sheet music and scanned PDFs require a text transcription. Sites that require sign-in, block requests or draw the chart only after the page loads may require a PDF or pasted text.

Review and correct the draft in the text editor. The preview and chord panel update as you type. Choose **Save to MongoDB** to replace the saved chart, or **Cancel** to leave it in place. When a link is imported, its source is saved with the chart. PDF files are read locally in the browser.

## Organize the library

Drag a song row by its grip and drop it above or below another song. With the grip focused, Up and Down move it one position. Reordering a filtered list moves the matching songs within their existing positions in the full library.

Create tags in the **Tags** section under the song list. Open a song and use the checkboxes in the **Tags** section below the library to assign tags. Tags appear as colored labels on library entries and charts. Use the × beside a tag to remove it from the library and all assigned songs. Choose a tag under **Show songs** to filter the library, or choose **All tags** to clear the filter. Order, tags and assignments save automatically to MongoDB.

Use **Add song** in the library to create an entry. **Delete song** removes the selected entry from the library, including after a restart. Type into **Song notes** in the chart header and click away to save.

Open **Songs** in the top navigation for the full library in the same order as the Practice page. Use **Library notes** for a shared notebook independent of the selected song. Per-song notes are available in Practice. **Bullets** or **Ctrl+Shift+8** toggles bullets on the current line or selected lines. Enter continues a bulleted list. Notes save when the editor loses focus. Use **Edit link** or **Add reference** in Practice to update the chart reference, or save a blank link to remove it.


## GitHub Pages

The deployed app loads exported MongoDB collections from `data/mongodb/`. Local development still uses MongoDB. The non-system collections in the `guitar` database can be exported as Extended JSON with `npm run export:mongo`.

In the Pages app, choose **Connect GitHub** and use a fine-grained personal access token scoped to this repository with **Contents: Read and write**. The token stays in the open browser tab’s memory. Each successful edit commits the relevant collection file to `main`. GitHub Actions validates the exported files, builds React, and deploys the new version. Unauthenticated visitors can browse the last deployed snapshot. Public repository data and history are publicly readable.

The hosted app writes to GitHub. The local app writes to MongoDB. Local changes can be exported and committed explicitly. GitHub Pages cannot reach the local MongoDB server. PDF import works locally in the browser. Website import in the hosted app needs the chart website to allow cross-origin browser requests. For sites that restrict these requests, use a PDF or paste the chart.

## GitHub sign-in setup

GitHub Pages hosts the frontend. The OAuth code exchange runs in the included Worker so the GitHub App secret stays server-side.

1. Register a **private GitHub App** with homepage and callback URL both set to `https://hithaaaa.github.io/Guitar-playbook/`. Disable webhooks. Give the app **Repository permissions → Contents: Read and write**. Install it on **only** `hithaaaa/Guitar-playbook`.
2. From `auth/`, deploy `worker.mjs` with Cloudflare Wrangler. Set `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET` as Worker secrets using `npx wrangler secret put NAME`. Keep the client secret out of GitHub Pages variables, commits, and chat.
3. In the repository's Actions variables, set `FRETBOOK_GITHUB_APP_CLIENT_ID` to the App's public client ID and `FRETBOOK_GITHUB_AUTH_URL` to the deployed Worker's HTTPS `/exchange` URL. Rerun the Pages workflow. The Pages build will replace the manual token prompt with **Sign in with GitHub**.
4. Invite only your selected editors under **Repository Settings → Collaborators** and grant write access. The exchange checks that the signed-in user can push to this repository. GitHub also checks write access when saving edits. Removing a collaborator's write access prevents subsequent saves. Visitors still have public read access.
