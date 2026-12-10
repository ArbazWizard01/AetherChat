# AetherChat

AetherChat is a full-stack, real-time chat application designed to match the core features and smooth messaging flow of WhatsApp. It connects users instantly over secure WebSocket lines, tracks online presence, and saves chat history safely in a database.

## 🚀 Features

- **Instant Messaging:** Uses WebSockets to send and receive messages instantly without page reloads.
- **WhatsApp-Style Status Ticks:** Displays a single gray checkmark when a message is sent, two gray checkmarks when delivered to an online user, and two blue checkmarks when the recipient opens the chat.
- **Live Presence Tracking:** Shows real-time "online" or "offline" status indicators next to user profiles and inside active chat headers.
- **Smart History Logs:** Saves all messages to a database so unread text sent while a user is offline is waiting for them the next time they log in.
- **Dynamic Sorting & Unread Badges:** Keeps count of unread messages per thread and automatically moves the most recently active chat to the top of the sidebar list.
- **Smart Date & Time Formatting:** Displays timestamps in a 12-hour AM/PM format, automatically grouping timelines under "Today," "Yesterday," or absolute calendar dates.
- **Auto-Expanding Input Dock:** Features a text input field that automatically grows as you type long messages, matching premium mobile and web chat setups.

## 💻 Tech Stack

- **Frontend:** React, TypeScript, Ant Design, Styled Components, Axios
- **Backend:** Node.js, Express, TypeScript, `ws` (WebSockets), JSON Web Tokens (JWT)
- **Database & ORM:** PostgreSQL, Prisma ORM

## Production deployment

Use Node.js 24.x and the checked-in npm lockfiles. Create two Vercel projects from this repository. Each project's root directory selects its own `vercel.json`.

| Project | Root | Runtime and build | Public endpoints |
| --- | --- | --- | --- |
| Frontend | `client` | Vite, `npm ci`, `npm run build`, output `dist` | `https://aetherchat-amber.vercel.app`, including direct visits to `/chat/:id` and `/profile` |
| Backend | `server` | Other preset, Node.js Functions with Fluid compute, `npm ci`, `npm run build` | `https://aetherchat-backend.vercel.app/api` for HTTP, `/api/server` for WebSocket upgrades, `/health` for liveness |

The backend function entry is `server/api/server.ts`. It exports the HTTP server that owns both Express and the upgrade handler. The backend's `public` directory is intentionally empty. The Node build output contains backend code and belongs outside the static output directory.

### Environment

Set these values in the corresponding project's **Production** environment. Use separate database credentials and explicitly allowed frontend origins for Preview deployments. Rebuild the frontend after changing a Vite variable. Only the two public endpoint URLs belong in the frontend project.

| Project | Variable | Production format |
| --- | --- | --- |
| Client | `VITE_API_URL` | `https://aetherchat-backend.vercel.app/api` |
| Client | `VITE_WS_URL` | `wss://aetherchat-backend.vercel.app/api/server` |
| Server | `FRONTEND_URL` | `https://aetherchat-amber.vercel.app`, or a comma-separated list of exact HTTPS origins |
| Server | `JWT_SECRET` | One high-entropy secret shared by all instances. Generate at least 32 random bytes and store the value as a sensitive environment variable. Rotation requires users to sign in again. |
| Server | `DATABASE_URL` | `postgresql://USER:PASSWORD@ENDPOINT-pooler.REGION.neon.tech/DB?sslmode=verify-full` |
| Server | `DIRECT_URL` or `DATABASE_URL_UNPOOLED` | Direct connection to the **same Neon database and branch**, using its hostname without `-pooler`, with `sslmode=verify-full`. Required when using a pooled runtime URL. Neon on Vercel supplies `DATABASE_URL_UNPOOLED`. Both Prisma migrations and the realtime listener resolve `DIRECT_URL`, then `DATABASE_URL_UNPOOLED`, then `DATABASE_URL`. Leave `DIRECT_URL` unset to use the integration-provided value. |
| Server, optional | `GEMINI_API_KEY`, `GEMINI_MODEL` | Provider API key and a Gemini model ID available to that key. Without a key, bot requests receive an unavailable message and ordinary chat continues. |
| Persistent Node host | `PORT`, `NODE_ENV` | Host-assigned TCP port and `production`. Local port defaults to `8080`. Vercel owns the listener. |

Use the connection details from Neon, including URL-encoded credentials. Prisma uses one adapter per process with a maximum of four pooled connections. Each instance serving sockets also uses one direct connection for PostgreSQL `LISTEN`, which requires a session-bound connection. Size the number of active instances against the database connection budget. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling) and [Prisma 7 connection pools](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool)

