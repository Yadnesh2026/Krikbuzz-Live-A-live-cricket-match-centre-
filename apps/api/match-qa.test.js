import test from 'node:test';
import assert from 'node:assert/strict';
import { groundedFactCandidates, MATCH_DATA_REFUSAL, parseGroundedFactIds } from './match-qa.js';

const snapshot={runs:89,wickets:2,legalBalls:65,overs:'10.5',runRate:8.22,battingTeam:'India',bowlingTeam:'Australia',inningsInMatch:1,inningsStatus:'live',batters:[{name:'Asha Rao',runs:42,ballsFaced:30,status:'not-out'},{name:'Nina Shah',runs:18,ballsFaced:14,status:'not-out'}],currentBowler:{name:'Tess King',wickets:1,runsConceded:22,overs:'2.0'},recentBalls:[{bowlerName:'Tess King',batterName:'Nina Shah',totalRuns:1}]};

test('match Q&A facts are selected only for supported scorecard intents',()=>{
 const score=groundedFactCandidates('What is the current score?',snapshot);
 assert.equal(score.length,1);
 assert.match(score[0].text,/89\/2 after 10\.5 overs/);
 const batters=groundedFactCandidates('Who is batting right now?',snapshot);
 assert.equal(batters.length,1);
 assert.match(batters[0].text,/Asha Rao, 42 from 30 balls/);
 const topScorer=groundedFactCandidates('Who is the top scorer?',snapshot);
 assert.equal(topScorer.length,1);
 assert.match(topScorer[0].text,/Asha Rao with 42 runs from 30 balls/);
 assert.deepEqual(groundedFactCandidates('What is the crowd temperature?',snapshot),[]);
 const unsupported=groundedFactCandidates('Who will win the match?',snapshot);
 assert.deepEqual(unsupported,[]);
 assert.deepEqual(groundedFactCandidates('Predict how many runs India will score next over',snapshot),[]);
 assert.match(MATCH_DATA_REFUSAL,/can't verify/i);
});

test('AI may select only allowed fact IDs and can never provide answer claims',()=>{
 const facts=groundedFactCandidates('score and run rate?',snapshot);
 const selected=parseGroundedFactIds('["score","run_rate"]',facts);
 assert.deepEqual(selected.map((fact)=>fact.id),['score','run_rate']);
 assert.throws(()=>parseGroundedFactIds('["score","winner"]',facts),/outside the current match evidence/);
 assert.throws(()=>parseGroundedFactIds('{"answer":"India will win"}',facts),/JSON array/);
});

test('last over Q&A requires a persisted over fact',()=>{
 assert.deepEqual(groundedFactCandidates('What happened in the last over?',snapshot),[]);
 const facts=groundedFactCandidates('What happened in the last over?',snapshot,{lastOver:{over:10,runs:12,wickets:1,deliveries:6}});
 assert.match(facts[0].text,/Over 10 produced 12 runs and 1 wicket from 6 recorded deliveries/);
});
