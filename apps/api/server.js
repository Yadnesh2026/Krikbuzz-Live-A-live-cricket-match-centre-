import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import bcrypt from 'bcryptjs';
import { User, Match, Delivery, Commentary, Prediction, ChatMessage, PollVote, connectDatabase } from './models.js';
import { askAI, moderate } from './ai.js';
import {
  createMatchState,
  inningsComplete,
  nextMatchPhase,
  publicMatchState,
  scoreDelivery,
  simulateDelivery,
} from './cricket.js';
import { assertJwtSecret, signAccessToken, verifyAccessToken } from './auth.js';
import { hasUnsupportedNumbers } from './grounding.js';
const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, { path: '/ws', cors: { origin: process.env.WEB_ORIGIN || '*' } });
const PORT = Number(process.env.PORT || 4000);
const MATCH_KEY = 'demo';
const TICK_MS = 5000;
const REPLAY_LIMIT = 120;
const ORIGIN = process.env.WEB_ORIGIN || '*';
const bucketSet = new Set(['0-5', '6-10', '11+']);
let activeMatchFans = 0;

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.user = verifyAccessToken(token, process.env.JWT_SECRET);
    req.user._id = req.user.id;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Administrator access required' });
  next();
}

function withOptionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    try {
      req.user = verifyAccessToken(header.slice(7), process.env.JWT_SECRET);
    } catch {
      req.user = null;
    }
  }
  next();
}

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

app.use(cors({ origin: ORIGIN === '*' ? true : ORIGIN.split(',').map((value) => value.trim()) }));
app.use(express.json());

let state = createMatchState();
let balls = [];
let deliveryQueue = Promise.resolve();
let ticker = null;
let isTicking = false;
let groqCommentaryBackoffUntil = 0;

export function createGroqCommentaryLimiter({ maxRequests = 8, windowMs = 60_000, minIntervalMs = 7_500 } = {}) {
  let requests = [];
  return (now = Date.now()) => {
    requests = requests.filter((timestamp) => now >= timestamp && now - timestamp < windowMs);
    if (requests.length >= maxRequests) return false;
    if (requests.length && now - requests[requests.length - 1] < minIntervalMs) return false;
    requests.push(now);
    return true;
  };
}

const canRequestGroqCommentary = createGroqCommentaryLimiter();

function storageReady() {
  return process.env.NODE_ENV !== 'test' && mongoose.connection.readyState === 1;
}

function serializeState(value) {
  const { ball, ...saved } = value;
  saved.recentBalls = (value.recentBalls || []).map(({ state: ballState, ...item }) => item);
  return saved;
}

function match() {
  return {
    id: MATCH_KEY,
    type: 'LIVE DEMO',
    venue: 'Krikbuzz Simulation Ground',
    ...publicMatchState(state),
  };
}

function eventFor(nextState) {
  const { ball, ...rest } = nextState;
  const { state: ballState, ...delivery } = ball;
  return {
    ...delivery,
    type: 'ball',
    matchKey: MATCH_KEY,
    state: publicMatchState(rest),
  };
}

export function deliveryPositionLabel(ball) {
  if (Number.isInteger(ball.ball) && ball.ball > 0) {
    return `${Math.max(0, (Number(ball.over) || 1) - 1)}.${ball.ball}`;
  }
  const legalBalls = ball.state?.legalBalls ?? ball.legalBalls;
  if (Number.isInteger(legalBalls)) return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  return ball.state?.overs || '0.0';
}

