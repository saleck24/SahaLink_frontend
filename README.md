# Sujet 1 — Dossier Patient & Télémédecine (Volet SI)

## Structure du projet
- `backend/` : API REST Django + DRF (Argon2, JWT, AES-256-GCM, TOTP, PDF, logs JSON)
- `frontend/` : SPA React (Vite)
- `siem/wazuh_rules_sujet1.xml` : Règles Wazuh personnalisées pour le Sujet 1
- `docs/analyse_risques_et_politique_securite.md` : Analyse de risques et politique de sécurité

## Lancement en développement (Windows)

### 1. Back-end Django (cmd)
```cmd
cd backend
.venv\Scripts\python.exe manage.py runserver 8000
```
L'API est accessible sur `http://127.0.0.1:8000/api/`.

### 2. Front-end React (cmd)
```cmd
cd frontend
npm run dev
```
L'interface est accessible sur `http://localhost:5173`.

## Comptes de démonstration (`seed_demo`)
- **Admin** : `admin` / `Admin@Nouakchott2026!`
- **Médecin Nouakchott** : `dr.diallo` / `Medecin@Nktt2026!`
- **Médecin Rosso** : `dr.mint` / `Medecin@Rosso2026!`
- **Secrétaire** : `sec.fatima` / `Secretaire@2026!`
- **Patient 1** : `patient1` / `Patient1@2026!`
- **Patient 2** : `patient2` / `Patient2@2026!`
