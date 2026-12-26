import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMatchState,
  estimateChaseWinProbability,
  inningsComplete,
  isPlayerOfMatchVotingOpen,
  MATCH_PLAYERS,
  MAX_OVERS,
  MAX_BOWLER_OVERS,
  nextMatchPhase,
  publicMatchState,
  scoreDelivery,
  runRate,
  simulateDelivery,
} from './cricket.js';

const deterministic = () => 0;
const fresh = () => createMatchState({}, deterministic);
const deliver = (state, input) => scoreDelivery(state, input, deterministic);

test('initial demo state includes full batting and bowling scorecards', () => {
  const state = fresh();
  assert.equal(state.matchKey, 'demo');
  assert.equal(state.batters.length, 11);
  assert.ok(state.bowlers.length >= 5);
  assert.equal(state.strikerId, state.batters[0].id);
  assert.equal(state.nonStrikerId, state.batters[1].id);
  assert.equal(publicMatchState(state).currentBowler.id, state.currentBowlerId);
  assert.equal(publicMatchState(state).winProbability, null);
  assert.equal(MATCH_PLAYERS.length, 22);
  assert.equal(new Set(MATCH_PLAYERS.map((player) => player.id)).size, 22);
});

test('chase win probability is bounded and handles decisive outcomes', () => {
  const chase = createMatchState({ innings: 2, target: 250 }, deterministic);
  assert.equal(estimateChaseWinProbability(chase), publicMatchState(chase).winProbability);
  assert.ok(estimateChaseWinProbability(chase) >= 1 && estimateChaseWinProbability(chase) <= 99);
  const favorable = estimateChaseWinProbability({ ...chase, runs: 100, legalBalls: 120, wickets: 1 });
  const unfavorable = estimateChaseWinProbability({ ...chase, target: 300, runs: 30, legalBalls: 120, wickets: 7 });
  assert.ok(favorable > unfavorable);
  assert.equal(estimateChaseWinProbability({ ...chase, runs: 250 }), 100);
  assert.equal(estimateChaseWinProbability({ ...chase, wickets: 10, runs: 200 }), 0);
  assert.equal(estimateChaseWinProbability({ ...chase, legalBalls: MAX_OVERS * 6, runs: 200 }), 0);
});

test('player-of-the-match voting remains open until the chase ends', () => {
  assert.equal(isPlayerOfMatchVotingOpen(fresh()), true);
  assert.equal(isPlayerOfMatchVotingOpen({ inningsInMatch: 1, inningsStatus: 'completed', status: 'live' }), true);
  assert.equal(isPlayerOfMatchVotingOpen({ inningsInMatch: 2, inningsStatus: 'completed', status: 'completed' }), false);
});

test('runs, balls faced, boundaries, strike rate and strike update on each delivery', () => {
  let state = fresh();
  state = deliver(state, { runs: 1 });
  assert.equal(state.strikerId, state.batters[1].id);
  assert.deepEqual(
    [state.batters[0].runs, state.batters[0].ballsFaced, state.batters[0].fours, state.batters[0].sixes],
    [1, 1, 0, 0],
  );
  state = deliver(state, { runs: 4 });
  assert.equal(state.strikerId, state.batters[1].id);
  assert.deepEqual(
    [state.batters[1].runs, state.batters[1].ballsFaced, state.batters[1].fours, state.batters[1].sixes],
    [4, 1, 1, 0],
  );
  state = deliver(state, { runs: 6 });
  assert.equal(state.batters[1].sixes, 1);
  assert.equal(publicMatchState(state).batters[1].strikeRate, 500);
});

test('wides do not count as legal balls or balls faced and completed runs rotate strike', () => {
  let state = fresh();
  state = deliver(state, { extraType: 'wide', extras: 1, completedRuns: 1 });
  assert.equal(state.runs, 2);
  assert.equal(state.legalBalls, 0);
  assert.equal(state.batters[0].ballsFaced, 0);
  assert.equal(state.bowlers[0].runsConceded, 2);
  assert.equal(state.bowlers[0].wides, 1);
  assert.equal(publicMatchState(state).extras.wides, 2);
  assert.equal(state.strikerId, state.batters[1].id);
  assert.equal(state.recentBalls[0].ball, null);
});

test('extra deliveries receive an over delivery number without advancing the legal ball number', () => {
  let state = fresh();
  state = deliver(state, { extraType: 'wide', extras: 1 });
  assert.deepEqual([state.ball.over, state.ball.ball, state.ball.deliveryInOver], [1, null, 1]);
  state = deliver(state, { runs: 0 });
  assert.deepEqual([state.ball.over, state.ball.ball, state.ball.deliveryInOver], [1, 1, 2]);
});

test('simulated delivery annotations are attached without changing its scoring outcome', () => {
  const before = fresh();
  const input = simulateDelivery(before, () => 0.5);
  const after = deliver(before, input);
  assert.equal(after.runs, before.runs + input.runs + (input.extras || 0));
  assert.equal(after.ball.shotDescription, input.shotDescription);
  assert.equal(after.ball.fieldingAction, input.fieldingAction);
  assert.ok(input.shotDescription);
  assert.ok(input.fieldingAction);
});