### Database release

1. Create a backup or a Neon branch of the target before applying migrations. Use the branch's URLs for a rehearsal. From `server/`, run `npm ci`, `npx prisma validate` and `npx prisma migrate status`. The install runs `prisma generate`; it can also be rerun explicitly.
2. Check which historical schema is present. The published `20260622111651_whatsapp_model` migration removes the original message room and username columns. If only the first migration is applied and the original Message table contains rows, stop before deployment and map those legacy rooms and senders to conversations and users on the branch. Replaying that historical migration directly cannot migrate those rows.
3. If the target previously used `prisma db push` or was provisioned manually, compare its actual tables, enum types, columns, indexes and foreign keys to each migration boundary. A database already matching the original app schema can baseline through `20261210000000_chat_schema` after verification. Mark **only** verified, already-present migrations with `npx prisma migrate resolve --applied <migration_directory_name>`. A partial match needs a reviewed reconciliation on the branch first. Migration status alone cannot detect schema drift.
4. For an empty database or a verified matching migration history, run the following from `server/` against the rehearsal branch, then repeat on the target for the release. Keep migration deployment separate from builds so preview builds cannot migrate production.

```sh
npx prisma migrate deploy
npx prisma migrate status
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
npm run build
```

A clean diff exits with code 0. The chat schema migration preserves existing IDs and gives pre-authentication users a unique reserved address and an unusable password marker. Provision a verified email and bcrypt hash through your account-recovery process before enabling login for such a user. Later migrations add expiring socket sessions, persistent message actions and individual read positions. For pre-existing memberships, historical shared read status remains the fallback until the member opens the room.

### Runtime and verification

Deploy the backend after the migrations, then deploy the frontend with its production variables. A GET to `/health` returns `{"status":"ok"}` and checks process liveness. Use authenticated calls and two browser sessions to verify database access and realtime delivery on the deployed domains.

Vercel supports Node.js WebSockets on Fluid compute. A socket belongs to a single instance and closes when the function reaches its duration limit. AetherChat publishes small notifications through PostgreSQL and reads message content and authorized recipients from the database. The client reconnects with backoff, rejoins its conversation and reloads history. Presence uses a lease per socket with a 30-second heartbeat and 90-second expiry. A remaining instance or the next connection cleans up stale leases after an instance failure. Group status ticks represent delivery or reading by at least one peer. Group unread counts use each member's read position. [Vercel WebSockets](https://vercel.com/docs/functions/websockets) and [Express on Vercel](https://vercel.com/docs/frameworks/backend/express)

The same backend can run on a persistent Node host. From `server/`, run `npm ci`, `npm run build` and `npm start`. Terminate TLS at a proxy that forwards WebSocket upgrades, set `FRONTEND_URL`, and point both frontend URL variables at that host. No additional messaging service is required.

For local development, copy each package's `.env.example` to `.env`, fill in the backend values, deploy migrations to your development database and run `npm run dev` in each package. The development frontend origin defaults to `http://localhost:5173`. Local PostgreSQL can use the same direct URL for both database variables.

From `client/`, run `npm run build` and `npm test`. From `server/`, run `npm run build`, then set `TEST_DATABASE_URL` to a **disposable, migrated** PostgreSQL database and run `npm test`. If the test URL is pooled, also set `TEST_DIRECT_URL`. The integration test creates synthetic accounts and conversations, starts independent backend processes, and disables external AI calls. It skips explicitly when a test database has not been supplied.


### Workspace verification and remaining limits

Both locked installs and production builds passed. Client endpoint tests passed. The backend integration test passed against a disposable PostgreSQL 18 cluster with separate Node processes, covering registration, login, contacts, direct and group messaging, cross-instance presence and receipts, typing, reconnect, history pagination, pins, reactions and missing AI configuration. All six migrations applied to a fresh database with zero schema drift. An upgrade fixture retained its legacy user and message. Startup rejected a missing JWT secret.

Browser-control services were unavailable, so interactive browser rendering and automatic browser reconnect have not been verified. Live Vercel deployment, Neon connectivity/TLS and a real Gemini response remain unverified. The frontend build reports a roughly 1.29 MB JavaScript chunk. ESLint still reports existing typing, Hooks and Fast Refresh issues, although TypeScript builds pass.

