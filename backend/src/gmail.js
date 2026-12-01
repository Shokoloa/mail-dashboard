import { google } from "googleapis";

function getOAuthClient() {
  const client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI
  );
  client.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
  return client;
}

function getGmailClient() {
  return google.gmail({ version: "v1", auth: getOAuthClient() });
}

// Decode Gmail's base64url body parts into plain text.
function decodeBody(data) {
  if (!data) return "";
  return Buffer.from(data, "base64url").toString("utf-8");
}

// Walk the MIME tree and pull out the best text/plain and text/html parts.
function extractBodies(payload) {
  let text = "";
  let html = "";

  function walk(part) {
    if (!part) return;
    if (part.mimeType === "text/plain" && part.body?.data && !part.filename) text += decodeBody(part.body.data);
    else if (part.mimeType === "text/html" && part.body?.data && !part.filename) html += decodeBody(part.body.data);
    if (part.parts) part.parts.forEach(walk);
  }

  walk(payload);
  return { text, html };
}

// Real attachments only (parts with a filename and a downloadable body).
function findAttachmentParts(payload) {
  const found = [];
  (function walk(part) {
    if (!part) return;
    if (part.filename && part.body?.attachmentId) found.push(part);
    part.parts?.forEach(walk);
  })(payload);
  return found;
}

function headerValue(headers, name) {
  const h = headers?.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return h?.value || "";
}

function toSummary(message) {
  const headers = message.payload?.headers || [];
  const labels = message.labelIds || [];
  return {
    id: message.id,
    threadId: message.threadId,
    snippet: message.snippet,
    unread: labels.includes("UNREAD"),
    starred: labels.includes("STARRED"),
    trashed: labels.includes("TRASH"),
    spam: labels.includes("SPAM"),
    from: headerValue(headers, "From"),
    to: headerValue(headers, "To"),
    subject: headerValue(headers, "Subject"),
    date: headerValue(headers, "Date"),
    internalDate: Number(message.internalDate) || null,
  };
}

function toDetail(message) {
  const headers = message.payload?.headers || [];
  const { text, html } = extractBodies(message.payload);
  return {
    ...toSummary(message),
    messageIdHeader: headerValue(headers, "Message-ID"),
    replyTo: headerValue(headers, "Reply-To"),
    cc: headerValue(headers, "Cc"),
    attachments: findAttachmentParts(message.payload).map((p) => ({
      partId: p.partId,
      filename: p.filename,
      mimeType: p.mimeType,
      size: p.body?.size || 0,
    })),
    text,
    html,
  };
}

/**
 * Build the Gmail search query. Everything is scoped to the contact address:
+ * the user's free text is wrapped in parentheses so it can only narrow the results.
+ */
function buildQuery({ folder = "inbox", search = "" } = {}) {
  const parts = [`to:${process.env.CONTACT_ADDRESS}`];
  // Gmail hides Spam and Trash from searches by default: spam is kept (flagged in the UI),
  // trash only shows up in its own folder.
  parts.push(folder === "trash" ? "in:trash" : "-in:trash");
  if (folder === "unread") parts.push("is:unread");
  else if (folder === "starred") parts.push("is:starred");

  const cleaned = String(search).replace(/[(){}]/g, " ").trim().slice(0, 200);
  if (cleaned) parts.push(`(${cleaned})`);
  return parts.join(" ");
}

/**
 * List messages sent to the contact address, newest first.
 */
export async function listContactEmails({ maxResults = 25, pageToken, folder, search } = {}) {
  const gmail = getGmailClient();

  const list = await gmail.users.messages.list({
    userId: "me",
    q: buildQuery({ folder, search }),
    maxResults,
    pageToken,
    includeSpamTrash: true,
  });

  const messages = list.data.messages || [];

  // Gmail's list endpoint only returns ids, so fetch metadata for each one.
  const details = await Promise.all(
    messages.map((m) => gmail.users.messages.get({
      userId: "me",
      id: m.id,
      format: "metadata",
      metadataHeaders: ["From", "To", "Subject", "Date"],
    }).then((res) => toSummary(res.data)))
  );

  return {
    messages: details,
    nextPageToken: list.data.nextPageToken || null,
  };
}

/**
 * Unread counter for the sidebar (capped at 100, the UI shows "99+").
+ */
export async function countUnread() {
  const gmail = getGmailClient();
  const list = await gmail.users.messages.list({
    userId: "me",
    q: buildQuery({ folder: "unread" }),
    maxResults: 100,
    includeSpamTrash: true,
    fields: "messages(id)",
  });
  return (list.data.messages || []).length;
}

/**
 * Get the full content (text + html body) of a single message.
 */
