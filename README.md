# Mail Dashboard — contact@ vers Gmail

Petit dashboard pour lire, supprimer et répondre aux emails envoyés à une adresse
type `contact@exemple.com`, redirigés vers une boîte Gmail perso via
**Cloudflare Email Routing**, et pour lesquels on répond via **Resend** (donc sans
jamais exposer le mot de passe ou l'accès complet à la boîte Gmail perso).

```
contact@exemple.com --(Cloudflare Email Routing)--> ta boîte Gmail --(API Gmail, lecture seule des messages "to:contact@...")--> Dashboard
Dashboard --(API Resend)--> réponse envoyée "from: contact@exemple.com"
```

## Pourquoi cette architecture

- **Le frontend React ne parle jamais directement à Gmail ni à Resend.** Les clés
  (OAuth Gmail, clé API Resend) restent uniquement côté backend, dans un `.env`
  qui n'est jamais commit. Le frontend n'a qu'une clé partagée simple
  (`x-api-key`) pour appeler ton propre backend
- **Lecture via Gmail API** (`gmail.modify` scope) plutôt que redirection SMTP
  classique : ça permet de lister/lire/supprimer (trash, récupérable 30 jours)
  les messages précisément filtrés par `to:contact@exemple.com`, sans toucher
  au reste de ta boîte perso.
- **Envoi via Resend** plutôt que par l'API Gmail : Resend gère nativement
  l'envoi "from" un domaine externe vérifié (`contact@exemple.com`) sans
  passer par ton compte Gmail perso, et évite de devoir donner un scope
  d'envoi à l'app OAuth Gmail.

## Structure

```
backend/    API Express : lit Gmail, envoie via Resend
frontend/   Dashboard React (Vite + Tailwind)
```

## 1. Prérequis

- Un domaine avec **Cloudflare Email Routing** déjà configuré pour rediriger
  `contact@exemple.com` vers ta boîte Gmail perso.
- Le même domaine ajouté et **vérifié** (SPF/DKIM) dans
  [Resend](https://resend.com/domains) — nécessaire pour pouvoir envoyer
  "from: contact@exemple.com".
- Un projet sur [Google Cloud Console](https://console.cloud.google.com/) avec :
  - l'API **Gmail API** activée,
  - un **OAuth client ID** de type "Desktop app" (le plus simple pour le script
    de génération de token fourni).

## 2. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Remplis `GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET` (depuis Google Cloud Console),
`CONTACT_ADDRESS`, `GMAIL_MAILBOX`, `RESEND_API_KEY` (depuis Resend), et génère
un `DASHBOARD_API_KEY` aléatoire (`openssl rand -hex 32`).

Puis génère le refresh token Gmail (une seule fois) :

```bash
npm run get-refresh-token
```

Ça ouvre une URL à visiter dans ton navigateur, connecte-toi avec le compte
Gmail perso qui reçoit les mails forwardés, autorise l'accès, et le terminal
affiche la ligne `GMAIL_REFRESH_TOKEN=...` à coller dans `backend/.env`.

Démarre l'API :

```bash
npm start
```

## 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env
```

Mets la même valeur que `DASHBOARD_API_KEY` dans `VITE_DASHBOARD_API_KEY`.

```bash
npm run dev
```

Ouvre `http://localhost:5173`.

## Fonctionnalités

- Liste des emails reçus sur `contact@exemple.com` (via recherche Gmail
  `to:contact@exemple.com`), triés du plus récent au plus ancien.
- Lecture d'un email (texte et HTML), marqué comme lu automatiquement.
- Suppression (mise à la corbeille Gmail, récupérable 30 jours).
- Réponse via Resend, envoyée "from: contact@exemple.com", avec threading
  (`In-Reply-To` / `References`) pour rester dans la même conversation côté
  destinataire.

## Limites connues

- Un seul thread de réponse par email d'origine (pas de vue "conversation"
  multi-échanges pour l'instant).
- Pas de pagination avancée côté UI (le backend supporte `pageToken`, le
  frontend charge juste la première page pour l'instant).
- Pièces jointes non gérées.