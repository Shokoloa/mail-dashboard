import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import {
  listContactEmails,
  getContactEmail,
  trashContactEmail,
  restoreContactEmail,
  updateFlags,
  countUnread,
  getAttachment,
  getThread,
} from "./gmail.js";
import { sendReply, sendNew } from "./resend.js";
import { saveSent, listSent } from "./sent.js";
import {
  checkCredentials,
  createSession,
  destroySession,
  requireAuth,
  isAuthenticated,
  sessionUser,
  loginLimiter,
  apiLimiter,
  csrfGuard,
} from "./auth.js";

if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD_HASH) {
  console.error("ADMIN_USERNAME / ADMIN_PASSWORD_HASH manquants dans .env (voir `npm run hash-password`).");
  process.exit(1);
}

const app = express();
// Replies may carry attachments (base64): bigger body, but only for this route and only once logged in.
app.post("/api/emails/:id/reply", requireAuth, express.json({ limit: "20mb" }));
app.post("/api/emails/send", requireAuth, express.json({ limit: "20mb" }));
app.use(express.json());
app.disable("x-powered-by");
// Set TRUST_PROXY=1 when running behind a reverse proxy so rate limiting sees the real client IP.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

app.use(helmet());

const allowedOrigins = (process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error(`Origine CORS non autorisée : ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token", "X-Requested-With"],
  optionsSuccessStatus: 204
}));
app.options("/{*splat}", cors({
  origin: allowedOrigins,
  credentials: true,
}));
app.use("/api", apiLimiter);
app.use("/api", csrfGuard(allowedOrigins));

const ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;
app.param("id", (req, res, next, id) => {
  if (!ID_PATTERN.test(id)) return res.status(400).json({ error: "Identifiant invalide" });
  next();
});

const FOLDERS = ["inbox", "unread", "starred", "trash"];

function fail(res, err, message) {
  console.error(err);
  res.status(500).json({ error: message });
}

function me(username) {
  return { user: { username }, contactAddress: process.env.CONTACT_ADDRESS };
}

// ---------- Auth ----------
app.get("/api/health", (req, res) => res.json({ ok: true }));

app.post("/api/auth/login", loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  const user = typeof username === "string" && typeof password === "string" ? await checkCredentials(username, password) : null;
  if (!user) {
    await new Promise((r) => setTimeout(r, 400));
    return res.status(401).json({ error: "Identifiants incorrects" });
  }
  createSession(req, res, user);
  res.json(me(user));
});

app.post("/api/auth/logout", (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});

app.get("/api/auth/me", (req, res) => {
  if (!isAuthenticated(req)) return res.status(401).json({ error: "Non authentifié" });
  res.json(me(sessionUser(req)));
});

// Everything below requires a valid session.
app.use("/api", requireAuth);

// ---------- Emails ----------
app.get("/api/stats", async (req, res) => {
  try {
    res.json({ unread: await countUnread() });
  } catch (err) {
    fail(res, err, "Impossible de récupérer les statistiques");
  }
});

app.get("/api/emails", async (req, res) => {
  try {
    const maxResults = Math.min(Math.max(Number(req.query.maxResults) || 25, 1), 50);
    const pageToken = typeof req.query.pageToken === "string" ? req.query.pageToken : undefined;
    const folder = FOLDERS.includes(req.query.folder) ? req.query.folder : "inbox";
    const search = typeof req.query.q === "string" ? req.query.q : "";
    res.json(await listContactEmails({ maxResults, pageToken, folder, search }));
  } catch (err) {
    fail(res, err, "Impossible de lister les emails");
  }
});

app.get("/api/emails/:id", async (req, res) => {
  try {
    res.json(await getContactEmail(req.params.id));
  } catch (err) {
    fail(res, err, "Impossible de récupérer l'email");
  }
});

app.patch("/api/emails/:id", async (req, res) => {
  try {
    const { unread, starred, trashed, spam } = req.body || {};
    const isBool = (v) => v === undefined || typeof v === "boolean";
    if (![unread, starred, trashed].every(isBool) || (spam !== undefined && spam !== false)) return res.status(400).json({ error: "Valeurs invalides" });
    await updateFlags(req.params.id, { unread, starred, spam });
    if (trashed === true) await trashContactEmail(req.params.id);
    if (trashed === false) await restoreContactEmail(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    fail(res, err, "Impossible de modifier l'email");
  }
});

app.delete("/api/emails/:id", async (req, res) => {
  try {
    await trashContactEmail(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    fail(res, err, "Impossible de supprimer l'email");
  }
});

// Whole conversation: received messages (Gmail) + replies sent from the dashboard (local store).
app.get("/api/emails/:id/thread", async (req, res) => {
  try {
    const { threadId, messages } = await getThread(req.params.id);
    const sent = (await listSent(threadId)).map((s) => ({ ...s, sent: true }));
    const all = [...messages, ...sent].sort((a, b) => (a.internalDate || 0) - (b.internalDate || 0));
    res.json({ messages: all });
  } catch (err) {
    fail(res, err, "Impossible de récupérer la conversation");
  }
});

app.get("/api/emails/:id/attachments/:partId", async (req, res) => {
  try {
    if (!/^[0-9.]+$/.test(req.params.partId)) return res.status(400).json({ error: "Pièce jointe invalide" });
    const file = await getAttachment(req.params.id, req.params.partId);
    if (!file) return res.status(404).json({ error: "Pièce jointe introuvable" });
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
    res.send(file.buffer);
  } catch (err) {
    fail(res, err, "Impossible de télécharger la pièce jointe");
  }
});

const MAX_ATTACHMENTS_BYTES = 10 * 1024 * 1024;

// [{ filename, content: base64 }] -> [{ filename, content: Buffer }], or null when invalid.
function parseAttachments(list = []) {
  if (!Array.isArray(list) || list.length > 5) return null;
  let total = 0;
  const files = [];
  for (const a of list) {
    if (typeof a?.filename !== "string" || typeof a?.content !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(a.content)) return null;
    const content = Buffer.from(a.content, "base64");
    total += content.length;
    if (total > MAX_ATTACHMENTS_BYTES) return null;
    files.push({ filename: a.filename.replace(/[\\/\x00-\x1f]/g, "_").slice(0, 200) || "fichier", content });
  }
  return files;
}

// "Le 12 novembre 2026 à 14:03, Alice <a@b.c> a écrit :" + original body prefixed with "> "
function quoteOriginal(original) {
  const when = original.internalDate ? new Date(original.internalDate).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }) : original.date;
  const body = (original.text || original.snippet || "").trim().slice(0, 4000);
  const quoted = body.split(/\r?\n/).map((line) => `> ${line}`).join("\n");
  return `Le ${when}, ${original.from} a écrit :\n${quoted}`;
}

// New message (not a reply).
app.post("/api/emails/send", async (req, res) => {
  try {
    const { to, subject, text, attachments } = req.body || {};
    const address = typeof to === "string" ? to.trim() : "";
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(address)) return res.status(400).json({ error: "Adresse du destinataire invalide" });
    if (typeof subject !== "string" || !subject.trim() || subject.length > 200 || /[\r\n]/.test(subject)) return res.status(400).json({ error: "Objet invalide (200 caractères max)" });
    if (typeof text !== "string" || !text.trim() || text.length > 10000) return res.status(400).json({ error: "Écris un message (10 000 caractères max)" });
    const files = parseAttachments(attachments);
    if (!files) return res.status(400).json({ error: "Pièces jointes invalides (5 max, 10 Mo au total)" });

    const result = await sendNew({ to: address, subject: subject.trim(), text: text.trim(), attachments: files });
    res.json({ ok: true, resendId: result?.id });
  } catch (err) {
    fail(res, err, "Impossible d'envoyer le message");
  }
});

app.post("/api/emails/:id/reply", async (req, res) => {
  try {
    const { text, quote = true, attachments } = req.body || {};
    if (typeof text !== "string" || !text.trim() || text.length > 10000) return res.status(400).json({ error: "Écris une réponse (10 000 caractères max)" });
    const files = parseAttachments(attachments);
    if (!files) return res.status(400).json({ error: "Pièces jointes invalides (5 max, 10 Mo au total)" });

    const original = await getContactEmail(req.params.id, { markRead: false });
    const result = await sendReply({
      // Honour Reply-To (contact forms, mailing tools) before falling back to From.
      toHeader: original.replyTo || original.from,
      subject: original.subject,
      text: quote ? `${text.trim()}\n\n${quoteOriginal(original)}` : text.trim(),
      inReplyTo: original.messageIdHeader,
      attachments: files,
    });

    // Best effort: the reply is already sent, a failure here only means it won't show in the conversation.
    await saveSent({
      id: `sent-${result?.id || Date.now()}`,
      threadId: original.threadId,
      from: `${process.env.FROM_NAME || "Moi"} <${process.env.CONTACT_ADDRESS}>`,
      to: original.replyTo || original.from,
      subject: original.subject,
      text: text.trim(),
      internalDate: Date.now(),
      attachments: files.map((f) => ({ filename: f.filename, size: f.content.length })),
    }).catch((err) => console.error("Réponse non enregistrée dans la conversation :", err));

    res.json({ ok: true, resendId: result?.id });
  } catch (err) {
    fail(res, err, "Impossible d'envoyer la réponse");
  }
});

// JSON error handler (malformed JSON bodies, etc.)
app.use((err, req, res, next) => {
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "JSON invalide" });
  if (err?.type === "entity.too.large") return res.status(413).json({ error: "Requête trop volumineuse (pièces jointes : 10 Mo max)" });
  console.error(err);
  res.status(500).json({ error: "Erreur serveur" });
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Mail dashboard API listening on http://localhost:${port}`);
});