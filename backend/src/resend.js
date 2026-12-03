import { Resend } from "resend";

let client;
function getResendClient() {
  if (!client) client = new Resend(process.env.RESEND_API_KEY);
  return client;
}

// Pulls a bare email address out of a "Name <email@x.com>" style header value.
function extractEmailAddress(fromHeader) {
  const match = fromHeader.match(/<([^>]+)>/);
  return match ? match[1] : fromHeader.trim();
}

/**
 * Send a brand new message (not a reply) from contact@exemple.com.
 */
export async function sendNew({ to, subject, text, attachments }) {
  const { data, error } = await getResendClient().emails.send({
    from: `${process.env.FROM_NAME || "Sakuraishi"} <${process.env.CONTACT_ADDRESS}>`,
    to,
    subject,
    text,
    attachments: attachments?.length ? attachments : undefined,
  });

  if (error) {
    const err = new Error(error.message || "Resend failed to send the email");
    err.cause = error;
    throw err;
  }

  return data;
}

/**
 * Send a reply from contact@exemple.com to whoever originally wrote in.
 */
export async function sendReply({ toHeader, subject, text, html, inReplyTo, attachments }) {
  const resend = getResendClient();
  const to = extractEmailAddress(toHeader);

  const replySubject = subject?.toLowerCase().startsWith("re:") ? subject : `Re: ${subject || ""}`.trim();

  const { data, error } = await resend.emails.send({
    from: `${process.env.FROM_NAME || "Sakuraishi"} <${process.env.CONTACT_ADDRESS}>`,
    to,
    subject: replySubject,
    text,
    html: html || undefined,
    attachments: attachments?.length ? attachments : undefined,
    headers: inReplyTo ? { "In-Reply-To": inReplyTo, References: inReplyTo } : undefined,
  });

  if (error) {
    const err = new Error(error.message || "Resend failed to send the email");
    err.cause = error;
    throw err;
  }

  return data;
}