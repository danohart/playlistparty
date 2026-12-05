/**
 * One-off helper: mints a long-lived SPOTIFY_REFRESH_TOKEN via the Spotify
 * Authorization Code flow, for the service account the server uses in
 * lib/spotify.js (getAccessToken).
 *
 * Prereq — in the Spotify app settings (https://developer.spotify.com/dashboard
 * -> your app -> Settings -> Redirect URIs) add EXACTLY:
 *
 *     http://127.0.0.1:8888/callback
 *
 * Spotify no longer accepts "localhost" for loopback; it must be 127.0.0.1.
 * You can remove that redirect URI again once you have the token.
 *
 * Run:  node scripts/get-spotify-refresh-token.js
 * Then log in as the account the app should act as, approve, and copy the
 * SPOTIFY_REFRESH_TOKEN line it prints into .env.local and your prod env.
 */

const http = require("http");
const crypto = require("crypto");

try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local — fall back to whatever is already in the environment
}

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
const PORT = 8888;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`;

// Matches the scopes requested in pages/api/auth/[...nextauth].js
const SCOPES =
  "user-read-currently-playing user-top-read playlist-modify-public playlist-read-collaborative playlist-read-private playlist-modify-private";

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error(
    "Missing SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET (checked .env.local and the environment)."
  );
  process.exit(1);
}

const state = crypto.randomBytes(16).toString("hex");

const authUrl = new URL("https://accounts.spotify.com/authorize");
authUrl.search = new URLSearchParams({
  client_id: CLIENT_ID,
  response_type: "code",
  redirect_uri: REDIRECT_URI,
  scope: SCOPES,
  state,
  // Always show the consent/account screen so you can confirm (or switch to)
  // the account the token is minted for — without this Spotify silently
  // reuses whatever account the browser is already signed into.
  show_dialog: "true",
}).toString();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, REDIRECT_URI);
  if (url.pathname !== "/callback") {
    res.writeHead(404).end();
    return;
  }

  const finish = (message, code = 200) => {
    res.writeHead(code, { "Content-Type": "text/plain" });
    res.end(`${message}\nYou can close this tab.`);
    server.close();
  };

  const error = url.searchParams.get("error");
  if (error) {
    finish(`Authorization failed: ${error}`, 400);
    console.error(`\nAuthorization failed: ${error}`);
    process.exit(1);
  }

  if (url.searchParams.get("state") !== state) {
    finish("State mismatch — aborting.", 400);
    console.error("\nState mismatch — aborting.");
    process.exit(1);
  }

  try {
    const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization:
          "Basic " +
          Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64"),
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: url.searchParams.get("code"),
        redirect_uri: REDIRECT_URI,
      }),
    });

    const data = await tokenRes.json();
    if (!tokenRes.ok || !data.refresh_token) {
      finish("Token exchange failed — see terminal.", 500);
      console.error("\nToken exchange failed:", data);
      process.exit(1);
    }

    finish("Success! The refresh token is printed in your terminal.");
    console.log("\n" + "=".repeat(70));
    console.log(`SPOTIFY_REFRESH_TOKEN=${data.refresh_token}`);
    console.log("=".repeat(70));
    console.log(`\nScopes granted: ${data.scope}`);
    console.log(
      "Paste that line into .env.local and your production env, then redeploy."
    );
    process.exit(0);
  } catch (err) {
    finish("Token exchange error — see terminal.", 500);
    console.error(err);
    process.exit(1);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    "1. Make sure http://127.0.0.1:8888/callback is a Redirect URI in your Spotify app settings.\n"
  );
  console.log("2. Open this URL, logged in as the account the app should use:\n");
  console.log(authUrl.toString());
  console.log(`\nWaiting for the redirect to ${REDIRECT_URI} ...`);
});
