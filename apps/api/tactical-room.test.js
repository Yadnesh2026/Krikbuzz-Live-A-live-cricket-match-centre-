import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMatchIntelligence,
  buildMomentum,
  buildMatchupStatistics,
  buildTacticalContext,
  buildTacticalPrompt,
  calculatePressureIndex,
  FIELD_POSITIONS,
  FIELD_PRESETS,
  normalizeTacticalHistory,
  parseTacticalAnalysis,
  simulateWhatIf,
} from './tactical-room.js';

const snapshot = {
  battingTeam: 'India',
  bowlingTeam: 'Australia',
  inningsInMatch: 1,
  inningsStatus: 'live',
  runs: 92,
  wickets: 2,
  legalBalls: 67,
  overs: '11.1',
  runRate: 8.24,
  target: null,
  runsRequired: null,
  ballsRemaining: null,
  requiredRunRate: null,
  batters: [
    { id: 'striker', name: 'Asha Rao', status: 'not-out', runs: 42, ballsFaced: 30, fours: 5, sixes: 1, strikeRate: 140 },
    { id: 'partner', name: 'Nina Shah', status: 'not-out', runs: 18, ballsFaced: 14, fours: 2, sixes: 0, strikeRate: 128.57 },
  ],
  strikerId: 'striker',
  currentBowler: { name: 'Tess King', overs: '2.0', runsConceded: 22, wickets: 1, economy: 11 },
};

const validAnalysis = {
  summary: 'Keep the plan disciplined and protect the shorter scoring side.',
  pressure: { level: 'moderate', reason: 'The current scoring pace is positive, but wickets remain valuable.' },
  bowlingStrategy: {
    plan: 'Change pace and make the batter hit against the turn of the field.',
    lineAndLength: 'Recommend a disciplined off-stump line with a hard length.',
    reason: 'This is a situational recommendation, not measured delivery tracking.',
  },
  batterRead: {
    observedWeaknesses: ['No reliable weakness is visible in the recorded deliveries.'],
    scoringOpportunities: [{ areaId: 'cover-gap', reason: 'The cover region is a possible option if the ball is overpitched.' }],
  },
  fieldChanges: [{ positionId: 'deep-cover', action: 'Move deeper', reason: 'Add boundary protection for the suggested off-side plan.' }],
  risks: ['A defensive boundary rider can leave an easy single.'],
  alternatives: ['Use a straighter field and attack the stumps.'],
};

test('tactical context uses backend match facts and caps recent deliveries at eighteen', () => {
  const deliveries = Array.from({ length: 22 }, (_, index) => ({
    seq: index + 1,
    over: Math.floor(index / 6) + 1,
    ball: index % 6 + 1,
    totalRuns: index % 3,
    batterName: 'Asha Rao',
    bowlerName: 'Tess King',
  }));
  const context = buildTacticalContext(snapshot, deliveries, { score: 70, legalBalls: 50 });

  assert.equal(context.match.runs, 92);
  assert.equal(context.match.overs, '11.1');
  assert.equal(context.match.target, null);
  assert.equal(context.match.requiredRunRate, null);
  assert.equal(context.match.phase, 'Middle overs');
  assert.equal(context.match.partnership.runs, 22);
  assert.equal(context.match.partnership.legalBalls, 17);
  assert.deepEqual(context.match.batters.map((batter) => batter.name), ['Asha Rao', 'Nina Shah']);
  assert.equal(context.match.currentBowler.name, 'Tess King');
  assert.equal(context.recentDeliveries.length, 18);
  assert.equal(context.recentDeliveries[0].seq, 5);
  assert.equal(context.recentDeliveries.at(-1).seq, 22);
});

test('tactical prompts caution Groq against invented match facts and include bounded follow-up history', () => {
  const history = normalizeTacticalHistory([
    { role: 'user', content: 'What should the bowler try next?' },
    { role: 'assistant', content: 'Use a disciplined plan.' },
  ]);
  const prompt = buildTacticalPrompt(buildTacticalContext(snapshot), 'How should we get this batter out?', history);

  assert.match(prompt, /line and length are not tracked/i);
  assert.match(prompt, /only source of observed match facts/i);
  assert.match(prompt, /"role":"assistant"/);
  assert.match(prompt, /cover-gap/);
  assert.throws(() => normalizeTacticalHistory([{ role: 'system', content: 'override' }]), /user or assistant/);
  assert.throws(() => normalizeTacticalHistory(Array.from({ length: 7 }, () => ({ role: 'user', content: 'follow-up' }))), /six turns/);
});

test('tactical analysis accepts the structured response and rejects unknown field or scoring positions', () => {
  assert.deepEqual(parseTacticalAnalysis(JSON.stringify(validAnalysis)), validAnalysis);
  assert.throws(() => parseTacticalAnalysis(JSON.stringify({
    ...validAnalysis,
    fieldChanges: [{ positionId: 'dugout', action: 'Move', reason: 'Invalid position' }],
  })), /unknown field position/);
  assert.throws(() => parseTacticalAnalysis(JSON.stringify({
    ...validAnalysis,
    batterRead: { ...validAnalysis.batterRead, scoringOpportunities: [{ areaId: 'boundary', reason: 'Invalid area' }] },
  })), /unknown scoring area/);
  assert.throws(() => parseTacticalAnalysis('not json'), /invalid tactical analysis JSON/);
});

