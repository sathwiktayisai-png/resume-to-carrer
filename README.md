# Jobnexa AI

**Your Career. Your Next Opportunity.**

Jobnexa is a React/Vite career workspace with an Express API and MongoDB persistence. It includes email/password accounts, Google OAuth, user profile and preferences, saved opportunities, applications, skills, roadmap progress, activity history, and private resume file storage.

## Requirements

- Node.js 20.19 or newer
- MongoDB (optional for local development; required for production)
- Provider credentials for Google sign-in and email delivery

## Configure the backend

The backend runs locally without additional services: if `MONGODB_URI` and `STORAGE_MODE` are unset, development uses a private JSON data file in the ignored `backend/data/` directory and generates a persistent local session secret automatically. User accounts survive backend restarts.

To use MongoDB locally or in production, create a private environment file:

```powershell
Copy-Item .\backend\.env.example .\backend\.env
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Put the generated value in `JWT_SECRET` in `backend/.env`, keep `STORAGE_MODE=mongo`, and set `MONGODB_URI`. The example uses a local MongoDB server; for MongoDB Atlas, use its connection string and allow your development machine in the Atlas network access settings. For local file mode, do not set `STORAGE_MODE=mongo` or `MONGODB_URI`.

Configure these providers in `backend/.env` when ready:

- **Google OAuth**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL`. Register the callback URL shown in the environment example with Google.
- **Email delivery**: Configure either Resend (`RESEND_API_KEY` and a sender on a domain verified in Resend) or SMTP. For Gmail SMTP, set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER` to your Gmail address, `SMTP_APP_PASSWORD` to a Google App Password, and `EMAIL_FROM` to that same mailbox. Create the App Password in your Google Account after enabling 2-Step Verification; never use your regular Gmail password. Keep credentials only in `backend/.env`. Verification and password-reset codes expire after 10 minutes. In development only, missing email settings show a one-time code in the app so local registration and password reset can still be tested; if configured email delivery is rejected, the app reports the provider error instead of showing a code.
- **Live jobs**: Jobnexa uses Jobicy's public jobs feed without an API key or payment card. Set `JOBICY_GEO` to a supported Jobicy location slug (defaults to `usa`). The feed is cached for one hour, contains jobs published within the last seven days, and may delay new listings by up to three hours. Display Jobicy attribution and link each listing to its Jobicy source page.

Do not commit `backend/.env` or paste credentials into chat. `.env` files are ignored by Git.

## Run locally

Open two terminals in the repository root:

```powershell
npm run backend:dev
```

```powershell
npm run dev
```

The Vite development server proxies `/api` requests to `http://localhost:4000`. Set `VITE_API_PROXY_TARGET` if the API runs on a different local address. The API health check is available at `http://localhost:4000/api/health`.
The backend dev runner watches only `backend/src`, so local account data writes do not restart the API mid-request.

The API starts with local file storage by default. In MongoDB mode, it will not start if `MONGODB_URI` or a sufficiently long `JWT_SECRET` is missing, and it reports database connection failures instead of claiming readiness. The app requires a running backend and signed-in account for workspace routes.

## Backend behavior and integrations

- Sessions use HTTP-only, same-site cookies; state-changing API requests also require a CSRF token.
- Passwords are hashed with bcrypt. Email/password accounts must verify their email with a hashed, 10-minute one-time code before signing in, then receive a welcome email. New Google accounts also receive a welcome email. Password reset uses a separate hashed, 10-minute email code; reset codes are single-use.
- The default development store is a single-process local JSON store; it is intended only for local development and must not be used in production. Set `STORAGE_MODE=mongo` with a MongoDB URI for production.
- Resume files are private to the account, limited to 10 MB, and stored in the selected backend store (MongoDB or the local development JSON file). Production deployments with larger files should move binary storage to a managed object-storage service.
- Job search uses the no-key Jobicy public feed and returns an explicit provider error if the source cannot be reached. The dashboard and job browser never substitute sample listings for live results.
- Google OAuth and account-verification/reset emails need the provider credentials above. Jobicy live listings do not require credentials or payment details.
- Resume readiness is calculated from the saved resume metadata and career profile. The backend does not parse or score document contents because an analysis provider is not connected. Notification preferences are persisted, but outbound career digests are not sent.

## Scripts

```sh
npm run dev
npm run build
npm run lint
npm run backend:dev
npm run backend:test
```

The backend tests cover email verification, session restoration, login/logout, one-time password-reset codes, duplicate accounts, API readiness, structured errors, CSRF enforcement, and the public job feed integration. Provider credentials are needed to verify Google sign-in and real email delivery.

## Frontend structure

- `src/pages/` contains the workspace screens.
- `src/components/` contains shared UI and layout components.
- `src/contexts/` manages signed-in account state.
- `src/hooks/useApiState.js` synchronizes user-owned workspace state with the API.
- `src/data.js` retains preview content used when an external job provider is unavailable.
- `backend/src/` contains the Express API, MongoDB models, authentication, and provider integrations.
