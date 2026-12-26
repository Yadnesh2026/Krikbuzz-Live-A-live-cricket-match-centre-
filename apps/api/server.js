import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import bcrypt from 'bcryptjs';
import { User, Match, Delivery, Commentary, Prediction, ChatMessage, PollVote, PlayerOfMatchVote, MatchWinnerVote, InningsSummary, PushSubscription, connectDatabase } from './models.js';
import { askAI, moderateWithFallback, selectGroundedFactIds } from './ai.js';
import {
  createMatchState,
  inningsComplete,
  isPlayerOfMatchVotingOpen,
  MAX_OVERS,
  MATCH_PLAYERS,
  nextMatchPhase,
  publicMatchState,
  scoreDelivery,
  simulateDelivery,
} from './cricket.js';
import { assertJwtSecret, signAccessToken, verifyAccessToken } from './auth.js';
import { hasUnsupportedNumbers } from './grounding.js';
import { fallbackInningsHighlights, parseInningsHighlights } from './innings-summary.js';
import { groundedFactCandidates, MATCH_DATA_REFUSAL } from './match-qa.js';
import { fixtureStatus, sampleFixtures } from './fixtures.js';
import {
  buildMatchIntelligence,
  buildTacticalContext,
  buildTacticalPrompt,
  normalizeTacticalHistory,
  parseTacticalAnalysis,
  simulateWhatIf,
} from './tactical-room.js';
import { createSimulatorLease } from './redis-coordination.js';
import { upstashChatRateLimiter } from './lib/redis.js';
import { normalizePushEventTypes, notificationForDelivery } from './push-notifications.js';
const app = express();
const require = createRequire(import.meta.url);
const webPush = require('web-push');
const httpServer = http.createServer(app);
const io = new Server(httpServer, { path: '/ws', cors: { origin: process.env.WEB_ORIGIN || '*' } });
const PORT = Number(process.env.PORT || 4000);
const MATCH_KEY = 'demo';
const TICK_MS = 3000;
const REPLAY_LIMIT = 120;
const LEASE_TTL_MS = 10_000;
const LEASE_RENEW_MS = 2500;
const MATCH_STATE_CHANNEL = 'krikbuzz:demo:state';
const INSTANCE_ID = randomUUID();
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
let pushConfigured = false;
let redisPublisher = null;
let simulatorLease = null;
let simulatorLeaseTimer = null;
let simulatorLeaseCheck = null;
let isSimulatorLeader = true;
let matchStateQueue = Promise.resolve();

export function createChatRateLimiter({ maxMessages = 5, windowMs = 10_000 } = {}) {
  const messagesByUser = new Map();
  return (userId, now = Date.now()) => {
    const key = String(userId);
    const messages = (messagesByUser.get(key) || []).filter((timestamp) => now - timestamp < windowMs);
    if (messages.length >= maxMessages) {
      return { allowed: false, retryAfterMs: Math.max(1, windowMs - (now - messages[0])) };
    }
    messages.push(now);
    messagesByUser.set(key, messages);
    return { allowed: true, retryAfterMs: 0 };
  };
}

export function isPredictionWindowOpen(matchState, innings, over) {
  if (!matchState || matchState.inningsStatus !== 'live' || innings !== matchState.inningsInMatch) return false;
  const currentOver = Math.floor(matchState.legalBalls / 6) + 1;
  return over === currentOver && matchState.deliveriesInOver === 0;
}

const canSendChat = createChatRateLimiter();
const canRequestTacticalAnalysis = createChatRateLimiter({ maxMessages: 5, windowMs: 60_000 });

function inDeliveryQueue(operation) {
  const result = deliveryQueue.then(operation);
  deliveryQueue = result.then(() => undefined, () => undefined);
  return result;
}

