# Stella : chatbot IA de support client

*[English version](README.md)*

> Assistante virtuelle de support client propulsée par l'IA, avec historique des conversations, dashboard admin et notifications temps réel.

**[Démo en ligne](https://chatbot-api-wine.vercel.app)**

> Compte démo (utilisateur standard, sans accès admin) : `demo@stella.com` / `Demo1234`
>
> API : https://chatbot-api-server-sooty.vercel.app

---

## Aperçu

![Page d'accueil](./screenshots/home.png)
![Interface chat avec sidebar historique](./screenshots/chat.png)
![Mode historique](./screenshots/history.png)
![Dashboard admin](./screenshots/dashboard.png)

---

## Fonctionnalités

- **Chat IA temps réel** via WebSockets (Socket.io), sans rechargement de page
- **NLP hybride** : détection d'intention (rule-based) + analyse de sentiment + fallback Gemini
- **Historique des conversations** : sidebar repliable, navigation entre sessions passées
- **Timeout d'inactivité** : nouvelle conversation après 3 min (dev) / 48h (prod) d'inactivité, avec notification toast. En local un scanner vérifie toutes les 30 s ; sur Vercel la bascule se fait au message suivant
- **Auth JWT** : access token (15 min) + refresh token (7 j) en cookie httpOnly
- **Dashboard admin** : statistiques globales, gestion des utilisateurs, top intentions
- **Route setup sécurisée** : création du premier admin via secret d'environnement, désactivée automatiquement ensuite
- **Fallback IA** : cascade automatique entre modèles Gemini si l'un est indisponible

---

## Stack technique

| Couche | Technologie |
|--------|-------------|
| Frontend | React, React Router, Socket.io-client |
| Backend | Node.js, Express.js, Socket.io |
| Base de données | PostgreSQL (Neon) |
| IA | Google Gemini 3.5 Flash-Lite (avec fallback 3.8 Flash) |
| Auth | JWT (access + refresh), bcrypt |
| Déploiement | Vercel (frontend + backend en Vercel Function avec WebSockets), Neon (DB) |

---

## Architecture

```
├── server/
│   ├── controllers/
│   │   ├── auth.js        # register, login, logout, refresh, setup admin
│   │   ├── chat.js        # handleChat, getHistory, NLP, Gemini
│   │   └── admin.js       # stats, users, top intentions
│   ├── middleware/
│   │   ├── auth.js        # vérification JWT
│   │   └── admin.js       # vérification rôle admin
│   ├── routes/
│   │   ├── auth.js
│   │   ├── chat.js
│   │   └── admin.js
│   ├── config/
│   │   ├── db.js          # pool PostgreSQL
│   │   └── migration.js   # création des tables (idempotente, avec retry)
│   ├── tests/             # Jest + Supertest (Gemini mocké)
│   ├── api/
│   │   └── server.js      # point d'entrée Vercel Function
│   ├── vercel.json        # redirige toutes les routes vers api/server.js
│   └── index.js           # Express + Socket.io + scanner inactivité (local)
│
└── client/
    └── src/
        ├── pages/
        │   ├── Chat.jsx       # interface chat + sidebar historique
        │   ├── Dashboard.jsx  # admin dashboard
        │   ├── Login.jsx
        │   ├── Register.jsx
        │   └── Home.jsx
        └── api.js             # apiFetch avec refresh token automatique
```

### Schéma base de données

```
users
  id, firstname, lastname, email, password, role

conversations
  id, user_id (clé étrangère vers users), status (active/inactive), last_activity, created_at

messages
  id, conversation_id (clé étrangère vers conversations), sender (user/bot), content, intention, created_at
```

---

## Lancer le projet en local

### Prérequis
- Node.js 18+
- PostgreSQL

### Backend

```bash
cd server
npm install
```

Créer un fichier `.env` :

```env
PORT=3000
NODE_ENV=development
DATABASE_URL=postgresql://user:password@localhost:5432/stella
JWT_ACCESS_SECRET=your_access_secret
JWT_REFRESH_SECRET=your_refresh_secret
GEMINI_API_KEY=your_gemini_key
SETUP_SECRET=your_setup_secret
CORS_ORIGIN=http://localhost:5173
```

```bash
npm run migrate
npm run dev
```

Tests (Gemini mocké, base PostgreSQL requise) :

```bash
npm test
```

### Frontend

```bash
cd client
npm install
npm run dev
```

Par défaut le front appelle l'API de prod. En local, créer `client/.env.local` avec `VITE_API_URL=http://localhost:3000`.

### Créer le premier admin

```bash
curl -X POST http://localhost:3000/auth/setup \
  -H "Content-Type: application/json" \
  -d '{
    "secret": "your_setup_secret",
    "email": "admin@example.com",
    "password": "password",
    "firstname": "Admin",
    "lastname": "Stella"
  }'
```

Sous Windows PowerShell (`curl` y est un alias d'`Invoke-WebRequest`) :

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/auth/setup" -ContentType "application/json" -Body '{"secret":"your_setup_secret","email":"admin@example.com","password":"password","firstname":"Admin","lastname":"Stella"}'
```

Une fois un admin créé, la route répond `409` : elle ne peut plus servir.

### Déploiement Vercel

Deux projets Vercel sur le même repo :

- **Frontend** : Root Directory `client`, variable `VITE_API_URL` = URL du backend.
- **Backend** : Root Directory `server`. `api/server.js` exporte le serveur HTTP (Express + Socket.io) et `vercel.json` y redirige toutes les routes. La migration est lancée au démarrage à froid. Variables : `DATABASE_URL`, `NODE_ENV=production`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GEMINI_API_KEY`, `SETUP_SECRET`, `CORS_ORIGIN`.

Sur Vercel, une connexion WebSocket est fermée à la durée max de la fonction ; le client Socket.io se reconnecte automatiquement.

---

## Ce que je ferais différemment

- **Architecture SOLID dès le départ** : `controllers/chat.js` concentre trop de responsabilités (NLP, accès DB, logique métier). Une séparation en couches services/repositories aurait rendu le code plus maintenable.
- **Tests dès le départ** : les tests (Jest + Supertest sur auth et chat) n'ont été ajoutés qu'après coup. Écrits pendant le développement, ils auraient évité plusieurs régressions.
- **Multi-tenancy** : le projet est conçu pour un seul utilisateur à la fois. Une vraie architecture SaaS nécessiterait une table `organizations` et une isolation des données par tenant.
- **Variables d'environnement typées** : pas de validation des variables au démarrage. Un schéma Zod sur le `.env` aurait évité des erreurs silencieuses en production.

---

## Auteur

**Précieux Fassinou**, [GitHub](https://github.com/precieuxfassinou)