test('no-balls are illegal and run-outs are not credited to the bowler', () => {
  let state = fresh();
  state = deliver(state, { extraType: 'no-ball', wicket: true, dismissalType: 'run-out' });
  assert.equal(state.runs, 1);
  assert.equal(state.legalBalls, 0);
  assert.equal(state.batters[0].ballsFaced, 1);
  assert.equal(state.bowlers[0].wickets, 0);
  assert.equal(state.bowlers[0].noBalls, 1);
  assert.equal(publicMatchState(state).extras.noBalls, 1);
  assert.equal(state.wickets, 1);
  assert.throws(
    () => deliver(fresh(), { extraType: 'no-ball', wicket: true, dismissalType: 'caught' }),
    /Invalid dismissal for a no-ball/,
  );
});

test('byes rotate strike and do not count as runs conceded by the bowler', () => {
  let state = fresh();
  state = deliver(state, { extraType: 'bye', extras: 3 });
  assert.equal(state.runs, 3);
  assert.equal(state.legalBalls, 1);
  assert.equal(state.bowlers[0].runsConceded, 0);
  assert.equal(state.strikerId, state.batters[1].id);
});

test('bowler-credited wickets update player status and bring in the next batter', () => {
  const before = fresh();
  const bowlerId = before.currentBowlerId;
  const state = deliver(before, { wicket: true, dismissalType: 'caught' });
  assert.equal(state.wickets, 1);
  assert.equal(state.batters[0].status, 'out');
  assert.equal(state.batters[0].onStrike, false);
  assert.equal(state.batters[2].status, 'not-out');
  assert.equal(state.strikerId, state.batters[2].id);
  assert.equal(state.bowlers.find((bowler) => bowler.id === bowlerId).wickets, 1);
});

test('a completed over rotates strike and changes to an eligible bowler', () => {
  let state = fresh();
  const firstBowler = state.currentBowlerId;
  for (let i = 0; i < 6; i += 1) state = deliver(state, { runs: 0 });
  assert.equal(state.legalBalls, 6);
  assert.equal(state.bowlers.find((bowler) => bowler.id === firstBowler).legalBalls, 6);
  assert.notEqual(state.currentBowlerId, firstBowler);
  assert.equal(state.bowlers.find((bowler) => bowler.id === state.currentBowlerId).legalBalls, 0);
  assert.equal(state.recentBalls.at(-1).overComplete, true);
  assert.equal(state.recentBalls.at(-1).ball, 6);
});

test('a bowler at the ten-over limit cannot be selected for another over', () => {
  let state = fresh();
  const cappedBowlerId = state.currentBowlerId;
  state.bowlers.find((bowler) => bowler.id === cappedBowlerId).legalBalls = MAX_BOWLER_OVERS * 6 - 1;
  state.legalBalls = 5;
  state = deliver(state, { runs: 0 });
  assert.equal(state.bowlers.find((bowler) => bowler.id === cappedBowlerId).legalBalls, MAX_BOWLER_OVERS * 6);
  assert.notEqual(state.currentBowlerId, cappedBowlerId);
});

test('innings ends at ten wickets or fifty overs and advances to the chase', () => {
  let state = fresh();
  for (let i = 0; i < 9; i += 1) state = deliver(state, { wicket: true, dismissalType: 'bowled' });
  state = deliver(state, { wicket: true, dismissalType: 'bowled' });
  assert.equal(inningsComplete(state), true);
  assert.equal(state.wickets, 10);
  assert.equal(state.strikerId, null);
  const chase = nextMatchPhase(state, deterministic);
  assert.equal(chase.inningsInMatch, 2);
  assert.equal(chase.target, 1);
  assert.equal(chase.battingTeam, 'Australia');

  let maxOver = fresh();
  maxOver.legalBalls = MAX_OVERS * 6 - 1;
  maxOver.bowlers[0].legalBalls = MAX_BOWLER_OVERS * 6 - 1;
  maxOver.currentBowlerId = maxOver.bowlers[0].id;
  maxOver = deliver(maxOver, { runs: 0 });
  assert.equal(inningsComplete(maxOver), true);
  assert.equal(maxOver.legalBalls, MAX_OVERS * 6);
});

test('run rate and innings target use legal balls and actual totals', () => {
  let state = fresh();
  state = deliver(state, { runs: 2 });
  assert.equal(runRate(state), 12);
  const chase = createMatchState({ innings: 2, target: 2 }, deterministic);
  const won = deliver(chase, { runs: 2 });
  assert.equal(won.status, 'completed');
  assert.equal(inningsComplete(won), true);
});

test('public chase state exposes the required run rate from remaining legal balls', () => {
  const chase = createMatchState({ innings: 2, target: 301 }, deterministic);
  chase.runs = 120;
  chase.legalBalls = 150;
  assert.deepEqual(
    [publicMatchState(chase).runsRequired, publicMatchState(chase).ballsRemaining, publicMatchState(chase).requiredRunRate],
    [181, 150, 7.24],
  );
});
