# Terp Days server (multiplayer + leaderboards)

A free Cloudflare Worker. One-time setup, about 5 minutes:

1. Make a free account at https://dash.cloudflare.com/sign-up
2. In a terminal, from this `server` folder:
   ```
   npx wrangler login      # opens your browser, click Allow
   npx wrangler deploy
   ```
3. It prints a URL like `https://terp-days.<your-subdomain>.workers.dev`. Send that to Claude.
