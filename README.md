# Zero Waste Food Network

Connect local food donors (bakeries, grocers, restaurants, and kitchens) with verified NGOs and community shelters to rescue same-day surplus food, prevent waste, and track real community impact.

## Key Features

- **Real-Time Live Surplus Board:** Synchronized across devices with Firebase Firestore, featuring category filters (*Bakery & Dry*, *Fresh Produce*, *Prepared Meals*), automatic pickup-window expiry, allergen tags, and verified donor trust scorecards.
- **Anti-Fake Listing Pipeline:**
  - Live camera capture (`getUserMedia` with native mobile camera fallback)
  - Embedded **timestamp + GPS coordinate watermark strip**
  - Client-side **SHA-256** and **64-bit perceptual difference hash (dHash)** duplicate blocking
  - Server-side **Gemini API photo verification** (`POST /api/verify-food-photo`) checking food validity, freshness, category match, and screenshot/stock detection
  - Active post limits per donor and freshness attestation
- **Privacy-Safe Verified Handoffs:** Contact phone numbers and 4-digit pickup PINs are isolated inside `/listings/{id}/private/handoff` Firestore subcollections accessible only to the listing owner, reserving NGO, and verified admin. NGOs complete a 4-point cold-chain checklist, log actual weight received, and rate food condition.
- **Community Reporting & Admin Console:** One-tap fake/no-show reporting automatically flags listings after 2 reports and routes them to the dedicated **Admin Console** (`Review Queue`, `All Listings`, `Completed` tabs, donor verification, pause/reject controls, delete, and CSV impact export).
- **Dark & Light Mode:** Responsive semantic theming with persistent preference and anti-flash initialization.
- **Zero-Mock Baseline:** Starts clean with live metrics calculated strictly from real Cloud Firestore documents.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React
- **Backend / Serverless:** Express (`server.ts`) and Netlify Functions (`netlify/functions/`)
- **Database & Auth:** Firebase Authentication (Google Sign-In) & Cloud Firestore (`firestore.rules`)
- **AI Verification:** Google Gemini API (`@google/genai`) kept strictly server-side
- **Security Tooling:** ESLint 10 + `@firebase/eslint-plugin-security-rules`, TypeScript (`tsc --noEmit`)

## Project Structure

```text
├── src/
│   ├── components/       # Header, SurplusCard, PostSurplusModal, PickupPassModal,
│   │                     # AdminConsoleModal, AuthOnboardingModal, AccountActivityDrawer
│   ├── context/          # FirebaseContext (Google Sign-In, roles, admin check)
│   ├── lib/              # Firebase init, error helpers, atomic Firestore service
│   ├── utils/            # Live camera watermarking, SHA-256, 64-bit dHash, GPS
│   ├── types/            # Shared TypeScript interfaces
│   └── data/             # Category assets, constants, info dialogs
├── netlify/functions/    # Serverless Gemini photo verification endpoints
├── server.ts             # Local/Node Express API proxy + Vite middleware
├── firestore.rules       # Declarative RBAC & atomic cross-document security rules
├── firebase-blueprint.json
├── netlify.toml          # Netlify build, redirects & Permissions-Policy config
└── NETLIFY_DEPLOY.md     # Full Netlify deployment guide
```

## Getting Started Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and add your server-side Gemini API key:
   ```bash
   cp .env.example .env
   ```
   - `GEMINI_API_KEY` — required for `POST /api/verify-food-photo` (never expose in client `VITE_` vars).
   - `APP_URL` — optional hosted base URL.

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   The app runs on `http://localhost:3000`.

4. **Verify build, types, and Firestore rules:**
   ```bash
   npm run lint
   npm run build
   npx eslint firestore.rules
   ```

## Deployment

### Netlify (Frontend + Serverless AI Verification)
This repository is pre-configured with `netlify.toml`, `public/_redirects`, `Permissions-Policy` camera/geolocation headers, and serverless functions in `netlify/functions/`. See **[NETLIFY_DEPLOY.md](./NETLIFY_DEPLOY.md)** for full step-by-step setup, including adding `GEMINI_API_KEY` and whitelisting your live domain in **Firebase Console → Authentication → Settings → Authorized domains**.

### Firebase Security Rules
If you update `firestore.rules`, validate before deploying:
```bash
npx eslint firestore.rules
```

## Admin Access

Admin moderation is enforced both in the UI and in `firestore.rules` via verified Google Sign-In for the configured moderator account, or by creating a document in the Firestore `admins/{uid}` collection via the Firebase Console. Client writes to `admins` are denied by default.
