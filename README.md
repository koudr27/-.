# Clinique KARA Oran — Site Web Officiel, Orientations Médicales & Portail Staff

Application web bilingue (Français / Arabe RTL) pour la **Clinique KARA (Es-Seddikia, Oran)**, propulsée par **React + Vite + Cloudflare Pages (`_worker.js`) + Supabase**.

## Architecture
- **Frontend SPA (`src/`)**: Site institutionnel bilingue, agenda patient (Calendly sur `/#/rendez-vous`), formulaire d'orientation médicale (`/api/referrals`), et portail staff protégé (`/admin`).
- **Backend Edge (`worker/index.ts`, `shared/referralCore.ts` → compilé dans `dist/pages/_worker.js`)**: Gère `POST /api/referrals` et `POST /api/bookings` avec validation, protection anti-spam, limitation de débit par IP et insertion sécurisée dans Supabase via `SUPABASE_SECRET_KEY`.
- **Base de données & Auth (`supabase/`)**: Authentification Supabase et Row-Level Security (RLS) stricte via `public.staff_users`, `public.referrals` et `public.bookings`.

## Déploiement direct depuis le navigateur (sans PowerShell, sans Wrangler CLI, sans GitHub)
Le package prêt à téléverser **`clinique-kara-oran-pages-direct-upload.zip`** contient directement à sa racine les fichiers générés pour **Cloudflare Pages Direct Upload** (`_worker.js`, `_routes.json`, `index.html`, `assets/`), sans aucune clé secrète.

Consultez **[DEPLOY_AR.md](./DEPLOY_AR.md)** pour la procédure détaillée dans **Cloudflare Dashboard → Workers & Pages → Create → Pages → Upload assets**.

## Commandes de développement (optionnel, pour modifier les sources)
```bash
npm install
npm run dev
npm run lint
npm run build
```