export function createGroqCommentaryLimiter({ maxRequests = 20, windowMs = 60_000, minIntervalMs = 3_000 } = {}) {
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

function enqueueMatchStateSync(operation) {
  const task = matchStateQueue.then(operation);
  matchStateQueue = task.catch(() => undefined);
  return task;
}

async function publishMatchState(snapshot, event = null) {
  if (!redisPublisher) return;
  await redisPublisher.publish(MATCH_STATE_CHANNEL, JSON.stringify({
    source: INSTANCE_ID,
    state: snapshot,
    event,
  }));
}

async function applyRemoteMatchState(message) {
  let update;
  try {
    update = JSON.parse(message);
  } catch {
    console.error('Ignoring invalid Redis match-state message');
    return;
  }
  const incomingSeq = Number(update?.state?.seq);
  if (update?.source === INSTANCE_ID || update?.state?.schemaVersion !== 1
    || !Number.isSafeInteger(incomingSeq) || incomingSeq < state.seq) return;

  await enqueueMatchStateSync(async () => {
    if (incomingSeq > state.seq + 1) await restoreState();
    if (incomingSeq < state.seq) return;
    state = update.state;
    const event = update.event;
    if (event && event.seq === incomingSeq) {
      balls = balls.filter((ball) => ball.seq !== incomingSeq);
      balls.push({ ...event, type: event.type || 'ball', state: publicMatchState(state) });
      balls.sort((left, right) => left.seq - right.seq);
      balls = balls.slice(-REPLAY_LIMIT);
    }
  });
}

function validPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string') return false;
  try {
    const url = new URL(endpoint);
    const host = url.hostname.toLowerCase();
    const trustedHost = host === 'fcm.googleapis.com'
      || host.endsWith('.push.services.mozilla.com')
      || host.endsWith('.notify.windows.com')
      || host.endsWith('.push.apple.com');
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && trustedHost;
  } catch {
    return false;
  }
}

function validPushKeys(keys) {
  if (!keys || typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') return false;
  if (!/^[A-Za-z0-9_-]+$/.test(keys.p256dh) || !/^[A-Za-z0-9_-]+$/.test(keys.auth)) return false;
  try {
    return Buffer.from(keys.p256dh, 'base64url').length === 65
      && Buffer.from(keys.auth, 'base64url').length === 16;
  } catch {
    return false;
  }
}

function configureWebPush() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();
  if (!publicKey && !privateKey && !subject) return false;
  if (!publicKey || !privateKey || !subject) {
    throw new Error('VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT must all be configured together');
  }
  webPush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

async function sendMatchPush(event) {
  const notification = notificationForDelivery(event);
  if (!pushConfigured || !storageReady() || !notification) return;
  const payload = JSON.stringify({
    title: notification.title,
    body: notification.body,
    tag: `krikbuzz-${notification.type}-${event.matchCycle}-${event.seq}`,
    url: '/#matches',
  });
  const filter = { matchKey: MATCH_KEY };
  if (notification.type === 'wicket') {
    filter.$or = [{ eventTypes: 'wicket' }, { eventTypes: { $exists: false } }];
  } else {
    filter.eventTypes = notification.type;
  }
  const cursor = PushSubscription.find(filter).lean().cursor();
  let batch = [];
  const sendBatch = async (subscriptions) => Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webPush.sendNotification(subscription, payload, { TTL: '60', urgency: 'high' });
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await PushSubscription.deleteOne({ endpoint: subscription.endpoint });
      } else {
        console.error(`Match push delivery failed: ${error.message}`);
      }
    }
  }));
  for await (const subscription of cursor) {
    batch.push(subscription);
    if (batch.length === 100) {
      await sendBatch(batch);
      batch = [];
    }
  }
  if (batch.length) await sendBatch(batch);
}

function serializeState(value) {
  const { ball, ...saved } = value;
  saved.recentBalls = (value.recentBalls || []).map(({ state: ballState, ...item }) => item);
  return saved;
}

function match() {
  return {
    id: MATCH_KEY,
    type: 'ONE DAY INTERNATIONAL',
    venue: 'Krikbuzz Live Ground',
    ...publicMatchState(state),
  };
}