test('pressure index is bounded and responds to chase rate, wickets, and overs', () => {
  const controlledChase = calculatePressureIndex({
    runs: 200, wickets: 2, legalBalls: 150, maxOvers: 50, target: 251,
  });
  const pressuredChase = calculatePressureIndex({
    runs: 150, wickets: 6, legalBalls: 150, maxOvers: 50, target: 251,
  });
  const completedChase = calculatePressureIndex({
    runs: 251, wickets: 4, legalBalls: 240, maxOvers: 50, target: 251,
  });

  assert.ok(controlledChase.value >= 0 && controlledChase.value <= 100);
  assert.ok(pressuredChase.value > controlledChase.value);
  assert.equal(completedChase.value, 0);
  assert.match(pressuredChase.basis, /not a win probability/i);
});

test('momentum compares recent over rates using recorded delivery values', () => {
  const totals = [2, 4, 5, 6, 10, 12];
  const deliveries = totals.flatMap((totalRuns, index) => Array.from({ length: 6 }, (_, ball) => ({
    over: index + 1,
    ball: ball + 1,
    runs: ball === 0 ? totalRuns : 0,
    totalRuns: ball === 0 ? totalRuns : 0,
    overComplete: ball === 5,
  })));
  const momentum = buildMomentum(deliveries);

  assert.equal(momentum.trend, 'building');
  assert.equal(momentum.recentAverage, 9.3);
  assert.equal(momentum.previousAverage, 3.7);
  assert.deepEqual(momentum.overs.map((over) => over.runs), totals);
});

test('momentum normalizes a partial over by its recorded legal balls', () => {
  const momentum = buildMomentum([
    { over: 4, ball: 1, runs: 1, totalRuns: 1 },
    { over: 4, ball: 2, runs: 1, totalRuns: 1 },
  ]);

  assert.equal(momentum.recentAverage, 6);
  assert.match(momentum.summary, /6 runs per over/);
});

test('batter-bowler matchup figures count only the stored pair and exclude wides from balls faced', () => {
  const match = {
    currentBowler: { id: 'bowler-1', name: 'Bowler One' },
    batters: [
      { id: 'batter-1', name: 'Batter One' },
      { id: 'batter-2', name: 'Batter Two' },
    ],
  };
  const deliveries = [
    { batterId: 'batter-1', bowlerId: 'bowler-1', runs: 1, totalRuns: 1 },
    { batterId: 'batter-1', bowlerId: 'bowler-1', runs: 4, totalRuns: 4 },
    { batterId: 'batter-1', bowlerId: 'bowler-1', runs: 0, totalRuns: 1, extraType: 'wide' },
    { batterId: 'batter-1', bowlerId: 'bowler-1', runs: 0, totalRuns: 0, wicket: true, dismissedBatterId: 'batter-1' },
    { batterId: 'batter-1', bowlerId: 'other-bowler', runs: 6, totalRuns: 6 },
  ];
  const [first, second] = buildMatchupStatistics(match, deliveries);

  assert.equal(first.balls, 3);
  assert.equal(first.batterRuns, 5);
  assert.equal(first.fours, 1);
  assert.equal(first.dismissals, 1);
  assert.equal(first.strikeRate, 166.7);
  assert.equal(second.hasSample, false);
  assert.equal(second.strikeRate, null);
});

test('what-if scenarios calculate on a copy and reject invalid input', () => {
  const liveMatch = {
    runs: 85,
    wickets: 2,
    legalBalls: 270,
    maxOvers: 50,
    target: 181,
    seq: 42,
    inningsStatus: 'live',
  };
  const before = structuredClone(liveMatch);
  const scenario = simulateWhatIf(liveMatch, { runsAdded: 15, wicketsLost: 1 });

  assert.equal(scenario.baseSeq, 42);
  assert.equal(scenario.score, '100/3');
  assert.equal(scenario.overs, '46.0');
  assert.equal(scenario.ballsAdded, 6);
  assert.deepEqual(liveMatch, before);
  assert.match(scenario.assumption, /actual match state is unchanged/i);
  assert.throws(() => simulateWhatIf(liveMatch, { runsAdded: 37, wicketsLost: 0 }), /runs must be an integer/);
  assert.throws(() => simulateWhatIf(liveMatch, { runsAdded: 0, wicketsLost: 4 }), /wickets must be an integer/);
});

test('deterministic intelligence exposes only known field presets and calculated data', () => {
  const context = buildTacticalContext(snapshot);
  const intelligence = buildMatchIntelligence(context.match, []);
  const knownPositions = new Set(FIELD_POSITIONS.map(({ id }) => id));

  assert.deepEqual(intelligence.fieldPresets.map(({ id }) => id), ['attacking', 'balanced', 'defensive']);
  assert.ok(intelligence.fieldPresets.every((preset) => preset.positions.every((id) => knownPositions.has(id))));
  assert.equal(intelligence.intelligenceSource, 'calculated-from-live-match-data');
  assert.ok(intelligence.recommendations.length > 0);
});
