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
    if (part.mimeType === "text/plain" && part.body?.data) {
      text += decodeBody(part.body.data);
    } else if (part.mimeType === "text/html" && part.body?.data) {
      html += decodeBody(part.body.data);
    }
    if (part.parts) part.parts.forEach(walk);
  }

  walk(payload);
  return { text, html };
}

function headerValue(headers, name) {
  const h = headers?.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return h?.value || "";
}

function toSummary(message) {
  const headers = message.payload?.headers || [];
  return {
    id: message.id,
    threadId: message.threadId,
    snippet: message.snippet,
    unread: (message.labelIds || []).includes("UNREAD"),
    from: headerValue(headers, "From"),
    to: headerValue(headers, "To"),
    subject: headerValue(headers, "Subject"),
    date: headerValue(headers, "Date"),
  };
}

function toDetail(message) {
  const headers = message.payload?.headers || [];
  const { text, html } = extractBodies(message.payload);
  return {
    ...toSummary(message),
    messageIdHeader: headerValue(headers, "Message-ID"),
    text,
    html,
  };
}

/**
 * List messages sent to the contact address, newest first.
 */
export async function listContactEmails({ maxResults = 25, pageToken } = {}) {
  const gmail = getGmailClient();
  const contactAddress = process.env.CONTACT_ADDRESS;

  const list = await gmail.users.messages.list({
    userId: "me",
    q: `to:${contactAddress}`,
    maxResults,
    pageToken,
  });

  const messages = list.data.messages || [];

  // Gmail's list endpoint only returns ids, so fetch metadata for each one.
  const details = await Promise.all(
    messages.map((m) =>
      gmail.users.messages
        .get({
          userId: "me",
          id: m.id,
          format: "metadata",
          metadataHeaders: ["From", "To", "Subject", "Date"],
        })
        .then((res) => toSummary(res.data))
    )
  );

  return {
    messages: details,
    nextPageToken: list.data.nextPageToken || null,
  };
}

/**
 * Get the full content (text + html body) of a single message.
 */
export async function getContactEmail(id) {
  const gmail = getGmailClient();
  const res = await gmail.users.messages.get({
    userId: "me",
    id,
    format: "full",
  });

  // Mark as read once opened in the dashboard.
  if ((res.data.labelIds || []).includes("UNREAD")) {
    await gmail.users.messages.modify({
      userId: "me",
      id,
      requestBody: { removeLabelIds: ["UNREAD"] },
    });
  }

  return toDetail(res.data);
}

/**
 * Move a message to Trash (recoverable for 30 days, unlike permanent delete).
 */
export async function trashContactEmail(id) {
  const gmail = getGmailClient();
  await gmail.users.messages.trash({ userId: "me", id });
}