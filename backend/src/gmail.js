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
  if (folder === "unread") parts.push("is:unread");
  else if (folder === "starred") parts.push("is:starred");
  else if (folder === "trash") parts.push("in:trash");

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

  return { ...toDetail(res.data), wasUnread };
}

/**
 * Toggle the unread / starred flags of a message.
 */
export async function updateFlags(id, { unread, starred }) {
  const gmail = getGmailClient();
  const addLabelIds = [];
  const removeLabelIds = [];
  if (unread === true) addLabelIds.push("UNREAD");
  if (unread === false) removeLabelIds.push("UNREAD");
  if (starred === true) addLabelIds.push("STARRED");
  if (starred === false) removeLabelIds.push("STARRED");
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