export function localCommentary(ball) {
  const batter = ball.batterName || 'The batter';
  const bowler = ball.bowlerName || 'the bowler';
  const score = `${ball.score ?? 0}/${ball.wickets ?? 0}`;
  const runs = ball.totalRuns ?? ball.runs ?? 0;
  const runLabel = `${runs} run${runs === 1 ? '' : 's'}`;
  const stateAfter = ball.state || {};
  const shot = ball.shotDescription || 'shot detail not recorded';
  const fielding = ball.fieldingAction || 'fielding action not recorded';
  const legalBalls = stateAfter.legalBalls ?? ball.legalBalls;
  const overs = stateAfter.overs || (Number.isInteger(legalBalls)
    ? `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`
    : `over ${ball.over ?? '—'}`);
  const deliveryNumber = ball.deliveryInOver ?? ball.ball ?? '—';
  const deliveryPosition = deliveryPositionLabel(ball);
  const currentRunRate = stateAfter.runRate ??
    (Number.isInteger(legalBalls) && legalBalls > 0 ? Number((score.split('/')[0] / (legalBalls / 6)).toFixed(2)) : 0);
  let outcome;
  if (ball.wicket) {
    const dismissed = ball.dismissedBatterName || batter;
    const dismissal = {
      bowled: 'is bowled',
      caught: 'is caught',
      lbw: 'is given out lbw',
      'run-out': 'is run out',
      stumped: 'is stumped',
      'hit-wicket': 'is out hit wicket',
      'obstructing-field': 'is out for obstructing the field',
      'hit-ball-twice': 'is out for hitting the ball twice',
    }[ball.dismissalType] || 'is out';
    outcome = `${dismissed} ${dismissal}`;
  } else if (ball.extraType === 'wide') {
    outcome = `A wide is called; ${runLabel} added, and it does not count as a legal ball`;
  } else if (ball.extraType === 'no-ball') {
    outcome = `A no-ball is called; ${runLabel} added, and the over continues`;
  } else if (ball.extraType === 'bye' || ball.extraType === 'leg-bye') {
    const extra = ball.extraType === 'bye' ? 'bye' : 'leg-bye';
    outcome = `${runLabel} added as ${extra}${runs === 1 ? '' : 's'}`;
  } else if (ball.runs === 6) {
    outcome = `${batter} takes six off ${bowler}`;
  } else if (ball.runs === 4) {
    outcome = `${batter} finds the boundary for four against ${bowler}`;
  } else if (ball.runs > 0) {
    outcome = `${batter} adds ${runLabel} off ${bowler}`;
  } else {
    outcome = `${bowler} keeps ${batter} scoreless from that delivery`;
  }
  const context = stateAfter.requiredRunRate == null
    ? `current run rate ${Number(currentRunRate).toFixed(2)}`
    : `need ${stateAfter.runsRequired} from ${stateAfter.ballsRemaining} balls at a required rate of ${Number(stateAfter.requiredRunRate).toFixed(2)}`;
  const nextBatter = ball.wicket && stateAfter.inningsStatus !== 'completed' && stateAfter.nextBatter
    ? `; ${stateAfter.nextBatter} is next at the crease`
    : '';
  const inningsEnd = stateAfter.inningsStatus === 'completed' ? '; the innings is complete' : '';
  const overEnd = ball.overComplete ? "; that's the end of this over" : '';
  return `Maya: Ball ${deliveryPosition}${ball.extraType ? `, extra delivery ${deliveryNumber}` : ''}: ${bowler} to ${batter}; ${shot}; ${fielding}.\nRavi: ${outcome}; the score is ${score} at ${overs} overs, ${context}${nextBatter}${inningsEnd}${overEnd}.`;
}

