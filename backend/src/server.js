import "dotenv/config";
import express from "express";
import cors from "cors";
import { listContactEmails, getContactEmail, trashContactEmail } from "./gmail.js";
import { sendReply } from "./resend.js";

const app = express();
app.use(express.json());

const allowedOrigins = (process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim());
app.use(cors({ origin: allowedOrigins }));

// Every request must carry the shared dashboard API key.
// This is intentionally simple (single-user tool), swap for real auth if you expose it publicly.
app.use((req, res, next) => {
  const key = req.header("x-api-key");
  console.log(key, process.env.DASHBOARD_API_KEY)
  if (!process.env.DASHBOARD_API_KEY || key !== process.env.DASHBOARD_API_KEY) {
    return res.status(401).json({ error: "Missing or invalid x-api-key header" });
  }
  next();
});

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.get("/api/emails", async (req, res) => {
  try {
    const maxResults = Number(req.query.maxResults) || 25;
    const pageToken = req.query.pageToken || undefined;
    const result = await listContactEmails({ maxResults, pageToken });
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to list emails", details: err.message });
  }
});

app.get("/api/emails/:id", async (req, res) => {
  try {
    const email = await getContactEmail(req.params.id);
    res.json(email);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch email", details: err.message });
  }
});

app.delete("/api/emails/:id", async (req, res) => {
  try {
    await trashContactEmail(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete email", details: err.message });
  }
});

app.post("/api/emails/:id/reply", async (req, res) => {
  try {
    const { text, html } = req.body;
    if (!text && !html) {
      return res.status(400).json({ error: "Provide a text or html body for the reply" });
    }

    const original = await getContactEmail(req.params.id);
    const result = await sendReply({
      toHeader: original.from,
      subject: original.subject,
      text,
      html,
      inReplyTo: original.messageIdHeader,
    });

    res.json({ ok: true, resendId: result?.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to send reply", details: err.message });
  }
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Mail dashboard API listening on http://localhost:${port}`);
});