async function tacticalContext() {
  const filter = { matchKey: MATCH_KEY, matchCycle: state.matchCycle, innings: state.innings };
  const storedRecordsAvailable = storageReady();
  let deliveries;
  if (storedRecordsAvailable) {
    deliveries = await Delivery.find(filter)
      .sort({ seq: 1 })
      .limit(MAX_OVERS * 12)
      .select('seq over ball legalBalls extraType extras runs totalRuns wicket dismissedBatterId batterId batterName bowlerId bowlerName overComplete commentary')
      .lean();
  } else {
    deliveries = balls.filter((ball) => ball.matchCycle === state.matchCycle && ball.innings === state.innings);
  }
  const latestWicket = [...deliveries].reverse().find((delivery) => delivery.wicket) || null;
  const context = buildTacticalContext(
    { ...match(), maxOvers: MAX_OVERS },
    deliveries.slice(-18),
    latestWicket,
  );
  return {
    ...context,
    ...buildMatchIntelligence(context.match, deliveries),
    deliverySource: storedRecordsAvailable ? 'mongodb' : 'memory',
  };
}

function removeDemoWording(text) {
  return text.replace(/\bdemo\b/gi, 'live match');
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
  const details = [ball.shotDescription, ball.fieldingAction].filter(Boolean).join(', ');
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
  return `Ball ${deliveryPosition}${ball.extraType ? `, extra delivery ${deliveryNumber}` : ''}: ${bowler} to ${batter}${details ? `; ${details}` : ''}; ${outcome}; the score is ${score} at ${overs} overs, ${context}${nextBatter}${inningsEnd}${overEnd}.`;
}

export function validateAiCommentary(text, event, evidence) {
  const singleLine = String(text || '').trim();
  if (!singleLine || /[\r\n]/.test(singleLine)) throw new Error('Commentary must be a single line');
  const normalizedText = singleLine.replace(/(\d)\.(\d)/g, '$1,$2');
  const sentences = (normalizedText.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).filter((sentence) => sentence.trim());
  if (sentences.length !== 1) throw new Error('Commentary must contain exactly one sentence');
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
    try {
      await publishMatchState(state);
    } catch (error) {
      console.error(`Commentary state synchronization failed: ${error.message}`);
    }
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
    const text = removeDemoWording(await askAI(`Write exactly one concise broadcast-style sentence on one line for this cricket delivery. Use deliveryLabel exactly in over.ball notation; mention deliveryInOver for an extra delivery. Distinguish overs as the completed-overs score in the overs field. Include bowler, batter, supplied shotDescription and fieldingAction exactly when present, result, totalRuns, score in runs/wickets, and available chase numbers. Do not infer pressure, momentum, intent, or crowd reaction. Do not mention demos or simulations or add facts. Use only this JSON: ${evidence}`, { maxCompletionTokens: 64 }));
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
        venue: 'Krikbuzz Live Ground',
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
  let settledCount = 0;
  await Promise.all(predictions.map(async (prediction) => {
    const distance = Math.abs([...bucketSet].indexOf(prediction.bucket) - [...bucketSet].indexOf(bucket));
    const result = await Prediction.updateOne(
      { _id: prediction._id, settledAt: null },
      { $set: {
        result: distance === 0 ? 'correct' : distance === 1 ? 'adjacent' : 'miss',
        points: distance === 0 ? 10 : distance === 1 ? 3 : 0,
        settledAt: new Date(),
      } },
    );
    settledCount += result.modifiedCount;
  }));
  if (settledCount) {
    io.to(MATCH_KEY).emit('message', {
      type: 'prediction-result',
      matchCycle,
      innings,
      over,
      totalRuns,
      bucket,
      count: settledCount,
    });
  }
}

