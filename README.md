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
  qui n'est jamais commit. Le frontend ne connaît aucun secret : il s'authentifie
  auprès du backend par une session (cookie `HttpOnly`) obtenue via le login.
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
`CONTACT_ADDRESS`, `GMAIL_MAILBOX`, `RESEND_API_KEY` (depuis Resend).

Crée ensuite ton compte de connexion : choisis `ADMIN_USERNAME` dans `.env`, puis
génère le hash de ton mot de passe (12 caractères minimum, jamais stocké en clair) :

```bash
npm run hash-password
```

Colle la ligne `ADMIN_PASSWORD_HASH=...` affichée dans `backend/.env`.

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

En dev, laisse `VITE_API_URL` vide : Vite redirige `/api` vers le backend
(`localhost:4000`), donc le cookie de session fonctionne sans configuration CORS.

```bash
npm run dev
```

Ouvre `http://localhost:5173` et connecte-toi.

> En production, sers le dashboard en **HTTPS** et sur le même *site* que l'API
> (ex. `mail.exemple.com` + `api.exemple.com`) : le cookie est `SameSite=Strict`
> et `Secure` avec `NODE_ENV=production`. Derrière un reverse proxy, définis
> `TRUST_PROXY=1`.

## Sécurité du login

- Mot de passe vérifié avec **scrypt** (hash salé dans `.env`), comparaison en temps constant.
- Session **côté serveur** : cookie `HttpOnly` + `SameSite=Strict` (+ `Secure` en prod),
  expiration après 12 h d'inactivité ou 7 jours maximum, révoquée à la déconnexion.
- **Limitation de tentatives** : 8 échecs / 15 min / IP, puis blocage temporaire.
- **Protection CSRF** : en-tête personnalisé obligatoire + vérification de l'`Origin`.
- En-têtes de sécurité via `helmet`, aucun secret exposé dans le bundle frontend.
- Les sessions sont en mémoire : un redémarrage du backend te déconnecte.

## Fonctionnalités

- Liste des emails reçus sur `contact@exemple.com` (via recherche Gmail
  `to:contact@exemple.com`), triés du plus récent au plus ancien, avec pagination
  (« Charger plus »).
- Dossiers : Réception, Non lus, Favoris, Corbeille (avec restauration).
- Recherche (opérateurs Gmail acceptés : `from:`, `has:attachment`, `after:`…),
  toujours limitée à l'adresse de contact.
- Lecture d'un email (texte et HTML), marqué comme lu automatiquement ;
  images distantes bloquées par défaut (anti-tracking), affichables en un clic.
- Pièces jointes : liste et téléchargement.
- Favoris, marquer comme non lu, suppression avec bouton « Annuler ».
 - Réponse via Resend, envoyée "from: contact@exemple.com", avec threading
-  (`In-Reply-To` / `References`) pour rester dans la même conversation côté
-  destinataire.
  (`In-Reply-To` / `References`), citation du message d'origine, respect du
  `Reply-To`, et brouillon conservé quand tu changes de message.
- Actualisation automatique toutes les 60 s, compteur de non lus dans l'onglet.
- Raccourcis clavier : `j`/`k`, `r`, `s`, `u`, `#`, `/`, `Échap`.
- Design responsive (mobile : liste puis message) et thème clair/sombre.
- Réponse via Resend, envoyée "from: contact@exemple.com", avec threading
  (`In-Reply-To` / `References`) pour rester dans la même conversation côté
  destinataire.

## Limites connues

- Un seul thread de réponse par email d'origine (pas de vue "conversation"
  multi-échanges pour l'instant).
- Pièces jointes en réponse non gérées, et images intégrées (`cid:`) non affichées.
- Un seul compte administrateur.