import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureCategory, fixtureCountdown, fixtureStatus, normalizeFixture, sampleFixtures } from './fixtures.js';

test('normalizes fixture times as UTC and preserves venue and teams', () => {
  const fixture = normalizeFixture({
    id: 'fixture-1',
    name: 'India vs Australia, 1st ODI',
    seriesName: 'Australia tour of India',
    matchType: 'odi',
    venue: 'Mumbai',
    dateTimeGMT: '2026-12-22T09:30:00',
    teams: ['India', 'Australia'],
    status: 'Match not started',
  });
  assert.equal(fixture.category, 'international');
  assert.equal(fixture.startAt.toISOString(), '2026-12-22T09:30:00.000Z');
  assert.equal(fixture.venue, 'Mumbai');
  assert.deepEqual(fixture.teams, ['India', 'Australia']);
});

test('classifies women and T20 league fixtures before general international matches', () => {
  assert.equal(fixtureCategory('Women Big Bash League', 'Sydney vs Melbourne', 't20', ['Sydney', 'Melbourne']), 'women');
  assert.equal(fixtureCategory('Indian Premier League', 'Chennai vs Mumbai', 't20', ['Chennai', 'Mumbai']), 't20-leagues');
});

test('fixture status and countdown update from provider result and local clock', () => {
  const upcoming = { startAt: new Date('2026-12-22T10:00:00Z'), providerStatus: 'Match not started' };
  assert.equal(fixtureStatus(upcoming, Date.parse('2026-12-22T09:00:00Z')), 'UPCOMING');
  assert.equal(fixtureCountdown(upcoming, Date.parse('2026-12-22T09:00:00Z')), 3600000);
  assert.equal(fixtureStatus(upcoming, Date.parse('2026-12-22T10:00:00Z')), 'LIVE');
  assert.equal(fixtureStatus({ ...upcoming, providerStatus: 'Australia won by 4 wickets' }), 'COMPLETED');
});

test('does not invent fixtures when provider records lack identity or both teams', () => {
  assert.equal(normalizeFixture({ name: 'Unknown', teams: ['India'] }), null);
  assert.equal(normalizeFixture(null), null);
});

test('sample fixture service returns visibly identified sample categories and statuses', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const fixtures = sampleFixtures(now);
  assert.equal(fixtures.length, 15);
  assert.equal(fixtures.filter((fixture) => fixture.category === 'women').length, 7);
  assert.equal(fixtures.filter((fixture) => fixture.category !== 'women').length, 8);
  assert.ok(fixtures.every((fixture) => fixture.source === 'sample' && fixture.seriesName.startsWith('Krikbuzz Sample')));
  assert.ok(fixtures.some((fixture) => fixture.name === 'Mumbai Indians vs Chennai Super Kings'));
  assert.ok(fixtures.some((fixture) => fixture.name === 'Sydney Sixers Women vs Melbourne Stars Women'));
  assert.ok(fixtures.some((fixture) => fixture.name === 'Brisbane Heat vs Sydney Sixers'));
  assert.ok(fixtures.some((fixture) => fixture.category === 'international'));
  assert.ok(fixtures.some((fixture) => fixture.category === 't20-leagues'));
  assert.ok(fixtures.some((fixture) => fixture.category === 'domestic'));
  assert.ok(fixtures.some((fixture) => fixture.category === 'women'));
  assert.ok(fixtures.some((fixture) => fixtureStatus(fixture, now) === 'UPCOMING'));
  assert.ok(fixtures.some((fixture) => fixtureStatus(fixture, now) === 'LIVE'));
  assert.ok(fixtures.some((fixture) => fixtureStatus(fixture, now) === 'COMPLETED'));
});