async function saveInningsSummary(event, finalState) {
  if (!storageReady() || event.state?.inningsStatus !== 'completed') return null;
  const key = { matchKey: MATCH_KEY, matchCycle: event.matchCycle, innings: event.innings };
  const existing = await InningsSummary.findOne(key).lean();
  if (existing) return existing;
  const deliveries = await Delivery.find(key).sort({ seq: 1 }).select('runs totalRuns wicket batterName bowlerName').lean();
  const fallbackHighlights = fallbackInningsHighlights(finalState, deliveries);
  const evidence = JSON.stringify({
    battingTeam: finalState.battingTeam,
    bowlingTeam: finalState.bowlingTeam,
    finalScore: `${finalState.runs}/${finalState.wickets}`,
    overs: finalState.overs,
    verifiedHighlights: fallbackHighlights,
  });
  let highlights = fallbackHighlights;
  let source = 'fallback';
  if (process.env.GROQ_API_KEY && process.env.GROQ_ENABLED !== 'false') {
    try {
      const response = await askAI(`Rewrite these verified cricket innings facts as exactly three short broadcast-style highlights. Return only a JSON array containing exactly three strings. Do not add players, numbers, events, or facts. Facts: ${evidence}`, { maxCompletionTokens: 140 });
      highlights = parseInningsHighlights(removeDemoWording(response), evidence);
      source = 'ai';
    } catch (error) {
      console.warn(`AI innings summary fallback: ${error.message}`);
    }
  }
  try {
    const summary = await InningsSummary.findOneAndUpdate(
      key,
      { $setOnInsert: {
        ...key,
        battingTeam: finalState.battingTeam,
        bowlingTeam: finalState.bowlingTeam,
        runs: finalState.runs,
        wickets: finalState.wickets,
        legalBalls: finalState.legalBalls,
        highlights,
        source,
      } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    io.to(MATCH_KEY).emit('message', { type: 'innings-summary', matchKey: MATCH_KEY, summary });
    return summary;
  } catch (error) {
    if (error.code === 11000) return InningsSummary.findOne(key).lean();
    throw error;
  }
}

async function persistDelivery(input) {
  if (!(await refreshSimulatorLeadership())) {
    throw new Error('This API instance does not own the match simulator lease');
  }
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
  try {
    await publishMatchState(saved, event);
  } catch (error) {
    console.error(`Match state synchronization failed: ${error.message}`);
  }
  io.to(MATCH_KEY).emit('message', event);
  void sendMatchPush(event).catch((error) => console.error(`Match push fan-out failed: ${error.message}`));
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
  if (event.state.inningsStatus === 'completed') {
    void saveInningsSummary(event, saved).catch((error) => console.error(`Innings summary persistence failed: ${error.message}`));
  }
  return event;
}

function deliver(input) {
  return inDeliveryQueue(() => persistDelivery(input));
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

async function refreshSimulatorLeadership() {
  if (!simulatorLease) return isSimulatorLeader;
  if (simulatorLeaseCheck) return simulatorLeaseCheck;
  simulatorLeaseCheck = (async () => {
    try {
      const wasLeader = isSimulatorLeader;
      if (!(await simulatorLease.renew())) {
        isSimulatorLeader = false;
        if (wasLeader) console.warn('This API instance released match simulation leadership');
        return false;
      }
      if (!wasLeader) {
        await enqueueMatchStateSync(restoreState);
        if (!(await simulatorLease.renew())) return false;
        isSimulatorLeader = true;
        console.log('This API instance acquired match simulation leadership');
      }
      return true;
    } catch (error) {
      isSimulatorLeader = false;
      throw error;
    }
  })();
  try {
    return await simulatorLeaseCheck;
  } finally {
    simulatorLeaseCheck = null;
  }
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

async function loadFixtures() {
  return sampleFixtures().map((fixture) => ({ ...fixture, status: fixtureStatus(fixture) }));
}

app.get('/api/fixtures', asyncRoute(async (_req, res) => {
  const fixtures = await loadFixtures();
  res.json({
    fixtures,
    source: 'krikbuzz-sample-fixtures',
    sourceConfigured: true,
    sample: true,
    updatedAt: new Date().toISOString(),
    stale: false,
    error: null,
  });
}));

app.get('/api/fixtures/:id', asyncRoute(async (req, res) => {
  const fixtures = await loadFixtures();
  const fixture = fixtures.find((item) => item.externalId === req.params.id);
  if (!fixture) return res.status(404).json({ error: 'Sample fixture not found' });
  res.json(fixture);
}));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/api/ready', (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ready' : 'not_ready',
    database: connected ? 'connected' : 'disconnected',
  });
});

app.get('/api/push/vapid-public-key', (_req, res) => {
  if (!pushConfigured) return res.status(503).json({ error: 'Web Push is not configured on this server' });
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY.trim() });
});

