# Krikbuzz Live architecture

## System diagram

```mermaid
flowchart LR
  Fan[Fan browser]
  Web[Static web app<br/>Vercel]
  API[Express API<br/>Render]
  DB[(MongoDB)]
  Redis[(Redis<br/>optional)]
  Groq[Groq API<br/>optional]
  Push[Web Push service<br/>optional]

  Fan --> Web
  Fan <-->|REST and Socket.IO /ws| API
  API <-->|match state and persisted events| DB
  API <-->|adapter, lease and state snapshots| Redis
  API -->|grounded prompts| Groq
  API -->|selected notifications| Push
  Push --> Fan
```

The browser is a static HTML/CSS/JavaScript client. It talks to the API over HTTP for snapshots and actions, and through the Socket.IO `/ws` path for live delivery, replay and community updates. Optional services are only used when their server-side configuration is present.

## Data model

Collections are defined in `apps/api/models.js`. Records associate to a match using `matchKey`; most user activity stores `userId` as a string rather than a MongoDB-enforced foreign key.

| Collection | Purpose and key constraints |
|---|---|
| `User` | Fan/admin account; unique normalized email, bcrypt password hash, server-enforced role. |
| `Match` | Current persisted simulator snapshot and match state; unique `matchKey` (the built-in match is `demo`). |
| `Delivery` | Immutable sequenced ball record and post-delivery snapshot; unique `(matchKey, seq)` enables ordered replay. |
| `Prediction` | Authenticated per-over bucket prediction and settlement points; unique `(matchKey, userId, innings, over)`. |
| `PollVote` | Per-over poll choice and settled result; one vote per user, match cycle, innings and over. |
| `ChatMessage` | Moderated fan chat history. |
| `Commentary` | Commentary associated with a delivery sequence. |
| `InningsSummary` | Three persisted highlights per match cycle and innings, marked as AI-generated or fallback. |
| `PlayerOfMatchVote` | One changeable player vote per user and match cycle. |
| `MatchWinnerVote` | One changeable team prediction per user and match cycle. |
| `PushSubscription` | Browser endpoint, encrypted push keys and selected event types for an authenticated user. |

The browser UI is static HTML/CSS/JS. Express serves the JSON API and Socket.IO broadcasts match updates through the `/ws` transport. The backend is the sole match authority: `apps/api/cricket.js` owns the India/Australia lineups, batter and bowler statistics, delivery validation, score calculation, strike rotation, wickets, bowling restrictions, over changes, innings transitions, and the deterministic shape of each simulated delivery.

The API generates a delivery every three seconds. It writes the delivery (with its sequence and post-delivery snapshot) and the complete match state to MongoDB before publishing the event. MongoDB’s unique `(matchKey, seq)` index prevents duplicate delivery records. On startup, the API restores the saved match state and catches it up from any newer delivery snapshots. Reconnecting Socket.IO clients send their last sequence and receive ordered persisted events after it. The permanent match key is `demo`; sequence numbers continue through the second innings, match cycles, and API restarts.

Each batter retains runs, balls faced, fours, sixes, strike rate, dismissal status, and strike status. Bowlers retain legal balls, overs, runs conceded, wickets, economy, and maidens. Wides and no-balls do not count as legal balls; byes and leg-byes do. The simulator changes bowlers after each completed over, prevents consecutive overs by the same bowler, and caps bowlers at ten overs. Innings end at 50 overs, ten wickets, or when the chase reaches its target.

The web client initially loads the persisted match snapshot, then renders score, overs, run rate, active batters, bowling figures, the recent-delivery timeline, and commentary from backend data and WebSocket updates. No frontend code generates or increments match statistics. Every delivery is broadcast immediately with one concise, data-grounded commentary line; optional Groq rewriting runs asynchronously, is validated against that delivery's recorded facts, and replaces the fallback only when valid. Groq is also used for chat moderation, selection of allowlisted Q&A facts, and innings-end highlight phrasing. Q&A answers are composed from server-owned fact strings; unsupported or predictive questions are refused. Each completed innings stores three highlights from its persisted scorecard and deliveries; deterministic facts remain available when Groq is unavailable or returns unsupported numbers.

The Match Intelligence Centre uses the current backend snapshot and MongoDB delivery records to calculate a bounded pressure heuristic, recent-over momentum, current batter/bowler matchup figures, and rule-based recommendations. Field presets only update the illustrative frontend field. What-if requests calculate a copied hypothetical scoreline and pressure index without entering the delivery queue or writing match state. Groq analysis is optional and isolated from these deterministic insights.

Signed-in fans can opt into push alerts for wickets, boundaries, and first-innings breaks; existing subscriptions default to wicket alerts. The browser stores event preferences with the VAPID-backed Push API subscription in MongoDB, and the API sends only selected event types and removes expired subscriptions. During the second-innings chase, each public match snapshot includes a bounded win-probability estimate derived from chase state and scoring rate; it is labeled as an estimate in the UI, not an official forecast. Signed-in fans can vote for one Player of the Match per match cycle and change that vote until the match ends; aggregate updates are broadcast over Socket.IO. Configure the complete VAPID key pair and subject to enable push. With `REDIS_URL` configured, each API instance joins the Socket.IO Redis adapter and competes for a Redis lease; only the lease owner runs the simulator. The leader publishes persisted state snapshots to Redis so follower APIs use current match state. If the leader exits, the lease expires and a follower restores the latest MongoDB state before taking over.

Authentication uses bcrypt password hashes and signed JWT bearer tokens. Roles are checked server-side; public signup creates fan accounts only. Admin account provisioning is deliberately not exposed through signup. Chat rate limits use Upstash REST when its URL and token are configured, and otherwise fall back to per-process memory; Upstash REST credentials do not replace the TLS `REDIS_URL` required by the Socket.IO adapter and simulator lease.

## Trade-offs

- The simulator and sample fixtures make the experience self-contained and deterministic, but they are not a licensed real-world live-score or fixture feed.
- Persisting each delivery before broadcasting makes replay reliable across reconnects and restarts, at the cost of requiring MongoDB for durable state and some fan features.
- Deterministic cricket scoring, pressure, matchup and what-if calculations are preferred for correctness; optional Groq features add natural-language interaction but are validated and never own the score state.
- Redis coordination is optional to keep single-instance setup simple. Multiple API instances must share Redis and MongoDB; horizontal scaling without Redis is unsupported.
- Upstash REST credentials share chat rate limits only; they do not replace the Redis connection used for simulator leadership and Socket.IO fan-out.

## Verification and known gaps

`npm test` covers cricket scoring, extras, boundaries, strike rotation, wickets, dismissal credit, bowling changes, innings limits, chase-probability boundaries, API authentication, simulator lease ownership, push preference validation, and websocket replay/broadcast. `npm run build:web` verifies the static frontend bundle. Prediction, Player of the Match voting, and push preference persistence require MongoDB; Redis-backed multi-instance delivery still needs verification with a configured Redis service. Automated settlement and external push delivery tests are not included.

An anonymous HTTP request to the deployed frontend and its JavaScript/CSS assets returned HTTP 200; `/api/health` and `/api/ready` also returned HTTP 200, with MongoDB connected at the time checked. The local suite includes a 50-socket delivery/reconnect test, but production 50-client latency has not been measured. Groq provider connectivity and quota availability, external push delivery, and Redis multi-instance behavior remain environment-dependent and are not proven by the local test suite.