export function validateAiCommentary(text, event, evidence) {
  const normalizedText = text.replace(/(\d)\.(\d)/g, '$1,$2');
  const sentences = (normalizedText.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).filter((sentence) => sentence.trim());
  if (sentences.length < 2 || sentences.length > 4) throw new Error('Commentary must contain two to four sentences');
  const score = `${event.state?.runs ?? event.score ?? 0}/${event.state?.wickets ?? event.wickets ?? 0}`;
  const overs = event.state?.overs;
  const deliveryLabel = deliveryPositionLabel(event);
  const requiredFacts = [
    event.batterName,
    event.bowlerName,
    event.shotDescription,
    event.fieldingAction,
    deliveryLabel,
    String(event.deliveryInOver ?? event.ball ?? ''),
    String(event.totalRuns ?? event.runs ?? 0),
    score,
    overs,
    event.extraType,
    event.dismissalType,
  ].filter(Boolean);
  if (hasUnsupportedNumbers(text, evidence)) throw new Error('Commentary included an unverified number');
  if (requiredFacts.some((fact) => !text.toLocaleLowerCase().includes(fact.toLocaleLowerCase()))) {
    throw new Error('Commentary omitted a recorded delivery fact');
  }
  if (event.state?.requiredRunRate != null) {
    const chaseFacts = [
      String(event.state.runsRequired),
      String(event.state.ballsRemaining),
      Number(event.state.requiredRunRate).toFixed(2),
    ];
    if (chaseFacts.some((fact) => !text.includes(fact))) throw new Error('Commentary omitted chase context');
  }
}

async function saveCommentary(text, event) {
  if (process.env.NODE_ENV !== 'test' && !storageReady()) throw new Error('MongoDB is unavailable; commentary was not persisted');
  if (storageReady()) {
    await Promise.all([
      Commentary.updateOne(
        { matchKey: MATCH_KEY, seq: event.seq },
        { $set: { text, innings: event.innings, over: event.over, matchCycle: event.matchCycle, status: 'generated' } },
        { upsert: true },
      ),
      Delivery.updateOne({ matchKey: MATCH_KEY, seq: event.seq }, { $set: { commentary: text } }),
    ]);
  }
  if (state.seq === event.seq) {
    state.latestCommentary = text;
    const recent = state.recentBalls.find((ball) => ball.seq === event.seq);
    if (recent) recent.commentary = text;
    await saveMatchState(state);
  }
  const replayEvent = balls.find((ball) => ball.seq === event.seq);
  if (replayEvent) replayEvent.commentary = text;
  io.to(MATCH_KEY).emit('message', {
    type: 'commentary',
    matchKey: MATCH_KEY,
    matchCycle: event.matchCycle,
    seq: event.seq,
    text,
  });
}

async function requestAiCommentary(event) {
  const configured = Boolean(process.env.GROQ_API_KEY && process.env.GROQ_ENABLED !== 'false');
  if (!configured || Date.now() < groqCommentaryBackoffUntil || !canRequestGroqCommentary()) return;
  try {
    const evidence = JSON.stringify({
      score: event.score,
      wickets: event.wickets,
      deliveryInOver: event.deliveryInOver,
      deliveryLabel: deliveryPositionLabel(event),
      overs: event.state.overs,
      currentRunRate: event.state.runRate,
      runsRequired: event.state.runsRequired,
      ballsRemaining: event.state.ballsRemaining,
      requiredRunRate: event.state.requiredRunRate,
      runs: event.runs,
      totalRuns: event.totalRuns,
      extraType: event.extraType,
      wicket: event.wicket,
      dismissalType: event.dismissalType,
      dismissedBatterName: event.dismissedBatterName,
      batter: event.batterName,
      bowler: event.bowlerName,
      shotDescription: event.shotDescription,
      fieldingAction: event.fieldingAction,
    });
    const text = await askAI(`Write 2 to 4 natural, broadcast-style sentences for this one cricket delivery. Use deliveryLabel exactly as the ball position in over.ball notation (for example 25.6 for the sixth ball of the 26th over); mention deliveryInOver for an extra delivery if applicable. Separately describe overs as the completed-overs score value from the overs field (for example 26.0 after ball 25.6). Mention the bowler and batter by name, recorded shotDescription and fieldingAction exactly as supplied, delivery result and totalRuns, and score in runs/wickets format. Include runsRequired and ballsRemaining as integers and requiredRunRate to two decimal places when present. Treat the supplied descriptions as the only available shot and fielding facts. Do not invent any action, player, statistic, field position, pitch condition, intent, or crowd reaction. Use no facts or numbers beyond this JSON: ${evidence}`);
    validateAiCommentary(text, event, evidence);
    await saveCommentary(text, event);
  } catch (error) {
    if (error.retryAfterMs || error.message.startsWith('Groq HTTP 429')) {
      groqCommentaryBackoffUntil = Date.now() + (error.retryAfterMs || 60_000);
    }
    console.warn(`AI commentary fallback: ${error.message}`);
  }
}