app.post('/api/push/subscribe', authenticate, asyncRoute(async (req, res) => {
  const subscription = req.body || {};
  const eventTypes = normalizePushEventTypes(subscription.eventTypes);
  if (!eventTypes) return res.status(400).json({ error: 'Choose valid match notification types' });
  if (!validPushEndpoint(subscription.endpoint) || !validPushKeys(subscription.keys)) {
    return res.status(400).json({ error: 'A valid browser push subscription is required' });
  }
  if (!pushConfigured) return res.status(503).json({ error: 'Web Push is not configured on this server' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required to save push subscriptions' });
  await PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    { $set: { matchKey: MATCH_KEY, userId: req.user.id, endpoint: subscription.endpoint, keys: subscription.keys, eventTypes } },
    { upsert: true, new: true, runValidators: true },
  );
  res.status(201).json({ ok: true });
}));

app.get('/api/push/preferences', authenticate, asyncRoute(async (req, res) => {
  const { endpoint } = req.query;
  if (!validPushEndpoint(endpoint)) return res.status(400).json({ error: 'A valid browser push endpoint is required' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required to read push preferences' });
  const subscription = await PushSubscription.findOne({ matchKey: MATCH_KEY, userId: req.user.id, endpoint }).select('eventTypes').lean();
  res.json({ subscribed: Boolean(subscription), eventTypes: subscription?.eventTypes || ['wicket'] });
}));

app.post('/api/push/preferences', authenticate, asyncRoute(async (req, res) => {
  const { endpoint } = req.body || {};
  const eventTypes = normalizePushEventTypes(req.body?.eventTypes);
  if (!eventTypes) return res.status(400).json({ error: 'Choose valid match notification types' });
  if (!validPushEndpoint(endpoint)) return res.status(400).json({ error: 'A valid browser push endpoint is required' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required to save push preferences' });
  const result = await PushSubscription.updateOne(
    { matchKey: MATCH_KEY, userId: req.user.id, endpoint },
    { $set: { eventTypes } },
    { runValidators: true },
  );
  if (result.matchedCount === 0) return res.status(404).json({ error: 'No push subscription was found for this account' });
  res.json({ ok: true, eventTypes });
}));

app.post('/api/push/unsubscribe', authenticate, asyncRoute(async (req, res) => {
  const { endpoint } = req.body || {};
  if (!validPushEndpoint(endpoint)) return res.status(400).json({ error: 'A valid browser push endpoint is required' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required to remove push subscriptions' });
  await PushSubscription.deleteOne({ matchKey: MATCH_KEY, userId: req.user.id, endpoint });
  res.json({ ok: true });
}));

app.get('/api/matches', (_req, res) => res.json([match()]));
app.get('/api/matches/:id', (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  res.json(match());
});

app.get('/api/matches/:id/tactical-context', asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  res.set('Cache-Control', 'no-store');
  res.json(await tacticalContext());
}));

app.post('/api/matches/:id/tactical-scenario', asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const context = await tacticalContext();
  if (context.match.inningsStatus !== 'live') {
    return res.status(409).json({ error: 'What-if scenarios are available only while an innings is live' });
  }
  try {
    res.set('Cache-Control', 'no-store');
    res.json(simulateWhatIf(context.match, req.body || {}));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}));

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

app.get('/api/matches/:id/innings-summary', asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  if (!storageReady()) return res.json({ summaries: [] });
  const summaries = await InningsSummary.find({ matchKey: MATCH_KEY }).sort({ matchCycle: -1, innings: -1 }).limit(10).lean();
  res.json({ summaries: summaries.map(({ _id, matchCycle, innings, battingTeam, bowlingTeam, runs, wickets, legalBalls, highlights, source, createdAt }) => ({
    id: _id.toString(), matchCycle, innings, battingTeam, bowlingTeam, runs, wickets, legalBalls, highlights, source, createdAt,
  })) });
}));

app.post('/api/matches/:id/simulate', authenticate, requireAdmin, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  if (!(await refreshSimulatorLeadership())) return res.status(503).json({ error: 'The match simulator is active on another API instance' });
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
  let rate;
  try {
    rate = upstashChatRateLimiter
      ? await upstashChatRateLimiter(req.user.id)
      : canSendChat(req.user.id);
  } catch (error) {
    console.error('Upstash chat rate limit failed:', error);
    return res.status(503).json({ error: 'Chat rate limiting is temporarily unavailable' });
  }
  if (!rate.allowed) {
    res.set('Retry-After', String(Math.ceil(rate.retryAfterMs / 1000)));
    return res.status(429).json({ error: 'Chat rate limit exceeded; try again shortly', retryAfterMs: rate.retryAfterMs });
  }
  if (!(await moderateWithFallback(text.trim()))) return res.status(422).json({ error: 'Message was blocked by chat moderation' });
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
  const normalizedQuestion = question.trim();
  if (/^(hi|hello|hey)\b/i.test(normalizedQuestion)) {
    return res.json({ answer: 'Hello! I’m following the live match. Ask me about the score, innings, or players.', grounded: true });
  }

  const snapshot = match();
  let lastOver = null;
  if (/\b(last over|previous over|last completed over)\b/i.test(normalizedQuestion)) {
    const overNumber = Math.floor(Number(snapshot.legalBalls || 0) / 6);
    if (overNumber > 0) {
      let rows = [];
      if (storageReady()) {
        rows = await Delivery.find({ matchKey: MATCH_KEY, matchCycle: snapshot.matchCycle, innings: state.innings, over: overNumber })
          .sort({ seq: 1 }).select('totalRuns runs wicket').lean();
      } else {
        rows = (snapshot.recentBalls || []).filter((ball) => ball.over === overNumber);
      }
      if (rows.length) lastOver = {
        over: overNumber,
        runs: rows.reduce((sum, ball) => sum + Number(ball.totalRuns ?? ball.runs ?? 0), 0),
        wickets: rows.filter((ball) => ball.wicket).length,
        deliveries: rows.length,
      };
    }
  }

  const candidates = groundedFactCandidates(normalizedQuestion, snapshot, { lastOver });
  if (!candidates.length) return res.json({ answer: MATCH_DATA_REFUSAL, grounded: true, refused: true });

  let selected = candidates;
  if (process.env.GROQ_API_KEY && process.env.GROQ_ENABLED !== 'false') {
    try {
      const selectedIds = await selectGroundedFactIds(normalizedQuestion, candidates);
      const chosen = selectedIds.map((id) => candidates.find((fact) => fact.id === id));
      if (chosen.length) selected = chosen;
    } catch (error) {
      console.warn(`AI fact selection fallback: ${error.message}`);
    }
  }

  res.json({ answer: selected.map(({ text }) => text).join(' '), grounded: true, source: 'match-data' });
}));