PostgreSQL notifications are transient. After a listener failure the server closes its sockets so clients reload persisted history. A disconnect during message submission can leave delivery uncertain until history reloads. The client does not automatically retry submissions. AI responses now use an awaited HTTP request with durable claims; see the reliability update below. Database connection limits and concurrent-load behavior require deployment testing before broad release.

Changes cover client configuration, auth/socket contexts, chat/sidebar and API-calling components, SPA configuration and endpoint tests. Backend changes cover startup, configuration, controllers, authentication, PostgreSQL coordination, message formatting, optional AI, Prisma schema/configuration, four new migrations, Vercel entrypoint and integration tests. Both environment examples contain placeholders and local defaults. The ignored local client production URL file was updated to the supplied Vercel backend.


### Contact notifications, emoji input and AetherBot

Friend requests now publish FRIEND_REQUEST_RECEIVED, FRIEND_REQUEST_ACCEPTED and FRIEND_REQUEST_REJECTED through PostgreSQL NOTIFY. Events target both users by authenticated user ID, including users without a shared conversation. Pending lists and bell counts refresh on events and reconnect. Request creation serializes each user pair to prevent simultaneous reciprocal requests. Cancellation uses the rejection event.

The composer uses emoji-picker-react with search, recent choices, Unicode categories, skin tones and automatic system theme. Its smileys/people category includes people and body emojis. Selection inserts at the saved textarea selection and preserves mentions and typing notifications.

