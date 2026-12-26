# API contract

Browser API calls default to `http://127.0.0.1:4000` on local development. Open the web app at `http://localhost:3001` as usual.

The required project contract keeps these route paths, methods, query names and payload field names unchanged: `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/matches/:id/balls?since=<seq>`, `/ws?matchId=<id>&since=<seq>`, `POST /api/matches/:id/predictions`, `GET /api/matches/:id/leaderboard`, `POST /api/matches/:id/chat`, `POST /api/matches/:id/ask`, and `POST /api/matches/:id/simulate`.

| Method | Path | Body / response |
|---|---|---|
| GET | `/api/fixtures` | `{fixtures,source,sourceConfigured,sample,updatedAt,stale,error}`; fixtures are labeled sample data |
| GET | `/api/fixtures/:id` | A sample fixture or HTTP 404 |
| GET | `/api/health` | `{status:"ok"}` |
| GET | `/api/ready` | `{status:"ready",database:"connected"}` when MongoDB is ready; otherwise HTTP 503 |
| POST | `/api/auth/signup` | `{email,password,name}` → `{token,user}` |
| POST | `/api/auth/register` | Compatibility alias for signup with the same body and response |
| POST | `/api/auth/login` | `{email,password}` → `{token,user}` |
| GET | `/api/auth/me` | bearer auth → `{user}` |
| GET | `/api/matches` | match array |
| GET | `/api/matches/:id` | live match snapshot with batting and bowling scorecard figures, extras, and yet-to-bat players |
| GET | `/api/matches/:id/balls?since=<seq>` | `{balls:[...]}` in sequence order, after the supplied sequence |
| GET | `/api/commentary` | Recent persisted commentary |
| GET | `/api/matches/:id/chat` | Recent persisted chat messages |
| POST | `/api/matches/:id/chat` | bearer auth, `{text}` |
| POST | `/api/matches/:id/ask` | `{question}` → `{answer}` |
| GET | `/api/matches/:id/predictions` | bearer auth → current match-cycle predictions |
| POST | `/api/matches/:id/predictions` | bearer auth, `{innings,over,bucket}` |
| GET | `/api/matches/:id/poll` | bearer auth → current over poll and results |
| POST | `/api/matches/:id/poll/vote` | bearer auth, `{option}` |
| GET | `/api/matches/:id/leaderboard` | leaderboard array |
| GET | `/api/matches/:id/tactical-context` | live backend context for Tactical Room |
| POST | `/api/matches/:id/tactical-scenario` | `{runsAdded,wicketsLost}` → hypothetical next-over result; no match writes |
| POST | `/api/matches/:id/tactical-analysis` | `{question,history?}` → Groq tactical analysis; HTTP 429 when rate-limited or its quota is exhausted |
| GET | `/api/matches/:id/innings-summary` | `{summaries:[...]}` with the latest persisted three-highlight innings summaries |
| POST | `/api/matches/:id/simulate` | admin bearer auth |
| GET | `/api/matches/:id/player-of-match` | public vote totals and roster; optional bearer auth adds `myVote` |
| POST | `/api/matches/:id/player-of-match/vote` | bearer auth, `{playerId}`; one changeable vote per fan and match cycle |
| GET | `/api/matches/:id/match-winner` | public winner prediction totals; optional bearer auth adds `myVote` |
| POST | `/api/matches/:id/match-winner/vote` | bearer auth, `{team}`; one changeable prediction per fan and match cycle |
| GET | `/api/push/vapid-public-key` | `{publicKey}` when VAPID is configured; otherwise HTTP 503 |
| POST | `/api/push/subscribe` | bearer auth, browser `PushSubscription` JSON and optional `eventTypes` → `{ok:true}` |
| GET | `/api/push/preferences?endpoint=...` | bearer auth → `{subscribed,eventTypes}` |
| POST | `/api/push/preferences` | bearer auth, `{endpoint,eventTypes}` → `{ok:true,eventTypes}` |
| POST | `/api/push/unsubscribe` | bearer auth, `{endpoint}` → `{ok:true}` |
| POST | `/api/test/emit` | Test-only; exists only when `NODE_ENV=test` |

WebSocket path: `/ws?matchId=<id>&since=<seq>`. Each delivery is a JSON `message` with `type: "ball"` and increasing `seq`. Reconnecting clients provide their last `seq`; persisted missed deliveries are replayed in order before live events.

## Authentication

Signup creates fan accounts only; it never grants administrator privileges. Sign-in and signup require a connected MongoDB database. Passwords must contain at least 8 characters and at most 72 UTF-8 bytes, and are hashed with bcrypt before storage.