app.post('/api/matches/:id/tactical-analysis', withOptionalAuth, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const { question, history } = req.body || {};
  if (typeof question !== 'string' || !question.trim()) return res.status(400).json({ error: 'Question is required' });
  if (question.trim().length > 300) return res.status(400).json({ error: 'Question must be 300 characters or fewer' });
  let conversation;
  try {
    conversation = normalizeTacticalHistory(history);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
  if (process.env.GROQ_ENABLED === 'false') {
    return res.status(503).json({ error: 'Groq tactical analysis is disabled on the server' });
  }
  const tacticalApiKey = process.env.GROQ_TACTICAL_API_KEY || process.env.GROQ_API_KEY;
  if (!tacticalApiKey) {
    return res.status(503).json({ error: 'Groq tactical analysis is not configured on the server' });
  }
  const rate = canRequestTacticalAnalysis(req.user?.id || req.ip || req.socket.remoteAddress || 'unknown');
  if (!rate.allowed) {
    res.set('Retry-After', String(Math.ceil(rate.retryAfterMs / 1000)));
    return res.status(429).json({ error: 'Tactical analysis is temporarily rate limited. Please try again shortly.' });
  }

  const context = await tacticalContext();
  let response;
  try {
    response = await askAI(buildTacticalPrompt(context, question.trim(), conversation), {
      timeout: 20_000,
      maxCompletionTokens: 900,
      apiKey: tacticalApiKey,
    });
  } catch (error) {
    console.error(`Groq tactical analysis failed: ${error.message}`);
    if (error.retryAfterMs) res.set('Retry-After', String(Math.ceil(error.retryAfterMs / 1000)));
    const status = error.retryAfterMs ? 429 : 502;
    const message = error.retryAfterMs
      ? process.env.GROQ_TACTICAL_API_KEY
        ? 'The Tactical Room Groq quota is exhausted. Retry after the quota resets.'
        : 'The shared Groq quota is exhausted. Configure GROQ_TACTICAL_API_KEY with a separately quota-limited Groq project key for Tactical Room, then retry after reset.'
      : error.message || 'Groq tactical analysis is unavailable';
    return res.status(status).json({ error: message });
  }
  try {
    res.json({ analysis: parseTacticalAnalysis(response), groundedIn: context });
  } catch (error) {
    console.error(`Groq tactical response validation failed: ${error.message}`);
    return res.status(502).json({ error: 'Groq returned an invalid tactical analysis. Please try again.' });
  }
}));

