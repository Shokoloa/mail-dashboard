import crypto from "node:crypto";
import { promisify } from "node:util";
import rateLimit from "express-rate-limit";

const scrypt = promisify(crypto.scrypt);

const IS_SECURE = process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "true";
const COOKIE_NAME = IS_SECURE ? "__Host-md_session" : "md_session";

const IDLE_MS = (Number(process.env.SESSION_IDLE_MINUTES) || 12 * 60) * 60_000;
const MAX_MS = (Number(process.env.SESSION_MAX_DAYS) || 7) * 86_400_000;
const MAX_SESSIONS = 20;

// Server-side sessions: the cookie only holds a random token, so logout really revokes it.
// Kept in memory (single-user tool): a server restart simply asks you to log in again.
const sessions = new Map(); // sha256(token) -> { createdAt, lastSeen, ip, ua }

const sha256 = (value) => crypto.createHash("sha256").update(value).digest();

function safeEqual(a, b) {
    return crypto.timingSafeEqual(sha256(String(a)), sha256(String(b)));
}

// Stored format: scrypt:N:r:p:salt(base64url):hash(base64url) (see `npm run hash-password`)
async function verifyPassword(password, stored) {
    const [scheme, N, r, p, salt, hash] = String(stored || "").split(":");
    if (scheme !== "scrypt" || !salt || !hash) return false;
    const expected = Buffer.from(hash, "base64url");
    const derived = await scrypt(password, Buffer.from(salt, "base64url"), expected.length, {
        N: Number(N),
        r: Number(r),
        p: Number(p),
        maxmem: 256 * 1024 * 1024,
    });
    return crypto.timingSafeEqual(derived, expected);
}

// ADMIN_USERNAME / ADMIN_PASSWORD_HASH, plus optional EXTRA_ADMINS='[{"username":"…","hash":"scrypt:…"}]'
function getUsers() {
    const users = [{ username: process.env.ADMIN_USERNAME || "", hash: process.env.ADMIN_PASSWORD_HASH }];
    try {
        for (const u of JSON.parse(process.env.EXTRA_ADMINS || "[]")) {
            if (typeof u?.username === "string" && typeof u?.hash === "string") users.push({ username: u.username, hash: u.hash });
        }
    } catch {
        console.error("EXTRA_ADMINS invalide (JSON attendu) : comptes supplémentaires ignorés.");
    }
    return users;
}

/**
  * Check credentials and return the matching username (or null). Every account's hash is
  * always computed, even for a wrong username, so response time doesn't reveal which exist.
  */
export async function checkCredentials(username, password) {
    let matched = null;
    for (const user of getUsers()) {
        const userOk = safeEqual(username, user.username);
        let passOk = false;
        try {
            passOk = await verifyPassword(String(password || ""), user.hash);
        } catch {
            passOk = false;
        }
        if (userOk && passOk && !matched) matched = user.username;
    }
    return matched;
}

function readCookie(req, name) {
    const header = req.headers.cookie;
    if (!header) return null;
    for (const part of header.split(";")) {
        const i = part.indexOf("=");
        if (i < 0 || part.slice(0, i).trim() !== name) continue;
        try {
            return decodeURIComponent(part.slice(i + 1).trim());
        } catch {
            return null;
        }
    }
    return null;
}

function prune() {
    const now = Date.now();
    for (const [key, s] of sessions) {
        if (now - s.lastSeen > IDLE_MS || now - s.createdAt > MAX_MS) sessions.delete(key);
    }
}
setInterval(prune, 10 * 60_000).unref();

export function createSession(req, res, username) {
    prune();
    if (sessions.size >= MAX_SESSIONS) {
        const oldest = [...sessions.entries()].sort((a, b) => a[1].lastSeen - b[1].lastSeen)[0];
        if (oldest) sessions.delete(oldest[0]);
    }
    const token = crypto.randomBytes(32).toString("base64url");
    const now = Date.now();
    sessions.set(sha256(token).toString("hex"), {
        username,
        createdAt: now,
        lastSeen: now,
        ip: req.ip,
        ua: (req.get("user-agent") || "").slice(0, 200),
    });
    res.cookie(COOKIE_NAME, token, {
        httpOnly: true,
        secure: IS_SECURE,
        sameSite: "strict",
        path: "/",
        maxAge: MAX_MS,
    });
}

export function destroySession(req, res) {
    const token = readCookie(req, COOKIE_NAME);
    if (token) sessions.delete(sha256(token).toString("hex"));
    res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: IS_SECURE, sameSite: "strict", path: "/" });
}

function currentSession(req) {
    const token = readCookie(req, COOKIE_NAME);
    if (!token) return null;
    const key = sha256(token).toString("hex");
    const session = sessions.get(key);
    if (!session) return null;
    const now = Date.now();
    if (now - session.lastSeen > IDLE_MS || now - session.createdAt > MAX_MS) {
        sessions.delete(key);
        return null;
    }
    session.lastSeen = now; // sliding idle timeout
    return session;
}

export function requireAuth(req, res, next) {
    if (!currentSession(req)) return res.status(401).json({ error: "Non authentifié" });
    next();
}

export function isAuthenticated(req) {
    return Boolean(currentSession(req));
}

export function sessionUser(req) {
    return currentSession(req)?.username || null;
}

// 8 failed attempts per 15 minutes per IP (successful logins don't count).
export const loginLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 8,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: "Trop de tentatives. Réessaie dans quelques minutes." }),
});

export const apiLimiter = rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: "draft-7",
    legacyHeaders: false,
});

/**
  * CSRF defence in depth on top of SameSite=Strict cookies:
  * state-changing requests need a custom header (forces a CORS preflight, which only
  * allowed origins pass) and, when present, an Origin from the allow-list.
  */
export function csrfGuard(allowedOrigins) {
    return (req, res, next) => {
        if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
        const origin = req.get("origin");
        if (origin && !allowedOrigins.includes(origin)) return res.status(403).json({ error: "Origine refusée" });
        if (req.get("x-requested-with") !== "mail-dashboard") return res.status(403).json({ error: "Requête refusée" });
        next();
    };
}