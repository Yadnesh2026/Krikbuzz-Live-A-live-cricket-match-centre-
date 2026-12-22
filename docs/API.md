# API contract

Base URL defaults to `http://localhost:4000`.

| Method | Path | Body / response |
|---|---|---|
| GET | `/api/health` | `{status:"ok"}` |
| POST | `/api/auth/signup` | `{email,password,name}` → `{token,user}` |
| POST | `/api/auth/login` | `{email,password}` → `{token,user}` |
| GET | `/api/matches` | match array |
| GET | `/api/matches/:id/balls?since=seq` | `{balls:[...]}` in sequence order |
| WS | `/ws?matchId=id&since=seq` | Socket.IO `message` events containing `type:"ball"` and increasing `seq` |
| POST | `/api/matches/:id/predictions` | bearer auth, `{innings,over,bucket}` |
| GET | `/api/matches/:id/leaderboard` | leaderboard array |
| POST | `/api/matches/:id/chat` | bearer auth, `{text}` |
| POST | `/api/matches/:id/ask` | `{question}` → `{answer}` |
| POST | `/api/matches/:id/simulate` | admin bearer auth |

## Authentication

Signup creates fan accounts only; it never grants administrator privileges. Sign-in and signup require a connected MongoDB database. Passwords must contain at least 8 characters and at most 72 UTF-8 bytes, and are hashed with bcrypt before storage.

Tokens use HS256 with issuer `krikbuzz-api`, audience `krikbuzz-web`, and a one-hour expiry. Send them as `Authorization: Bearer <token>`. Invalid or expired tokens receive `401`; authentication routes are rate-limited to 10 attempts per IP per 15 minutes. A trusted operator must promote admins directly in MongoDB.

Set `JWT_SECRET` to a unique random value of at least 32 bytes before starting the API. Generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"`. Authenticated signup/login requires MongoDB to be connected.