app.post('/api/matches/:id/predictions', authenticate, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const { innings, over, bucket } = req.body || {};
  if (!Number.isInteger(innings)) return res.status(400).json({ error: 'A valid innings is required' });
  if (!Number.isInteger(over) || over < 1 || over > 50) return res.status(400).json({ error: 'A valid over is required' });
  if (!bucketSet.has(bucket)) return res.status(400).json({ error: 'Invalid prediction bucket' });

  const result = await inDeliveryQueue(async () => {
    const currentOver = Math.floor(state.legalBalls / 6) + 1;
    if (innings !== state.inningsInMatch) return { status: 409, error: 'Predictions are only open for the current innings' };
    if (over !== currentOver) return { status: 409, error: 'Predictions are only open for the next over' };
    if (state.inningsStatus !== 'live') return { status: 409, error: 'Predictions are closed' };
    if (!isPredictionWindowOpen(state, innings, over)) return { status: 409, error: 'This over has started; predictions are locked' };
    if (!storageReady()) return { status: 503, error: 'Database is required for predictions' };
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
      return { status: 201, body: prediction };
    } catch (error) {
      if (error.code === 11000) return { status: 409, error: 'You already predicted this over' };
      throw error;
    }
  });
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.status(result.status).json(result.body);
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

async function playerOfMatchSummary(userId) {
  const votes = await PlayerOfMatchVote.find({ matchKey: MATCH_KEY, matchCycle: state.matchCycle })
    .select('userId playerId').lean();
  const counts = new Map();
  for (const vote of votes) counts.set(vote.playerId, (counts.get(vote.playerId) || 0) + 1);
  return {
    matchCycle: state.matchCycle,
    votingOpen: isPlayerOfMatchVotingOpen(state),
    totalVotes: votes.length,
    myVote: userId ? votes.find((vote) => vote.userId === userId)?.playerId || null : null,
    players: MATCH_PLAYERS.map((player) => ({ ...player, votes: counts.get(player.id) || 0 })),
  };
}

app.get('/api/matches/:id/player-of-match', withOptionalAuth, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required for Player of the Match voting' });
  res.json(await playerOfMatchSummary(req.user?.id));
}));

app.post('/api/matches/:id/player-of-match/vote', authenticate, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const player = MATCH_PLAYERS.find((candidate) => candidate.id === req.body?.playerId);
  if (!player) return res.status(400).json({ error: 'Choose a valid player' });
  if (!isPlayerOfMatchVotingOpen(state)) return res.status(423).json({ error: 'Voting is closed for this match' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required to save your vote' });
  const filter = { matchKey: MATCH_KEY, matchCycle: state.matchCycle, userId: req.user.id };
  const update = { $set: { userName: req.user.name, playerId: player.id, playerName: player.name, team: player.team } };
  try {
    await PlayerOfMatchVote.findOneAndUpdate(filter, update, { upsert: true, new: true, runValidators: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await PlayerOfMatchVote.findOneAndUpdate(filter, update, { new: true, runValidators: true });
  }
  const summary = await playerOfMatchSummary(req.user.id);
  const publicSummary = { ...summary };
  delete publicSummary.myVote;
  io.to(MATCH_KEY).emit('player-of-match-votes', publicSummary);
  res.json(summary);
}));

async function matchWinnerSummary(userId) {
  const votes = await MatchWinnerVote.find({ matchKey: MATCH_KEY, matchCycle: state.matchCycle })
    .select('userId team').lean();
  const counts = new Map();
  for (const vote of votes) counts.set(vote.team, (counts.get(vote.team) || 0) + 1);
  const teams = [...new Set([state.battingTeam, state.bowlingTeam].filter(Boolean))];
  return {
    matchCycle: state.matchCycle,
    votingOpen: isPlayerOfMatchVotingOpen(state),
    totalVotes: votes.length,
    myVote: userId ? votes.find((vote) => vote.userId === userId)?.team || null : null,
    teams: teams.map((team) => ({ team, votes: counts.get(team) || 0 })),
  };
}

app.get('/api/matches/:id/match-winner', withOptionalAuth, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required for match winner predictions' });
  res.json(await matchWinnerSummary(req.user?.id));
}));

