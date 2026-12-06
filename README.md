# Arua Public Secondary School — DOS & Student Leader Portal

Official portal for **Arua Public Secondary School** (*"Determined to Succeed"*), powered by a React + Vite frontend and a Node.js + Express backend with JSON persistence (`data/school-db.json`) and automatic browser `localStorage` fallback.

## Features

- **Role-Based Front Gateway**: Separate **Director of Studies (DOS)** and **Student Leader** portals with independent passkey authentication, passkey setup/change controls, and Academic Year, Term, Date, and Time selection.
- **Zero Pre-Loaded Sample Data**: Starts completely empty so teachers, streams, enrollment totals, observations, and attendance rolls are entered manually.
- **Student Leader Daily Roll & File Transfer**: O-Level (`S.1`–`S.4`) leaders enter streams manually; A-Level (`S.5`–`S.6`) leaders select Arts or Sciences tracks, record enrolled/present/absent counts, submit to the backend, and export `.json` / `APSS1:` transfer packets.
- **DOS Enrollment Totals (`S.1`–`S.6`)**: Automatically computes per-stream enrollment and combined totals for Entire Senior 1 through Entire Senior 6 (including Senior 5 & 6 Arts and Sciences sub-totals), plus `.json` / `APSS1:` import.
- **5-Day Weekly Compiler**: Tracks periods had, periods fulfilled, and periods missed per teacher and automatically compiles how many teachers taught in the week alongside total periods had, fulfilled, and missed.

## Project Structure

- `server.ts` — Express server, authentication/session APIs, CRUD endpoints, and production SPA static serving
- `server/seedData.ts` — Empty initial database schema
- `src/` — React + TypeScript + Tailwind CSS frontend
- `public/` — Static assets and web manifest

## Getting Started

```bash
npm install
cp .env.example .env
npm run dev
```

The app runs on `http://localhost:3000`.

## Production Build & Start

```bash
npm run build
npm start
```

## Push This Repository to GitHub

1. Create an empty repository on GitHub (do **not** initialize with a README or `.gitignore`).
2. Add your remote and push the `main` branch:

```bash
git remote add origin https://github.com/<your-username>/<your-repo-name>.git
git push -u origin main
```