Tokens use HS256 with issuer `krikbuzz-api`, audience `krikbuzz-web`, and a one-hour expiry. Send them as `Authorization: Bearer <token>`. Invalid or expired tokens receive `401`; authentication routes are rate-limited to 10 attempts per IP per 15 minutes. A trusted operator must promote admins directly in MongoDB.

Set `JWT_SECRET` to a unique random value of at least 32 bytes before starting the API. Generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"`. Authenticated signup/login requires MongoDB to be connected.

## Web Push

Web Push is optional. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` together on the API; partial configuration prevents startup. Generate the key pair with `npx web-push generate-vapid-keys` and use a contact URI such as `mailto:you@example.com` as the subject. The public-key endpoint is safe to expose to the browser; never expose the private key.

Signed-in fans can opt in from the home page and select wickets, boundaries (fours and sixes), and first-innings breaks. Existing subscriptions default to wicket alerts. Preferences are saved with the MongoDB subscription and applied to server push and hidden-tab notifications. Expired endpoints are removed when rejected by the push service. Push requires HTTPS in deployed environments (localhost is accepted by browsers for local development), a working MongoDB connection, and VAPID configuration.

## Player of the Match and chase estimate

The public Player of the Match endpoint returns the 22 match players, vote totals, total votes, the current match cycle, and whether voting is open. A signed-in fan can vote once per match cycle and change their selection until the match is complete. Vote changes and aggregates are broadcast through Socket.IO. MongoDB is required for reading and saving votes.

The match winner endpoint returns vote totals for both teams in the current match cycle. Signed-in fans can choose a team and change their prediction until the match ends; updates are broadcast through Socket.IO. MongoDB is required to read and save predictions.

Match snapshots include `winProbability` only during the second-innings chase. This is a bounded estimate derived from runs required, balls and wickets remaining, and current scoring rate; it is not an official forecast or a betting prediction.

## Grounded match Q&A

Q&A builds an allowlist of facts from the current scorecard and persisted deliveries. Groq may select only IDs from that allowlist; the API constructs the final answer from server-owned fact strings, so the model cannot add factual prose. Unsupported questions, predictions, and missing data receive a clear refusal. Groq quota exhaustion uses the same grounded answer path.

## Tactical Room Groq key

Set `GROQ_TACTICAL_API_KEY` on the API server to use a dedicated key for Tactical Room analysis. Other Groq features continue using `GROQ_API_KEY`. If the tactical key is unset, Tactical Room falls back to the shared key. Both keys remain server-side. A separate key only gives separate capacity when Groq assigns it a separate quota; keys under the same organization or project may share rate limits. When the shared key reaches its quota, the Tactical Room response explains how to configure a dedicated key.

The Tactical Room context endpoint returns deterministic pressure, recent-over momentum, current batter-versus-bowler figures from stored deliveries, field presets, and rule-based recommendations. The pressure index is a heuristic, not a win probability. The scenario endpoint reads the current context and returns a hypothetical aggregate over only; it does not call the delivery simulator or write to MongoDB.

## Predictions and chat

Predictions are accepted only before the first delivery of the selected current over. A request racing a delivery is serialized with the ball queue, and a started over returns HTTP 409. One prediction per user, match, innings, and over is enforced by the MongoDB unique index. Settled results award 10 points for an exact bucket, 3 for an adjacent bucket, and 0 otherwise; settlement uses a conditional update so a prediction is scored once.

When an innings finishes, the API asynchronously creates and stores exactly three highlights from its persisted delivery and scorecard data. Groq may rewrite those verified facts when available; number validation rejects unsupported stats and the deterministic match-data summary remains available as a fallback. The live ball response does not wait for summary generation. Completed summaries are sent as Socket.IO `message` events with `type: "innings-summary"` and can be retrieved after reconnect from the endpoint above.

Authenticated chat is limited to five attempts per user in each rolling ten-second window (HTTP 429 with `Retry-After`). Configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to share this limit across API instances; otherwise the limit is held in process memory. If Upstash is configured but unavailable, chat sends return HTTP 503 rather than bypassing the limit. Messages blocked by moderation return HTTP 422. If Groq moderation is unavailable or rate-limited, deterministic local checks continue to reject common profanity, threats, harassment, and sexual solicitation while allowing ordinary cricket chat.

The simulator emits a ball every three seconds. For multiple API instances, configure the same `REDIS_URL` and `MONGODB_URL` on each instance. The Socket.IO Redis adapter fans out events; a Redis lease elects one simulator leader, and that leader publishes state snapshots so follower instances stay current. If the leader exits, another instance takes over after the lease expires. Without `REDIS_URL`, each API process assumes it is the only simulator and must not be horizontally scaled. MongoDB, Redis, Groq, VAPID delivery, and production CORS/API-origin settings still need verification against the actual deployment; the automated local suite does not provision those external services.