app.post('/api/matches/:id/match-winner/vote', authenticate, asyncRoute(async (req, res) => {
  if (req.params.id !== MATCH_KEY) return res.status(404).json({ error: 'Match not found' });
  const teams = [...new Set([state.battingTeam, state.bowlingTeam].filter(Boolean))];
  const team = req.body?.team;
  if (typeof team !== 'string' || !teams.includes(team)) return res.status(400).json({ error: 'Choose a valid match winner' });
  if (!isPlayerOfMatchVotingOpen(state)) return res.status(423).json({ error: 'Winner predictions are closed for this match' });
  if (!storageReady()) return res.status(503).json({ error: 'Database is required to save your prediction' });
  const filter = { matchKey: MATCH_KEY, matchCycle: state.matchCycle, userId: req.user.id };
  try {
    await MatchWinnerVote.findOneAndUpdate(
      filter,
      { $set: { userName: req.user.name, team } },
      { upsert: true, new: true, runValidators: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    await MatchWinnerVote.findOneAndUpdate(filter, { $set: { userName: req.user.name, team } }, { new: true, runValidators: true });
  }
  const summary = await matchWinnerSummary(req.user.id);
  const publicSummary = { ...summary };
  delete publicSummary.myVote;
  io.to(MATCH_KEY).emit('match-winner-votes', publicSummary);
  res.json(summary);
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
    if (!(await refreshSimulatorLeadership())) return;
    await deliver(simulateDelivery(state));
  } catch (error) {
    console.error(`Match simulator tick failed: ${error.message}`);
  } finally {
    isTicking = false;
    ticker = setTimeout(tick, Math.max(0, TICK_MS - (Date.now() - startedAt)));
  }
}

async function start() {
  if (process.env.NODE_ENV !== 'test') {
    assertJwtSecret(process.env.JWT_SECRET);
    pushConfigured = configureWebPush();
    if (!(await connectDatabase(process.env.MONGODB_URL))) {
      throw new Error('MONGODB_URL is required to run the persistent match simulator');
    }
  }
  if (process.env.REDIS_URL) {
    const publisher = createClient({ url: process.env.REDIS_URL });
    const subscriber = publisher.duplicate();
    const stateSubscriber = publisher.duplicate();
    publisher.on('error', (error) => console.error(`Redis publisher error: ${error.message}`));
    subscriber.on('error', (error) => console.error(`Redis subscriber error: ${error.message}`));
    stateSubscriber.on('error', (error) => console.error(`Redis state subscriber error: ${error.message}`));
    await Promise.all([publisher.connect(), subscriber.connect(), stateSubscriber.connect()]);
    io.adapter(createAdapter(publisher, subscriber));
    redisPublisher = publisher;
    simulatorLease = createSimulatorLease(publisher, INSTANCE_ID, { ttlMs: LEASE_TTL_MS });
    isSimulatorLeader = false;
    await stateSubscriber.subscribe(MATCH_STATE_CHANNEL, (message) => {
      void applyRemoteMatchState(message).catch((error) => {
        console.error(`Redis match-state synchronization failed: ${error.message}`);
      });
    });
    console.log('Socket.IO Redis adapter connected');
  }
  if (process.env.NODE_ENV !== 'test') await enqueueMatchStateSync(restoreState);
  if (simulatorLease) {
    await refreshSimulatorLeadership();
    if (!isSimulatorLeader) console.log('Another API instance owns the match simulator lease');
    simulatorLeaseTimer = setInterval(() => {
      void refreshSimulatorLeadership().catch((error) => {
        console.error(`Match simulator lease renewal failed: ${error.message}`);
      });
    }, LEASE_RENEW_MS);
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
