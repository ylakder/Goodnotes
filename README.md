# Goodnotes Desktop 1.0.0

Goodnotes is an offline-first desktop note-taking and PDF annotation app built with React, TypeScript, Vite and Electron. Its core features do not require an account, cloud database, or internet connection.

## Local data and safety

- Notebook library, trash, page content, handwriting strokes, page templates, reading positions, and preferences are stored in IndexedDB.
- PDF bytes and custom PDF cover images are stored in IndexedDB.
- Existing browser `localStorage` values are imported once. The migration marker is committed atomically with the imported values, and existing IndexedDB values take precedence so an old browser snapshot cannot overwrite newer work on later launches.
- Existing synchronous storage calls use a compatibility cache backed by IndexedDB. Electron asks the renderer to flush pending writes before a normal window close.
- Development and packaged builds both use `http://127.0.0.1:5173`, so the IndexedDB origin stays the same when moving from development to the installed app. The packaged build serves its files through a loopback-only local server.
- Do not clear the app's site data or manually delete its IndexedDB database. It contains the user's library and documents.

## Development

```bash
npm install
npm run dev:electron
```

## Type checking and build

```bash
npx tsc -b
npm run build
```

## User data location and backups

Electron stores the local database in Chromium's persistent profile under the Goodnotes user-data directory. Before reinstalling Windows, resetting the app, or moving to another computer, close Goodnotes and back up the complete user-data directory. The first public release should add an in-app export/import backup workflow before promising seamless device migration.

## Release notes

This repository is the application source, not yet a signed Windows installer. A Windows packaging target, installer testing, code signing, and a tested backup/restore workflow are still required before public distribution.