async function saveMatchState(value) {
  if (!storageReady()) return;
  await Match.updateOne(
    { matchKey: MATCH_KEY },
    {
      $set: {
        status: value.status,
        matchCycle: value.matchCycle,
        innings: value.innings,
        runs: value.runs,
        wickets: value.wickets,
        legalBalls: value.legalBalls,
        seq: value.seq,
        state: serializeState(value),
        teams: { batting: value.battingTeam, bowling: value.bowlingTeam },
        venue: 'Krikbuzz Simulation Ground',
      },
    },
    { upsert: true },
  );
}

async function settleOver(matchCycle, innings, over) {
  if (!storageReady()) return;
  const rows = await Delivery.find({ matchKey: MATCH_KEY, matchCycle, innings, over }).select('totalRuns').lean();
  const totalRuns = rows.reduce((sum, row) => sum + (row.totalRuns || 0), 0);
  const bucket = totalRuns <= 5 ? '0-5' : totalRuns <= 10 ? '6-10' : '11+';
  await PollVote.updateMany({ matchKey: MATCH_KEY, matchCycle, innings, over, settledAt: null }, { $set: { actual: bucket, settledAt: new Date() } });
  const predictions = await Prediction.find({
    matchKey: MATCH_KEY, matchCycle, innings, over, settledAt: null,
  });
  await Promise.all(predictions.map(async (prediction) => {
    const distance = Math.abs([...bucketSet].indexOf(prediction.bucket) - [...bucketSet].indexOf(bucket));
    prediction.result = distance === 0 ? 'correct' : distance === 1 ? 'adjacent' : 'miss';
    prediction.points = distance === 0 ? 10 : distance === 1 ? 3 : 0;
    prediction.settledAt = new Date();
    await prediction.save();
  }));
  if (predictions.length) {
    io.to(MATCH_KEY).emit('message', {
      type: 'prediction-result',
      matchCycle,
      innings,
      over,
      totalRuns,
      bucket,
      count: predictions.length,
    });
  }
}

async function persistDelivery(input) {
  if (process.env.NODE_ENV !== 'test' && !storageReady()) {
    throw new Error('MongoDB is unavailable; refusing to generate an unpersisted delivery');
  }
  if (inningsComplete(state)) state = nextMatchPhase(state);
  const next = scoreDelivery(state, input);
  const event = eventFor(next);
  event.commentary = localCommentary(event);
  next.latestCommentary = event.commentary;
  const latestBall = next.recentBalls.find((ball) => ball.seq === event.seq);
  if (latestBall) latestBall.commentary = event.commentary;
  event.state = publicMatchState(next);
  const saved = serializeState(next);
  if (storageReady()) {
    await Delivery.updateOne(
      { matchKey: MATCH_KEY, seq: event.seq },
      {
        $setOnInsert: {
          matchKey: MATCH_KEY,
          matchCycle: event.matchCycle,
          seq: event.seq,
          innings: event.innings,
          inningsInMatch: event.inningsInMatch,
          over: event.over,
          ball: event.ball,
          deliveryInOver: event.deliveryInOver,
          runs: event.runs,
          extras: event.extras,
          extraType: event.extraType,
          completedRuns: event.completedRuns,
          totalRuns: event.totalRuns,
          wicket: event.wicket,
          dismissalType: event.dismissalType,
          dismissedBatterId: event.dismissedBatterId,
          batterId: event.batterId,
          batterName: event.batterName,
          bowlerId: event.bowlerId,
          bowlerName: event.bowlerName,
          shotDescription: event.shotDescription,
          fieldingAction: event.fieldingAction,
          score: event.state.score,
          wickets: event.state.wickets,
          legalBalls: event.state.legalBalls,
          overComplete: event.overComplete,
          stateAfter: saved,
          commentary: event.commentary,
          ts: event.ts,
        },
      },
      { upsert: true },
    );
    await saveMatchState(saved);
  }
  state = saved;
  balls.push(event);
  balls = balls.slice(-REPLAY_LIMIT);
  io.to(MATCH_KEY).emit('message', event);
  if (storageReady()) {
    void Commentary.updateOne(
      { matchKey: MATCH_KEY, seq: event.seq },
      { $setOnInsert: { matchKey: MATCH_KEY, seq: event.seq, innings: event.innings, over: event.over, matchCycle: event.matchCycle, text: event.commentary, status: 'fallback' } },
      { upsert: true },
    ).catch((error) => console.warn(`Commentary persistence failed: ${error.message}`));
  }
  if (event.overComplete || event.state.inningsStatus === 'completed') {
    void settleOver(event.matchCycle, event.innings, event.over).catch((error) => {
      console.error(`Prediction settlement failed: ${error.message}`);
    });
  }
  void requestAiCommentary(event);
  return event;
}

