# 🏏 Krikbuzz Live – AI-Powered Live Cricket Match Centre

**Every Ball. Every Moment. Every Fan.**

Krikbuzz Live is a real-time cricket match centre built to deliver an interactive cricket experience with live score updates, ball-by-ball commentary, AI-powered insights, fan conversations and over predictions.

The platform combines a backend-driven cricket simulator, WebSocket communication, MongoDB persistence and optional Groq AI features to create an always-live cricket experience.

---

## 🚀 Key Features

### 🏏 Live Cricket Match Centre
- Always-live simulated cricket match.
- Automatic ball generation at least every 3 seconds.
- Real-time scoreboard updates.
- Dynamic batsman and bowler statistics.
- Ball-by-ball delivery timeline.
- Accurate cricket scoring, wickets and extras.
- Live innings and match information.

### ⚡ Real-Time Communication
- Socket.IO-powered live updates.
- Real-time delivery broadcasting.
- Sequence-based ball tracking.
- Missed-ball replay after reconnection.
- Support for multiple connected fans.
- Optional Redis adapter for Socket.IO fan-out across API instances.

### 🤖 Groq AI Integration
- AI-generated ball-by-ball cricket commentary.
- Intelligent Ask the Match assistant.
- Context-aware answers using stored match statistics.
- AI-powered fan chat moderation.
- Protection against abusive messages and unsupported statistical claims.
- Grounded fallback behavior when Groq is unavailable.

### 🧠 Match Intelligence Centre
- Live 0–100 pressure heuristic, momentum by recent over, and batter-versus-bowler figures from stored deliveries.
- Attacking, balanced and defensive field presets that update the interactive field.
- Rule-based tactical recommendations using the current score, wickets, rates and recorded overs.
- A what-if next-over simulator that never writes to or changes the live match.
- Pressure and field suggestions are heuristics, not win probabilities or verified live field tracking.

### 🎯 Over Predictions
- Predict the runs scored in the next over.
- Prediction buckets: 0–5, 6–10 and 11+.
- Automatic prediction locking.
- Prediction settlement and scoring.
- Live leaderboard and prediction history.

### 💬 Fan Community
- Real-time fan chat.
- AI-powered message moderation.
- Ask the Match assistant.
- Interactive cricket discussions.

### 🏆 Leaderboard
- Competitive fan rankings.
- Prediction points.
- Correct prediction tracking.
- User performance statistics.

---

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | HTML, Vite, JavaScript, CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Real-time | Socket.IO, WebSockets |
| AI | Groq API (optional) |
| Authentication | JWT |
| Push notifications | Web Push, VAPID |
| Version Control | Git, GitHub |
| Testing | Node.js Test Runner |

---

## 📁 Project Structure

```text
Krikbuzz/
│
├── apps/
│   ├── api/
│   │   ├── server.js
│   │   ├── models.js
│   │   └── *.test.js
│   │
│   └── web/
│       ├── app.js
│       ├── index.html
│       ├── style.css
│       └── public/
│
├── docs/
├── .github/
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
└── .env.example
```

---

## ⚙️ Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/Yadnesh2026/Krikbuzz-Live-A-live-cricket-match-centre-.git
cd Krikbuzz
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root.

```env
PORT=4000
JWT_SECRET=your_secure_jwt_secret
MONGODB_URL=your_mongodb_connection_string
GROQ_API_KEY=
GROQ_TACTICAL_API_KEY=
GROQ_ENABLED=true
WEB_ORIGIN=http://localhost:3001
REDIS_URL=
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=
VITE_API_URL=
```

Create `JWT_SECRET` from a cryptographically random value of at least 32 bytes. MongoDB and JWT are required for normal API startup. Groq, Redis, Upstash chat rate limiting, and Web Push are optional. `GROQ_TACTICAL_API_KEY` is an optional server-only key used exclusively for Tactical Room analysis; when unset, Tactical Room uses `GROQ_API_KEY`. To keep Tactical Room usage separate, use a key from a separately quota-limited Groq project or organization—another key under the same quota may not provide additional capacity. To share chat limits between instances, set both Upstash REST credentials. To run multiple API instances, also set the same Upstash TLS `REDIS_URL` on every instance; Redis elects one simulator leader and synchronizes match state between instances. Do not run multiple API instances without Redis. To enable push alerts, generate a VAPID key pair with `npx web-push generate-vapid-keys`, set both keys, and set `VAPID_SUBJECT` to a contact URI such as `mailto:you@example.com`. Set `VITE_API_URL` to the public API origin when the web app and API are deployed separately. `WEB_ORIGIN` must contain the frontend origin (comma-separated when there is more than one).

