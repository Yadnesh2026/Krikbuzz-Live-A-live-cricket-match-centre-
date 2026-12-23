import { parseEvidenceSelection } from './grounding.js';

export const MATCH_DATA_REFUSAL = "I can only answer from recorded match data. I can't verify that from the current scorecard.";

export function groundedFactCandidates(question, snapshot, { lastOver = null } = {}) {
  const q = String(question || '').toLowerCase();
  if (/\b(?:will|predict(?:ion)?|forecast|likely|expected to)\b/.test(q)) return [];
  const asksLastOver = /\b(last over|previous over|last completed over)\b/.test(q);
  const facts = new Map();
  const add = (id, text) => { if (text) facts.set(id, text); };
  const runs = Number(snapshot.runs ?? snapshot.score ?? 0);
  const wickets = Number(snapshot.wickets ?? 0);
  const overs = String(snapshot.overs || `${Math.floor(Number(snapshot.legalBalls || 0) / 6)}.${Number(snapshot.legalBalls || 0) % 6}`);
  const batters = (snapshot.batters || []).filter((player) => player.status === 'not-out');
  const topBatter = [...(snapshot.batters || [])].sort((a, b) => Number(b.runs || 0) - Number(a.runs || 0))[0];
  const bowler = snapshot.currentBowler;
  const target = Number.isFinite(snapshot.target) ? Number(snapshot.target) : null;

  if (/\b(score|scoring|total|wicket|wickets|how many runs)\b/.test(q)) {
    add('score', `The current score is ${runs}/${wickets} after ${overs} overs for ${snapshot.battingTeam || 'the batting side'}.`);
  }
  if (!asksLastOver && /\b(over|overs|balls bowled|deliveries bowled)\b/.test(q)) add('overs', `The innings is ${overs} overs old, with ${Number(snapshot.legalBalls || 0)} legal balls bowled.`);
  if (/\b(run rate|scoring rate|rr\b)\b/.test(q)) add('run_rate', `The current run rate is ${Number(snapshot.runRate || 0).toFixed(2)} runs per over.`);
  if (/\b(who|which team|team).*(batting|bat|at the crease)|\b(batter|batsman|striker|batting now)\b/.test(q)) {
    if (batters.length) add('batters', `At the crease for ${snapshot.battingTeam || 'the batting side'}: ${batters.map((player) => `${player.name}, ${Number(player.runs || 0)} from ${Number(player.ballsFaced || 0)} balls`).join('; ')}.`);
  }
  if (/\b(top scorer|top score|highest score|most runs|scored the most|who scored)\b/.test(q) && topBatter) {
    add('top_batter', `The leading scorer in this innings is ${topBatter.name} with ${Number(topBatter.runs || 0)} runs from ${Number(topBatter.ballsFaced || 0)} balls.`);
  }
  if (/\b(bowler|bowling|bowled|bowling figures)\b/.test(q) && bowler) {
    add('bowler', `The current bowler is ${bowler.name}: ${Number(bowler.wickets || 0)} wickets for ${Number(bowler.runsConceded || 0)} runs in ${bowler.overs || '0.0'} overs.`);
  }
  if (/\b(target|chase|need|needed|required|balls left|runs left)\b/.test(q)) {
    if (target !== null && Number.isFinite(snapshot.runsRequired) && Number.isFinite(snapshot.ballsRemaining)) {
      add('chase', `${snapshot.battingTeam} need ${snapshot.runsRequired} runs from ${snapshot.ballsRemaining} balls to reach the target of ${target}; the required rate is ${Number(snapshot.requiredRunRate || 0).toFixed(2)}.`);
    }
  }
  if (/\b(last ball|last delivery|most recent delivery|recent ball)\b/.test(q)) {
    const ball = snapshot.recentBalls?.at(-1);
    if (ball) {
      const outcome = ball.wicket ? 'a wicket fell' : `${Number(ball.totalRuns ?? ball.runs ?? 0)} total runs were scored`;
      add('last_delivery', `On the latest recorded delivery, ${ball.bowlerName || 'the bowler'} bowled to ${ball.batterName || 'the batter'} and ${outcome}.`);
    }
  }
  if (asksLastOver && lastOver) {
    const wicketLabel = Number(lastOver.wickets) === 1 ? 'wicket' : 'wickets';
    add('last_over', `Over ${lastOver.over} produced ${lastOver.runs} runs and ${lastOver.wickets} ${wicketLabel} from ${lastOver.deliveries} recorded deliveries.`);
  }
  if (/\b(match status|innings status|is the innings|what phase)\b/.test(q)) {
    const status = snapshot.inningsStatus === 'completed' ? 'complete' : 'in progress';
    add('status', `The ${snapshot.inningsInMatch || 1}${snapshot.inningsInMatch === 1 ? 'st' : snapshot.inningsInMatch === 2 ? 'nd' : 'th'} innings is ${status}.`);
  }
  return [...facts].map(([id, text]) => ({ id, text }));
}

export function parseGroundedFactIds(text, candidates) {
  return parseEvidenceSelection(text, candidates.map((fact) => fact.id))
    .map((id) => candidates.find((fact) => fact.id === id));
}
