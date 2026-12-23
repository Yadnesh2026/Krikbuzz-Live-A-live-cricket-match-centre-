# Architecture and current status

The browser UI is static HTML/CSS/JS. Express serves the JSON API and Socket.IO broadcasts match updates through the `/ws` transport. The backend is the sole match authority: `apps/api/cricket.js` owns the India/Australia lineups, batter and bowler statistics, delivery validation, score calculation, strike rotation, wickets, bowling restrictions, over changes, innings transitions, and the deterministic shape of each simulated delivery.

The API generates a delivery on a two-second cadence. It writes the delivery (with its sequence and post-delivery snapshot) and the complete match state to MongoDB before publishing the event. MongoDB’s unique `(matchKey, seq)` index prevents duplicate delivery records. On startup, the API restores the saved match state and catches it up from any newer delivery snapshots. Reconnecting Socket.IO clients send their last sequence and receive ordered persisted events after it. The permanent match key is `demo`; sequence numbers continue through the second innings, match cycles, and API restarts.

Each batter retains runs, balls faced, fours, sixes, strike rate, dismissal status, and strike status. Bowlers retain legal balls, overs, runs conceded, wickets, economy, and maidens. Wides and no-balls do not count as legal balls; byes and leg-byes do. The simulator changes bowlers after each completed over, prevents consecutive overs by the same bowler, and caps bowlers at ten overs. Innings end at 50 overs, ten wickets, or when the chase reaches its target.

The web client initially loads the persisted match snapshot, then renders score, overs, run rate, active batters, bowling figures, the recent-delivery timeline, and commentary from backend data and WebSocket updates. No frontend code generates or increments match statistics. Groq is optional and used for periodic commentary, chat moderation, selection of allowlisted Q&A facts, and innings-end highlight phrasing. Q&A answers are composed from server-owned fact strings; unsupported or predictive questions are refused. Each completed innings stores three highlights from its persisted scorecard and deliveries; deterministic facts remain available when Groq is unavailable or returns unsupported numbers.

Authentication uses bcrypt password hashes and signed JWT bearer tokens. Roles are checked server-side; public signup creates fan accounts only. Admin account provisioning is deliberately not exposed through signup.

## Verification and known gaps

`npm test` covers cricket scoring, extras, boundaries, strike rotation, wickets, dismissal credit, bowling changes, innings limits, API authentication, and websocket replay/broadcast. `npm run build:web` verifies the static frontend bundle. Prediction persistence is implemented against MongoDB; automated settlement tests requiring a database are not included. Groq connectivity and production deployment are not verified.
