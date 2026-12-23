import { hasUnsupportedNumbers } from './grounding.js';

export function fallbackInningsHighlights(state, deliveries = []) {
  const overs = state.overs || `${Math.floor((state.legalBalls || 0) / 6)}.${(state.legalBalls || 0) % 6}`;
  const batters = (state.batters || []).filter((player) => Number(player.ballsFaced) > 0 || Number(player.runs) > 0);
  const topBatter = [...batters].sort((a, b) => Number(b.runs || 0) - Number(a.runs || 0) || Number(b.ballsFaced || 0) - Number(a.ballsFaced || 0))[0];
  const fours = deliveries.filter((ball) => Number(ball.runs) === 4).length;
  const sixes = deliveries.filter((ball) => Number(ball.runs) === 6).length;
  return [
    `${state.battingTeam || 'The batting side'} finished on ${Number(state.runs || 0)}/${Number(state.wickets || 0)} after ${overs} overs.`,
    topBatter
      ? `${topBatter.name} led the batting with ${Number(topBatter.runs || 0)} runs from ${Number(topBatter.ballsFaced || 0)} balls.`
      : `The innings featured ${deliveries.length} recorded deliveries.`,
    `The innings produced ${fours} fours and ${sixes} sixes.`,
  ];
}

export function parseInningsHighlights(text, evidence) {
  let highlights;
  try {
    const parsed = JSON.parse(text);
    highlights = Array.isArray(parsed) ? parsed : parsed.highlights;
  } catch {
    highlights = String(text).split('\n').map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
  }
  if (!Array.isArray(highlights) || highlights.length !== 3 || highlights.some((item) => typeof item !== 'string' || !item.trim() || item.length > 180)) {
    throw new Error('AI summary must contain exactly three short highlights');
  }
  const clean = highlights.map((item) => item.trim());
  if (hasUnsupportedNumbers(clean.join(' '), evidence)) throw new Error('AI summary included an unverified number');
  return clean;
}