function deliver(input) {
  const result = deliveryQueue.then(() => persistDelivery(input));
  deliveryQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function restoreState() {
  if (!storageReady()) return;
  const loadRecentDeliveries = async () => {
    const recent = await Delivery.find({ matchKey: MATCH_KEY }).sort({ seq: -1 }).limit(REPLAY_LIMIT).lean();
    balls = recent.reverse().map(eventFromRecord);
  };
  const [storedMatch, latestDelivery] = await Promise.all([
    Match.findOne({ matchKey: MATCH_KEY }).lean(),
    Delivery.findOne({ matchKey: MATCH_KEY }).sort({ seq: -1 }).lean(),
  ]);
  if (storedMatch?.state?.schemaVersion === 1) {
    state = storedMatch.state;
    const newerDeliveries = await Delivery.find({
      matchKey: MATCH_KEY,
      seq: { $gt: state.seq },
      stateAfter: { $exists: true },
    }).sort({ seq: 1 }).lean();
    if (newerDeliveries.length) state = newerDeliveries[newerDeliveries.length - 1].stateAfter;
    if (latestDelivery?.seq > state.seq && !latestDelivery.stateAfter) {
      state.seq = latestDelivery.seq;
    }
    await loadRecentDeliveries();
    return;
  }
  if (latestDelivery?.stateAfter?.schemaVersion === 1) {
    state = latestDelivery.stateAfter;
    await saveMatchState(state);
    await loadRecentDeliveries();
    return;
  }
  const previousCycle = latestDelivery?.matchCycle || storedMatch?.matchCycle || (latestDelivery ? 1 : 0);
  const matchCycle = latestDelivery ? previousCycle + 1 : Math.max(1, previousCycle);
  const seq = Math.max(latestDelivery?.seq || 0, storedMatch?.seq || 0);
  state = createMatchState({ seq, matchCycle, innings: (matchCycle - 1) * 2 + 1 });
  await saveMatchState(state);
  await loadRecentDeliveries();
}

function eventFromRecord(row) {
  const { _id, __v, createdAt, updatedAt, stateAfter, ...event } = row;
  return {
    ...event,
    type: 'ball',
    state: stateAfter ? publicMatchState(stateAfter) : undefined,
  };
}

async function joinMatch(socket, message = {}) {
  const matchKey = typeof message === 'string' ? message : message.matchKey;
  const since = typeof message === 'object' && Number.isFinite(Number(message.since)) ? Number(message.since) : 0;
  if (matchKey !== MATCH_KEY) return;
  socket.join(MATCH_KEY);
  if (!socket.data.matchPresence) { socket.data.matchPresence = true; activeMatchFans += 1; }
  io.to(MATCH_KEY).emit('presence', { online: activeMatchFans });
  const replay = storageReady()
    ? (await Delivery.find({ matchKey: MATCH_KEY, seq: { $gt: since } }).sort({ seq: 1 }).lean()).map(eventFromRecord)
    : balls.filter((ball) => ball.seq > since);
  if (!replay.length) socket.emit('message', { type: 'match-state', match: match() });
  for (const ball of replay) socket.emit('message', ball);
}

io.on('connection', (socket) => {
  const matchId = socket.handshake.query.matchId;
  if (matchId === MATCH_KEY) {
    void joinMatch(socket, { matchKey: matchId, since: socket.handshake.query.since }).catch((error) => {
      console.error(`WebSocket replay failed: ${error.message}`);
    });
  }
  socket.on('join-match', (message) => {
    void joinMatch(socket, message).catch((error) => {
      console.error(`WebSocket replay failed: ${error.message}`);
    });
  });
  socket.on('disconnect', () => {
    if (socket.data.matchPresence) { activeMatchFans = Math.max(0, activeMatchFans - 1); io.to(MATCH_KEY).emit('presence', { online: activeMatchFans }); }
  });
});

app.get('/api/health', (_req, res) => res.json({
  ok: true,
  database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  matchKey: MATCH_KEY,
  matchCycle: state.matchCycle,
  seq: state.seq,
}));

app.get('/api/matches', (_req, res) => res.json([match()]));
app.get('/api/matches/:id', (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  res.json(match());
});

app.get('/api/matches/:id/balls', asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const since = Number(req.query.since || 0);
  if (!Number.isSafeInteger(since) || since < 0) return res.status(400).json({ error: 'Invalid sequence number' });
  if (storageReady()) {
    const rows = await Delivery.find({ matchKey: MATCH_KEY, seq: { $gt: since } }).sort({ seq: 1 }).lean();
    return res.json({ balls: rows.map(eventFromRecord) });
  }
  res.json({ balls: balls.filter((ball) => ball.seq > since) });
}));

