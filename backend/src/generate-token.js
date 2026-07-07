// Run once with `npm run get-refresh-token`.
// Opens a consent screen, then prints the refresh token to paste into your .env.
import "dotenv/config";
import http from "node:http";
import { google } from "googleapis";

const REDIRECT_URI = process.env.GMAIL_REDIRECT_URI || "http://localhost:5555/oauth2callback";
const port = new URL(REDIRECT_URI).port || 5555;

const oauth2Client = new google.auth.OAuth2(
  process.env.GMAIL_CLIENT_ID,
  process.env.GMAIL_CLIENT_SECRET,
  REDIRECT_URI
);

const SCOPES = ["https://www.googleapis.com/auth/gmail.modify"];

const authUrl = oauth2Client.generateAuthUrl({
  access_type: "offline", // required to receive a refresh_token
  prompt: "consent", // forces a refresh_token even if you've authorized before
  scope: SCOPES,
});

console.log("\nOpen this URL in your browser and sign in with the Gmail account");
console.log("that receives the forwarded contact@ emails:\n");
console.log(authUrl, "\n");

const server = http.createServer(async (req, res) => {
  if (!req.url.startsWith("/oauth2callback")) return;

  const code = new URL(req.url, REDIRECT_URI).searchParams.get("code");
  res.end("You can close this tab and go back to the terminal.");
  server.close();

  try {
    const { tokens } = await oauth2Client.getToken(code);
    console.log("\nSuccess! Add this line to backend/.env :\n");
    console.log(`GMAIL_REFRESH_TOKEN=${tokens.refresh_token}\n`);
  } catch (err) {
    console.error("Failed to exchange code for tokens:", err.message);
  }
  process.exit(0);
}).listen(port, () => {
  console.log(`Waiting for the OAuth redirect on ${REDIRECT_URI} ...`);
});