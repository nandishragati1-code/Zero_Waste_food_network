# Deploying Zero Waste Food Network to Netlify (Full Stack)

This repository is pre-configured for a complete Netlify deployment, including:
- React + Vite frontend (`dist/`)
- SPA routing fallback (`netlify.toml` and `public/_redirects`)
- Camera & GPS iframe/browser headers (`Permissions-Policy`)
- Serverless AI food photo verification functions (`netlify/functions/`)

## Option 1: Full Deployment (Frontend + AI Photo Verification)

1. Export or push this project to a GitHub/GitLab/Bitbucket repository.
2. In Netlify, click **Add new site > Import an existing project** and select the repo.
3. Netlify automatically reads `netlify.toml`:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **Functions directory:** `netlify/functions`
   - **Node version:** `22`
4. Open **Site settings > Environment variables** and add:
   - `GEMINI_API_KEY` — your Gemini API key (used only server-side by the Netlify Functions).
5. Click **Deploy site**.

### Verify after deploy
- Open `https://<your-site>.netlify.app/api/verify-food-photo/status` — it should return `{"configured":true}`.
- Open **Post Surplus Food**, allow camera & GPS permissions (HTTPS is automatic on Netlify), capture a photo, and confirm the AI check runs automatically.

## Option 2: Drag-and-Drop Static Preview (Frontend Only)

Upload the built `dist/` folder directly in Netlify **Sites > Deploy manually**. Live camera capture, watermarks, GPS verification, duplicate detection, PIN handoffs, reporting, and the Review Queue all work in the browser; server-side AI photo checking requires Option 1.

## Firebase Auth & Firestore (Connected)

Posts, live photos, donor trust scores, private handoff PINs/phones, reports, and Google sign-in accounts are synced across devices via Firebase Authentication and Firestore (`firebase-applet-config.json` and `firestore.rules`).

After deploying to Netlify, add your `*.netlify.app` (and any custom) domain in **Firebase Console > Authentication > Settings > Authorized domains** so Google sign-in works on the live site.