app.get('/api/commentary', withOptionalAuth, asyncRoute(async (_req, res) => {
  if (!storageReady()) return res.json([]);
  const rows = await Commentary.find({ matchKey: MATCH_KEY }).sort({ seq: -1 }).limit(30).lean();
  res.json(rows.reverse().map(({ _id, text, seq, status }) => ({ id: _id.toString(), text, seq, status })));
}));

app.post('/api/matches/:id/simulate', authenticate, requireAdmin, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const event = await deliver(simulateDelivery(state));
  res.json(event);
}));

async function signUp(req, res) {
  const { name, email, password } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) return res.status(400).json({ error: 'Name must be at least 2 characters' });
  if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'A valid email is required' });
  if (typeof password !== 'string' || password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required to create an account' });
  const normalizedEmail = email.toLowerCase().trim();
  if (await User.findOne({ email: normalizedEmail })) return res.status(409).json({ error: 'Email already registered' });
  const user = await User.create({ name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), role: 'fan' });
  const profile = { id: user._id.toString(), name: user.name, email: user.email, role: user.role };
  res.status(201).json({ token: signAccessToken(profile, process.env.JWT_SECRET), user: profile });
}

app.post('/api/auth/signup', asyncRoute(signUp));
app.post('/api/auth/register', asyncRoute(signUp));

app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'Email and password are required' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required to sign in' });
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ error: 'Invalid email or password' });
  const profile = { id: user._id.toString(), name: user.name, email: user.email, role: user.role };
  res.json({ token: signAccessToken(profile, process.env.JWT_SECRET), user: profile });
}));

app.get('/api/auth/me', authenticate, (req, res) => res.json({
  user: { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role },
}));

app.get('/api/matches/:id/chat', asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required for chat history' });
  const rows = await ChatMessage.find({ matchKey: MATCH_KEY }).sort({ createdAt: 1 }).limit(100).lean();
  res.json(rows.map((row) => ({ id: row._id.toString(), name: row.name, text: row.text, at: row.createdAt })));
}));