Never commit your actual `.env` file or API keys.

### 4. Start the backend

```bash
npm run dev:api
```

### 5. Start the frontend

Open another terminal:

```bash
npm run start:web
```

The API and frontend are separate processes; keep MongoDB available while testing authentication, chat, predictions, and persistence. The simulator emits a ball about every three seconds.

### 6. Open the application

Use the local Vite URL printed in the frontend terminal, typically:

```text
http://localhost:3001
```

Backend API:

```text
http://localhost:4000
```

---

## 🔌 API Overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | API health check |
| GET | `/api/ready` | Database readiness |
| POST | `/api/auth/signup` | User registration |
| POST | `/api/auth/login` | User login |
| GET | `/api/matches` | Get matches |
| GET | `/api/matches/:id/balls?since=:seq` | Retrieve deliveries |
| GET | `/api/matches/:id/tactical-context` | Get backend-grounded live context for the Tactical Room |
| POST | `/api/matches/:id/tactical-scenario` | Calculate a what-if scenario without changing the match |
| POST | `/api/matches/:id/tactical-analysis` | Get a Groq tactical analysis using the current match context |
| POST | `/api/matches/:id/predictions` | Submit prediction |
| GET | `/api/matches/:id/leaderboard` | Get leaderboard |
| POST | `/api/matches/:id/chat` | Send fan message |
| POST | `/api/matches/:id/ask` | Ask the Match AI |
| POST | `/api/matches/:id/simulate` | Admin match simulation |
| GET | `/api/push/vapid-public-key` | Public VAPID key for browser push |
| POST | `/api/push/subscribe` | Save an authenticated browser push subscription |
| POST | `/api/push/unsubscribe` | Remove an authenticated browser push subscription |

WebSocket connection:

```text
/ws?matchId=demo&since=<seq>
```

Refer to the backend implementation for exact request formats and authentication requirements.

---

## 🧠 How It Works

1. The backend cricket simulator continuously generates deliveries for the demo match.
2. Every delivery is processed using cricket scoring rules.
3. Match data and delivery sequence numbers are persisted in MongoDB.
4. Socket.IO broadcasts new deliveries to connected fans.
5. The frontend updates the scoreboard and player statistics in real time.
6. Groq optionally assists with grounded commentary, moderation, and innings highlights; Ask the Match answers are composed from server-owned facts.
7. The Match Intelligence Centre recalculates pressure, matchup, momentum and rule-based advice from backend state and stored deliveries; what-if requests only calculate a hypothetical response.
8. Groq remains optional for enhanced Tactical Room analysis and bounded follow-ups; its API key stays server-side.
9. Fans submit over predictions and earn points based on actual results.
10. Opted-in, signed-in fans receive background push alerts for wickets.

---

## 🧪 Testing

Run the backend tests:

```bash
npm test
```

Build the frontend:

```bash
npm run build:web
```

---

## 🔐 Security

- JWT-based authentication.
- Server-side role enforcement.
- Environment-based API credentials.
- AI chat moderation.
- Prediction validation and locking.
- Rate limiting for fan chat.
- Authenticated, persisted Web Push subscriptions; configure VAPID keys to enable delivery.

---

## 🎯 Project Objective

The goal of Krikbuzz Live is to bring together live cricket simulation, real-time communication, AI-powered commentary and interactive fan engagement in one platform.

Instead of simply displaying cricket scores, Krikbuzz creates an engaging match experience where every delivery matters.

---

## 👨‍💻 Developer

**Vedant**

Full Stack Developer | B.Tech – Information Technology (Data Science)

GitHub: https://github.com/Yadnesh2026

---

**Krikbuzz Live – Every Ball. Every Moment. Every Fan.** 🏏