If GEMINI_API_KEY is missing from the backend deployment, configure it as follows. In Vercel, open the aetherchat-backend project, Settings, Environment Variables. Add GEMINI_API_KEY as a sensitive Production variable using your Gemini key. Optionally set GEMINI_MODEL to gemini-3.6-flash, then redeploy the backend. Keep these variables exclusively in the backend project. The existing model is listed by Google as stable. [Google models](https://aistudio.google.com/docs/models)

Bot system instructions now support casual English, Hindi and Hinglish, harmless profanity and lighthearted banter with provider safeguards. Requests previously had a 20-second SDK timeout; see the reliability update below for the current bounded policy. Diagnostic logs contain error status/model/category without prompts or keys. Missing configuration, rate limits and provider errors produce user-facing fallback responses. Bot messages are persisted and distributed through PostgreSQL notifications.

Verified locally with two backend processes against an isolated PostgreSQL database, including request arrival, acceptance, reciprocal duplicate rejection, messaging, reconnect, receipts, pins and reactions. Browser-based emoji interaction, mobile layout and real Gemini tone/output still require verification. Vercel needs the API key and a backend redeployment. Those earlier contact/emoji changes required no migration. The reliability update below adds a migration.

## Reliability, themes and branding ? 11 December 2026

The supplied 504 log comes from the Gemini SDK catch, not an Express timeout response. It establishes a failed upstream request, but the old combined error category and missing timing cannot distinguish Google's deadline from the SDK's client deadline. Verified code-level risks were a 20-second SDK timeout, implicit SDK retries, previous error replies included in context, and generation launched as an untracked promise from a WebSocket handler. Live production traces were not accessed.

Google still lists gemini-3.6-flash as supported for production. It remains configurable through GEMINI_MODEL. This update uses low thinking effort for Gemini 3, at most 1,024 output tokens, 4,000 characters of current prompt, and 10,000 characters of same-conversation history (1,500 per previous message). System events, the current trigger and known bot error replies are excluded from history. Long pasted documents can be truncated.
Sources: [Google model](https://aistudio.google.com/docs/models/gemini-3.6-flash), [Google errors](https://aistudio.google.com/docs/api-errors), [Vercel WebSockets](https://vercel.com/docs/functions/websockets).

### AI lifecycle

Human messages still persist and fan out through PostgreSQL LISTEN/NOTIFY first. NEW_MESSAGE adds requestsBot for bot direct messages, mentions and replies. The sender initiates POST /api/messages/:messageId/ai; this authenticated endpoint checks ownership/membership/eligibility and awaits inference and persistence before responding. It no longer depends on an open WebSocket for generation. AI failures do not roll back human messages.

AiRequest stores one claim per source message. A short PostgreSQL advisory transaction serializes admission per user across instances, allowing six requests per rolling minute. No transaction stays open during inference. Duplicate requests are ignored, and claim tokens fence expired workers from writing after another worker takes over. Reply persistence and claim completion commit atomically. Message.clientMsgId deduplicates repeated human submissions per user.

At most three attempts run, each at most 25 seconds, within a 70-second overall budget from HTTP entry. SDK retries are explicitly disabled. Exponential backoff with jitter respects Retry-After seconds/dates and skips retries that cannot fit. 408/429/500/502/503/504 and network errors are retryable; authentication, authorization, missing models and other client errors are not. Structured logs contain correlation ID, model, attempt, elapsed duration, status and category, never keys, tokens or chat content.

Vercel maxDuration is explicitly 90 seconds, reserving 20 seconds after the AI budget for database finalization. Keep Fluid Compute/WebSocket support enabled. Sockets also inherit this duration and reconnect through existing backoff.

GET /api/ai/pending recovers up to 20 recent owned unfinished requests on reconnect/tab visibility. Recovery covers five minutes; claims expire after 85 seconds. No polling or paid queue was added. If all sender tabs close before initiating HTTP, generation waits for reconnection within that window. A crash after Google processed a request but before persistence may require another inference; exactly-once provider billing cannot be guaranteed. Completed failure replies are not silently regenerated; send a new message to retry.

### UI implementation

Light/Dark/System is persisted as aether-theme. The head script applies the initial preference before React paints; ThemeProvider tracks OS and cross-tab changes and supplies Ant Design tokens, including static notices/modals. Shared CSS variables cover styled components. Landing layout/animations remain, with a light palette counterpart and theme-aware thin scrollbars. The emoji picker follows the app theme.

Chat/profile screens alone lock document scrolling. VisualViewport updates visible height/offset, flex children can shrink, and headers/composers remain fixed within their container. Safe-area spacing and 16px mobile inputs address keyboard sizing. Incoming messages auto-scroll only when near the timeline bottom. Landing-page scrolling stays native.

BrandLogo/BotAvatar use shared local SVG assets across landing, auth, sidebar, chat, profile and drawers. AetherBot displays AI Assistant rather than human online/offline state, plus an active generation indicator. SVG favicon and 180/192/512px PNG icons are included. No PWA manifest/service worker existed; this does not add offline or installable PWA functionality.

### Environment and deployment

No new environment variables, secrets, dependencies or provider changes. Preserve GEMINI_API_KEY on the backend; optional GEMINI_MODEL defaults to gemini-3.6-flash. Preserve JWT_SECRET, FRONTEND_URL and DATABASE_URL. Direct connection precedence stays DIRECT_URL, DATABASE_URL_UNPOOLED, DATABASE_URL. Neon connection URLs are normalized to sslmode=verify-full and the conflicting uselibpqcompat switch is removed. Local non-Neon URLs remain unchanged. No actual .env or production settings were edited.

Review migration 20261211000000_ai_request_claims: it adds a nullable message deduplication key/index and AiRequest table without dropping/resetting existing records. Rehearse on a disposable Neon branch or local database first. From server/, with the intended connection configured securely:

```sh
npm ci
npx prisma generate
npx prisma migrate status
npx prisma migrate deploy
npx prisma migrate status
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
npm run build
```

Apply the migration before releasing the backend. Release both frontend and backend after review and refresh existing tabs: old clients do not initiate the new AI endpoint. Keep maxDuration at least 90 seconds. No production migration, deployment, commit or push was performed.

For local integration tests, configure TEST_DATABASE_URL to a migrated disposable PostgreSQL database (TEST_DIRECT_URL if separate), then run npm test in server/. The harness disables production dotenv loading and mocks Google in failure tests. Run npm test and npm run build in client/. Interactive testing must also use local API/WebSocket URLs and a disposable backend database.

### Verification

- Frontend production build/TypeScript passed; eight endpoint/theme-bootstrap tests passed.
- Backend production build/TypeScript passed; six tests passed, none skipped.
- Two local backend instances verified registration/login, contacts, direct/group messaging, typing, presence, receipts, reconnects and persisted message actions/history.
- Mock Gemini coverage: direct replies, group mentions, duplicate submissions/requests, simultaneous accounts, 504 retry, network retry, 403 handling, quota Retry-After, bounded timeout and shared admission limit.
- New migration applied only to a disposable local database. Migration status was current and schema diff empty.
- Theme bootstrap tests cover explicit/system preferences, invalid values and disabled storage. Runtime UI persistence/system changes still need browser verification.
- Browser/native control services were unavailable. Login/logout UI, actual mobile keyboard, Android Chrome/iOS Safari, installed mode, theme contrast, emoji interaction, landing animations and header/composer positioning are NOT visually/device verified.
- No live Gemini request was made. Production model latency/output, provider availability and live Neon TLS remain release checks.
- Existing emoji-picker annotation warnings and a large frontend bundle remain.
