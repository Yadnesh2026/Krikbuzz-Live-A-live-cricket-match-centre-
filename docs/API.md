# API contract

Browser API calls default to `http://127.0.0.1:4000` on local development. Open the web app at `http://localhost:3001` as usual.

| Method | Path | Body / response |
|---|---|---|
| GET | `/api/health` | `{status:"ok"}` |
| GET | `/api/ready` | `{status:"ready",database:"connected"}` when MongoDB is ready; otherwise HTTP 503 |
| POST | `/api/auth/signup` | `{email,password,name}` → `{token,user}` |
| POST | `/api/auth/login` | `{email,password}` → `{token,user}` |
| GET | `/api/matches` | match array |
| GET | `/api/matches/:id/balls?since=seq` | `{balls:[...]}` in sequence order |
| GET | `/api/matches/:id/innings-summary` | `{summaries:[...]}` with the latest persisted three-highlight innings summaries |
| WS | `/ws?matchId=id&since=seq` | Socket.IO `message` events containing `type:"ball"` and increasing `seq` |
| POST | `/api/matches/:id/predictions` | bearer auth, `{innings,over,bucket}` |
| GET | `/api/matches/:id/leaderboard` | leaderboard array |
| POST | `/api/matches/:id/chat` | bearer auth, `{text}` |
| POST | `/api/matches/:id/ask` | `{question}` → `{answer}` |
| POST | `/api/matches/:id/simulate` | admin bearer auth |
| GET | `/api/push/vapid-public-key` | `{publicKey}` when VAPID is configured; otherwise HTTP 503 |
| POST | `/api/push/subscribe` | bearer auth, browser `PushSubscription` JSON → `{ok:true}` |
| POST | `/api/push/unsubscribe` | bearer auth, `{endpoint}` → `{ok:true}` |

## Authentication

Signup creates fan accounts only; it never grants administrator privileges. Sign-in and signup require a connected MongoDB database. Passwords must contain at least 8 characters and at most 72 UTF-8 bytes, and are hashed with bcrypt before storage.

Tokens use HS256 with issuer `krikbuzz-api`, audience `krikbuzz-web`, and a one-hour expiry. Send them as `Authorization: Bearer <token>`. Invalid or expired tokens receive `401`; authentication routes are rate-limited to 10 attempts per IP per 15 minutes. A trusted operator must promote admins directly in MongoDB.

Set `JWT_SECRET` to a unique random value of at least 32 bytes before starting the API. Generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"`. Authenticated signup/login requires MongoDB to be connected.

## Web Push

Web Push is optional. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` together on the API; partial configuration prevents startup. Generate the key pair with `npx web-push generate-vapid-keys` and use a contact URI such as `mailto:you@example.com` as the subject. The public-key endpoint is safe to expose to the browser; never expose the private key.

Signed-in fans can opt in from the home page. The browser requests notification permission, creates a service-worker subscription, and posts it to the API. Subscriptions are stored in MongoDB and associated with the signed-in fan. On wickets, the API sends a push notification to saved subscriptions and removes endpoints rejected as expired by the push service. Push requires HTTPS in deployed environments (localhost is accepted by browsers for local development), a working MongoDB connection, and VAPID configuration.

## Grounded match Q&A

Q&A builds an allowlist of facts from the current scorecard and persisted deliveries. Groq may select only IDs from that allowlist; the API constructs the final answer from server-owned fact strings, so the model cannot add factual prose. Unsupported questions, predictions, and missing data receive a clear refusal. Groq quota exhaustion uses the same grounded answer path.

## Predictions and chat

Predictions are accepted only before the first delivery of the selected current over. A request racing a delivery is serialized with the ball queue, and a started over returns HTTP 409. One prediction per user, match, innings, and over is enforced by the MongoDB unique index. Settled results award 10 points for an exact bucket, 3 for an adjacent bucket, and 0 otherwise; settlement uses a conditional update so a prediction is scored once.

When an innings finishes, the API asynchronously creates and stores exactly three highlights from its persisted delivery and scorecard data. Groq may rewrite those verified facts when available; number validation rejects unsupported stats and the deterministic match-data summary remains available as a fallback. The live ball response does not wait for summary generation. Completed summaries are sent as Socket.IO `message` events with `type: "innings-summary"` and can be retrieved after reconnect from the endpoint above.

Authenticated chat is limited to five attempts per user in each rolling ten-second window (HTTP 429 with `Retry-After`). Configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to share this limit across API instances; otherwise the limit is held in process memory. If Upstash is configured but unavailable, chat sends return HTTP 503 rather than bypassing the limit. Messages blocked by moderation return HTTP 422. If Groq moderation is unavailable or rate-limited, deterministic local checks continue to reject common profanity, threats, harassment, and sexual solicitation while allowing ordinary cricket chat.

The simulator emits a ball every three seconds. For multiple API instances, configure the same `REDIS_URL` and `MONGODB_URL` on each instance. The Socket.IO Redis adapter fans out events; a Redis lease elects one simulator leader, and that leader publishes state snapshots so follower instances stay current. If the leader exits, another instance takes over after the lease expires. Without `REDIS_URL`, each API process assumes it is the only simulator and must not be horizontally scaled. MongoDB, Redis, Groq, VAPID delivery, and production CORS/API-origin settings still need verification against the actual deployment; the automated local suite does not provision those external services.