app.post('/api/matches/:id/chat', authenticate, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const { text } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'Message is required' });
  if (text.trim().length > 240) return res.status(400).json({ error: 'Message must be 240 characters or fewer' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required to send chat messages' });
  if (process.env.GROQ_API_KEY && process.env.GROQ_ENABLED !== 'false') {
    try {
      if (!(await moderate(text.trim()))) return res.status(400).json({ error: 'Message was blocked by chat moderation' });
    } catch (error) {
      return res.status(503).json({ error: `Chat moderation is unavailable: ${error.message}` });
    }
  }
  const message = await ChatMessage.create({
    matchKey: MATCH_KEY,
    userId: req.user.id,
    name: req.user.name,
    text: text.trim(),
  });
  const result = { id: message._id.toString(), name: message.name, text: message.text, at: message.createdAt };
  io.to(MATCH_KEY).emit('chat', result);
  res.status(201).json(result);
}));

app.post('/api/matches/:id/ask', asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const { question } = req.body || {};
  if (typeof question !== 'string' || !question.trim()) return res.status(400).json({ error: 'Question is required' });
  const snapshot = match();
  const fallback = `The current score is ${state.runs}/${state.wickets} after ${snapshot.overs} overs. Krikbuzz match assistant is following the LIVE DEMO.`;
  if (/^(hi|hello|hey)\b/i.test(question.trim())) {
    return res.json({ answer: 'Hello! Krikbuzz match assistant is following the LIVE DEMO. Ask me about the score or players.' });
  }
  if (/score|run rate|wicket|over|batter|bowler/i.test(question)) return res.json({ answer: fallback });
  if (!process.env.GROQ_API_KEY || process.env.GROQ_ENABLED === 'false') return res.json({ answer: fallback });
  const evidence = JSON.stringify(snapshot);
  try {
    const answer = await askAI(`Answer this cricket question briefly using only the LIVE DEMO facts provided. Do not invent numbers or events.\nFacts: ${evidence}\nQuestion: ${question.trim()}`);
    res.json({ answer: hasUnsupportedNumbers(answer, evidence) ? fallback : answer });
  } catch (error) {
    console.warn(`AI match assistant fallback: ${error.message}`);
    res.json({ answer: fallback });
  }
}));

app.post('/api/matches/:id/predictions', authenticate, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const { innings, over, bucket } = req.body || {};
  const currentOver = Math.floor(state.legalBalls / 6) + 1;
  if (!Number.isInteger(innings) || innings !== state.inningsInMatch) return res.status(400).json({ error: 'Predictions are only open for the current innings' });
  if (!Number.isInteger(over) || over !== currentOver || over < 1 || over > 50) return res.status(400).json({ error: 'Predictions are only open for the current over' });
  if (!bucketSet.has(bucket)) return res.status(400).json({ error: 'Invalid prediction bucket' });
  if (state.inningsStatus !== 'live') return res.status(409).json({ error: 'Predictions are closed' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required for predictions' });
  try {
    const prediction = await Prediction.create({
      matchKey: MATCH_KEY,
      matchCycle: state.matchCycle,
      userId: req.user.id,
      userName: req.user.name,
      innings: state.innings,
      over,
      bucket,
    });
    res.status(201).json(prediction);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'You already predicted this over' });
    throw error;
  }
}));

app.get('/api/matches/:id/predictions', authenticate, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required for predictions' });
  const rows = await Prediction.find({ matchKey: MATCH_KEY, matchCycle: state.matchCycle }).sort({ innings: 1, over: 1 }).lean();
  res.json(rows.map((row) => ({ ...row, own: row.userId === req.user.id })));
}));

app.get('/api/matches/:id/leaderboard', asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  if (!storageReady()) return res.json([]);
  const rows = await Prediction.aggregate([
    { $match: { matchKey: MATCH_KEY } },
    { $group: { _id: '$userId', name: { $first: '$userName' }, points: { $sum: '$points' } } },
    { $sort: { points: -1, name: 1 } },
    { $limit: 20 },
  ]);
  res.json(rows.map(({ _id, name, points }) => ({ id: _id, name, points })));
}));