export async function getContactEmail(id, { markRead = true } = {}) {
  const gmail = getGmailClient();
  const res = await gmail.users.messages.get({
    userId: "me",
    id,
    format: "full",
  });

  const wasUnread = (res.data.labelIds || []).includes("UNREAD");

  // Mark as read once opened in the dashboard.
  if (markRead && wasUnread) {
    await gmail.users.messages.modify({
      userId: "me",
      id,
      requestBody: { removeLabelIds: ["UNREAD"] },
    });
    res.data.labelIds = res.data.labelIds.filter((l) => l !== "UNREAD");
  }

  const detail = toDetail(res.data);
  if (detail.html.includes("cid:")) detail.html = await inlineCidImages(gmail, id, res.data.payload, detail.html);
  return { ...detail, wasUnread };
}

const MAX_INLINE_BYTES = 2 * 1024 * 1024;

/** Replace `cid:` image references (embedded images) with data: URIs. */
async function inlineCidImages(gmail, messageId, payload, html) {
  const found = [];
  (function walk(part) {
    if (!part) return;
    const cid = headerValue(part.headers, "Content-ID").replace(/^<|>$/g, "");
    const size = part.body?.size || 0;
    if (cid && part.mimeType?.startsWith("image/") && (part.body?.attachmentId || part.body?.data) && size <= MAX_INLINE_BYTES) {
      found.push({ cid, part });
    }
    part.parts?.forEach(walk);
  })(payload);

  for (const { cid, part } of found.slice(0, 20)) {
    try {
      const re = new RegExp(`cid:${cid.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "gi");
      if (!re.test(html)) continue;
      re.lastIndex = 0;
      let data = part.body.data;
      if (!data) {
        const att = await gmail.users.messages.attachments.get({ userId: "me", messageId, id: part.body.attachmentId });
        data = att.data.data;
      }
      const uri = `data:${part.mimeType};base64,${Buffer.from(data, "base64url").toString("base64")}`;
      html = html.replace(re, () => uri);
    } catch (err) {
      console.error("Image intégrée ignorée :", err.message);
    }
  }
  return html;
}

function htmlToText(html) {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Whole conversation of a message (oldest first), limited to messages involving the contact address. */
export async function getThread(id) {
  const gmail = getGmailClient();
  const { data: head } = await gmail.users.messages.get({ userId: "me", id, format: "minimal", fields: "threadId" });
  const { data: thread } = await gmail.users.threads.get({ userId: "me", id: head.threadId, format: "full" });

  const contact = String(process.env.CONTACT_ADDRESS || "").toLowerCase();
  const messages = (thread.messages || [])
    .filter((m) => {
      const h = m.payload?.headers || [];
      return ["From", "To", "Cc", "Delivered-To"].some((n) => headerValue(h, n).toLowerCase().includes(contact));
    })
    .slice(-30)
    .map((m) => {
      const { text, html } = extractBodies(m.payload);
      return { ...toSummary(m), text: (text || htmlToText(html) || m.snippet || "").slice(0, 4000) };
    });
  return { threadId: head.threadId, messages };
}

/**
 * Toggle the unread / starred flags of a message.
 */
export async function updateFlags(id, { unread, starred, spam }) {
  const gmail = getGmailClient();
  const addLabelIds = [];
  const removeLabelIds = [];
  if (unread === true) addLabelIds.push("UNREAD");
  if (unread === false) removeLabelIds.push("UNREAD");
  if (starred === true) addLabelIds.push("STARRED");
  if (starred === false) removeLabelIds.push("STARRED");
  // "Not spam": take it out of Spam and put it back in the inbox.
  if (spam === false) {
    addLabelIds.push("INBOX");
    removeLabelIds.push("SPAM");
  }
  if (!addLabelIds.length && !removeLabelIds.length) return;
  await gmail.users.messages.modify({ userId: "me", id, requestBody: { addLabelIds, removeLabelIds } });
}

/**
 * Move a message to Trash (recoverable for 30 days, unlike permanent delete).
 */
export async function trashContactEmail(id) {
  const gmail = getGmailClient();
  await gmail.users.messages.trash({ userId: "me", id });
}

export async function restoreContactEmail(id) {
  const gmail = getGmailClient();
  await gmail.users.messages.untrash({ userId: "me", id });
}

/**
 * Download one attachment. Gmail's attachmentId can change between calls,
 * so the part is looked up again from its stable partId.
 */
export async function getAttachment(messageId, partId) {
  const gmail = getGmailClient();
  const msg = await gmail.users.messages.get({ userId: "me", id: messageId, format: "full" });
  const part = findAttachmentParts(msg.data.payload).find((p) => p.partId === partId);
  if (!part) return null;

  const att = await gmail.users.messages.attachments.get({
    userId: "me",
    messageId,
    id: part.body.attachmentId,
  });

  return {
    filename: part.filename,
    mimeType: part.mimeType || "application/octet-stream",
    buffer: Buffer.from(att.data.data, "base64url"),
  };
}