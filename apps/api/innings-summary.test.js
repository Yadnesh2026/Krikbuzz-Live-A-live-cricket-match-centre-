import test from 'node:test';
import assert from 'node:assert/strict';
import { fallbackInningsHighlights, parseInningsHighlights } from './innings-summary.js';

test('innings summary fallback returns three highlights grounded in final innings data', () => {
  const highlights = fallbackInningsHighlights({
    battingTeam: 'India', runs: 173, wickets: 6, legalBalls: 120, overs: '20.0',
    batters: [{ name: 'Mira Patel', runs: 74, ballsFaced: 48 }],
  }, [{ runs: 4 }, { runs: 6 }, { runs: 1 }, { runs: 4 }]);
  assert.equal(highlights.length, 3);
  assert.match(highlights[0], /India finished on 173\/6 after 20\.0 overs/);
  assert.match(highlights[1], /Mira Patel.*74 runs from 48 balls/);
  assert.match(highlights[2], /2 fours and 1 six/);
});

test('AI innings highlights must be exactly three and contain only supported numbers', () => {
  const evidence = 'India finished on 173/6 after 20.0 overs. Mira Patel made 74 from 48 balls. 2 fours and 1 six.';
  assert.deepEqual(parseInningsHighlights('["India closed on 173/6 after 20.0 overs.","Mira Patel made 74 from 48 balls.","The innings included 2 fours and 1 six."]', evidence).length, 3);
  assert.throws(() => parseInningsHighlights('["India closed on 200/6.","Mira Patel scored 74.","There were 2 fours."]', evidence), /unverified number/);
  assert.throws(() => parseInningsHighlights('["One highlight only."]', evidence), /exactly three/);
});