app.get('/api/matches/:id/poll', authenticate, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required for polls' });
  const over = Math.floor(state.legalBalls / 6) + 1, base = { matchKey: MATCH_KEY, matchCycle: state.matchCycle, innings: state.innings, over };
  const votes = await PollVote.find(base).lean(), mine = votes.find(vote => vote.userId === req.user.id);
  const options = ['0-5','6-10','11+'].map(option => ({ option, votes: votes.filter(vote => vote.option === option).length }));
  res.json({ question: `How many runs will ${state.battingTeam} score in over ${over}?`, innings: state.innings, over, status: state.inningsStatus !== 'live' || state.legalBalls % 6 !== 0 ? 'LOCKED' : 'OPEN', myVote: mine?.option || null, actual: mine?.actual || null, options });
}));
app.post('/api/matches/:id/poll/vote', authenticate, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const { option } = req.body || {}, over = Math.floor(state.legalBalls / 6) + 1;
  if (!bucketSet.has(option)) return res.status(400).json({ error: 'Choose a valid run bucket' });
  if (state.inningsStatus !== 'live' || state.legalBalls % 6 !== 0) return res.status(423).json({ error: 'This poll is locked' });
  try { const vote = await PollVote.create({ matchKey: MATCH_KEY, matchCycle: state.matchCycle, innings: state.innings, over, userId: req.user.id, userName: req.user.name, option }); res.status(201).json({ ok: true, option: vote.option }); }
  catch (error) { if (error.code === 11000) return res.status(409).json({ error: 'You already voted in this over poll' }); throw error; }
}));

if (process.env.NODE_ENV === 'test') {
  app.post('/api/test/emit', (req, res) => {
    const { count = 1, gap = 0 } = req.body || {};
    if (!Number.isInteger(count) || count < 1 || count > 500 || !Number.isInteger(gap) || gap < 0 || gap > 500) {
      return res.status(400).json({ error: 'Invalid test event parameters' });
    }
    const start = Date.now();
    for (let i = 0; i < count; i += 1) {
      const next = {
        seq: state.seq + 1,
        runs: 1,
        extras: 0,
        extraType: null,
        wicket: false,
        score: state.runs + i + 1,
        wickets: state.wickets,
        legalBalls: state.legalBalls + i + 1,
        over: 1,
        ball: i + 1,
        commentary: 'Test delivery.',
        ts: start + i * gap,
      };
      state = { ...state, runs: next.score, legalBalls: next.legalBalls, seq: next.seq };
      balls.push(next);
      io.to(MATCH_KEY).emit('message', { type: 'ball', ...next });
    }
    balls = balls.slice(-REPLAY_LIMIT);
    res.json({ emitted: count, intervalMs: gap });
  });
}

async function tick() {
  if (isTicking) return;
  isTicking = true;
  const startedAt = Date.now();
  try {
    await deliver(simulateDelivery(state));
  } catch (error) {
    console.error(`Demo simulator tick failed: ${error.message}`);
  } finally {
    isTicking = false;
    ticker = setTimeout(tick, Math.max(0, TICK_MS - (Date.now() - startedAt)));
  }
}

async function start() {
  if (process.env.NODE_ENV !== 'test') {
    assertJwtSecret(process.env.JWT_SECRET);
    if (!(await connectDatabase(process.env.MONGODB_URL))) {
      throw new Error('MONGODB_URL is required to run the persistent demo simulator');
    }
    await restoreState();
  }
  httpServer.listen(PORT, () => {
    console.log(`Krikbuzz API listening on ${PORT}`);
    if (process.env.NODE_ENV !== 'test') ticker = setTimeout(tick, TICK_MS);
  });
}

if (process.env.NODE_ENV !== 'test') start().catch((error) => {
  console.error(`Krikbuzz API startup failed: ${error.message}`);
  process.exitCode = 1;
});

export { app, httpServer, httpServer as http, io, match, deliver, PORT };
