# Clinique KARA Oran — Site Web Officiel, Orientations Médicales & Portail Staff

Application web bilingue (Français / Arabe RTL) pour la **Clinique KARA (Es-Seddikia, Oran)**, propulsée par **React + Vite + Cloudflare Pages (`dist/_worker.js`) + Supabase**.

## Architecture
- **Frontend SPA (`src/`)**: Site institutionnel bilingue, agenda patient (Calendly sur `/#/rendez-vous`), formulaire d'orientation médicale (`/api/referrals`), et portail staff protégé (`/admin`).
- **Backend Edge (`worker/index.ts`, `shared/referralCore.ts` → compilé dans `dist/_worker.js`)**: Gère `POST /api/referrals` et `POST /api/bookings` avec validation, protection anti-spam, limitation de débit par IP et insertion sécurisée dans Supabase via `SUPABASE_SECRET_KEY`.
- **Base de données & Auth (`supabase/`)**: Authentification Supabase et Row-Level Security (RLS) stricte via `public.staff_users`, `public.referrals` et `public.bookings`.

## Configuration Cloudflare Pages (dépôt GitHub à la racine `/`)
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Root directory:** *(laisser vide / `/`)*
- **Variables / Secrets:** `SUPABASE_SECRET_KEY` (Secret chiffré dans Cloudflare Pages Settings)

## Commandes principales
```bash
npm install
npm run dev
npm run lint
npm run build
npm run pages:dev
```

Consultez **[DEPLOY_AR.md](./DEPLOY_AR.md)** pour les instructions complètes.
