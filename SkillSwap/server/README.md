# SkillSwap API starter

This is the shared backend foundation for a future website and mobile app. It adds PostgreSQL-backed accounts, wallets, marketplace offers, time slots, bookings, reviews, notifications, reports, verification requests, moderation queues, and pilot metrics. The HTML frontend uses the API for registration/login, profile edits, offer submission, approved shared offers, shared bookings, and account wallet history. Its built-in sample offers and 100 sample member names remain browser-only demo data.

## Requirements

- Node.js 22 or later
- PostgreSQL 15 or later
- A long, random JWT secret

## Run locally

1. Create a local PostgreSQL database named `skillswap`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, a private `JWT_SECRET` (at least 32 characters), and `WEB_ORIGIN`.
3. Install packages with `npm install`.
4. Apply the starter schema with `npm run db:init`.
5. Start the API with `npm run dev`; it listens on port 4000 by default.
6. Check `GET /api/health`.
7. Serve `../index.html` from `http://localhost:5500` (for example with VS Code Live Server) to use registration and login. The first-time account is created first; the new member then signs in. The allowed origin is configured by `WEB_ORIGIN`.
8. To enable AI Study Buddy, set `OPENAI_API_KEY` in `.env` and choose an available model in `OPENAI_MODEL`. Keep the key only on the server. API usage may be billed separately from a ChatGPT plan.

Never commit `.env`. For a hosted database, use its TLS connection settings and a restricted database account. Give the API database user only the permissions it needs.

## Host shared accounts

The browser-only demo account is local to one browser. Accounts that must work on phones, laptops, or other browsers must be created through the hosted API and stored in PostgreSQL.

1. Create a PostgreSQL database with a persistent managed provider such as Neon. Copy its connection string; keep it private.
2. Connect this repository to Render using the repository-root `render.yaml` Blueprint. Set `DATABASE_URL` to the private PostgreSQL connection string in Render's environment settings. The Blueprint generates `JWT_SECRET`, runs the idempotent schema setup, and exposes `/api/health`.
3. Keep the Render service name `skillswap-api-2601070037` so its URL matches `../api-config.js`. If the hosting provider assigns a different service URL, update that file to `https://<your-api-host>/api` and redeploy the website.
4. Open the deployed website, create an account there, then use the same email and password to sign in on other devices. Accounts previously created in local demo mode are not transferred to the shared database.

The free web-service plan may sleep when idle, so the first request can take longer. Do not use real student data until account recovery, email verification, monitoring, backups, and the safety requirements in “Before a real pilot” are in place.

## First administrator

There is deliberately no public administrator signup route. After registering an owner controlled adult account, promote it manually from a trusted database console:

```sql
UPDATE users SET role = 'admin', status = 'active' WHERE email = 'owner@example.com';
```

Keep administrator access limited and protected by MFA at the identity provider or hosting layer before a pilot.

## API overview

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/users/me`, `PATCH /api/users/me/profile`
- `GET /api/skills`, `POST /api/skills` (offer and first slot), `POST /api/skills/:id/slots`, `GET /api/slots?offerId=...`
- `POST /api/exchanges`, `GET /api/exchanges`, `PATCH /api/exchanges/:id` for skill barter proposals; both skills must be approved and within the same community
- `POST /api/ai/ask` (authenticated, rate limited, requests `store: false`; provider retention terms still apply)
- `POST /api/bookings` (requires `Idempotency-Key`), `GET /api/bookings`, booking cancel and complete actions
- `GET /api/wallet`, `GET /api/ledger`, `POST /api/reviews`
- `GET /api/notifications`, `POST /api/notifications/read`, `POST /api/reports`, `POST /api/verifications`
- Admin only: moderation queues/actions and `GET /api/admin/metrics`

Booking and wallet updates run in database transactions. A partial unique index prevents two active bookings for one slot; idempotency keys protect retries. New accounts receive their 10-credit starter balance and ledger entry through a database trigger. A junior account remains pending and cannot sign in until a trusted review process activates it.

## Before a real pilot

This is a starter, not a launch-ready service. Add verified email and account recovery, guardian consent and review workflows, MFA for staff, automated reminder delivery, backups and restore drills, monitoring, rate limits tuned to usage, privacy and deletion workflows, and a tested age/group policy for the launch region. Configure legal and child-safety requirements with qualified people before admitting minors. The API currently creates in-app notifications; it does not send email, SMS, push notifications, or timed reminders. Profile photos are cropped and resized in the browser before API upload; choose managed private object storage before scaling. Chat, video rooms, mobile clients, skill matching, learning-path completion, and certificate issuance still need product and safety work. Do not connect real student data until those controls and the deployment are reviewed.
