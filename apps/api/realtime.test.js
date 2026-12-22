import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {io as connect} from 'socket.io-client';
import {signAccessToken} from './auth.js';

process.env.NODE_ENV='test';
process.env.JWT_SECRET='realtime-test-signing-secret-that-is-at-least-thirty-two-bytes';
process.env.GROQ_ENABLED='false';
const {http,localCommentary,deliveryPositionLabel,validateAiCommentary,createGroqCommentaryLimiter}=await import('./server.js');
await new Promise((resolve,reject)=>{http.once('error',reject);http.listen(0,'127.0.0.1',resolve)});
const origin=`http://127.0.0.1:${http.address().port}`;
const token=signAccessToken({id:'admin-test',name:'Admin',email:'admin@example.com',role:'admin'},process.env.JWT_SECRET);
const clients=[];
after(async()=>{clients.forEach(client=>client.disconnect());await new Promise((resolve,reject)=>http.close(error=>error?reject(error):resolve()))});

function waitForMessage(socket,timeout=3000){
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Timed out waiting for ball event')),timeout);socket.once('message',message=>{clearTimeout(timer);resolve(message)})});
}

async function simulate(){
 const response=await fetch(`${origin}/api/matches/demo/simulate`,{method:'POST',headers:{Authorization:`Bearer ${token}`}});
 assert.equal(response.status,200);
 return response.json();
}

test('commentary is a two-voice exchange grounded in the delivery',()=>{
 const boundary=localCommentary({batterName:'Steve Smith',bowlerName:'Mohammed Siraj',runs:4,totalRuns:4,score:80,wickets:2,over:7,ball:4,deliveryInOver:4,legalBalls:40,state:{overs:'6.4',runRate:9.3},overComplete:false});
 assert.deepEqual(boundary.split('\n').map(line=>line.slice(0,line.indexOf(':'))),['Maya','Ravi']);
 assert.match(boundary,/Ball 6\.4/);
 assert.doesNotMatch(boundary,/Over 7/);
 assert.match(boundary,/Steve Smith/);
 assert.match(boundary,/Mohammed Siraj/);
 assert.match(boundary,/80\/2/);

 const wide=localCommentary({batterName:'Steve Smith',bowlerName:'Mohammed Siraj',runs:0,totalRuns:1,extraType:'wide',score:81,wickets:2,over:7,overComplete:false});
 assert.match(wide,/wide/i);
 assert.match(wide,/does not count as a legal ball/);
 assert.match(wide,/81\/2/);
});

test('sixth legal delivery is labeled 25.6 while its resulting score shows 26.0 overs',()=>{
 const event={over:26,ball:6,deliveryInOver:6,legalBalls:156,state:{legalBalls:156,overs:'26.0'}};
 assert.equal(deliveryPositionLabel(event),'25.6');
 const commentary=localCommentary({
  ...event,batterName:'Pat Cummins',bowlerName:'Axar Patel',runs:1,totalRuns:1,score:194,wickets:8,
  state:{...event.state,runs:194,wickets:8,runRate:7.46},shotDescription:'push into a gap',
  fieldingAction:'fielder retrieves and returns the ball',overComplete:true
 });
 assert.match(commentary,/Ball 25\.6/);
 assert.match(commentary,/score is 194\/8 at 26\.0 overs/);
});

test('wicket commentary names the dismissal and the next batter',()=>{
 const commentary=localCommentary({
  batterName:'Steve Smith',dismissedBatterName:'Steve Smith',dismissalType:'run-out',
  wicket:true,score:80,wickets:3,state:{inningsStatus:'live',nextBatter:'Alex Carey'}
 });
 assert.match(commentary,/Steve Smith is run out/);
 assert.match(commentary,/Alex Carey is next at the crease/);
});

test('Groq commentary validation requires recorded facts, two to four sentences, and grounded numbers',()=>{
 const event={batterName:'Steve Smith',bowlerName:'Mohammed Siraj',shotDescription:'cover drive',fieldingAction:'ball beats the fielder to the boundary',runs:4,totalRuns:4,score:80,wickets:2,over:26,ball:6,deliveryInOver:6,state:{runs:80,wickets:2,legalBalls:156,overs:'26.0',requiredRunRate:null}};
 const evidence=JSON.stringify({score:80,wickets:2,deliveryInOver:6,deliveryLabel:'25.6',overs:'26.0',runs:4,totalRuns:4});
 const grounded='Ball 25.6: Mohammed Siraj to Steve Smith, cover drive and the ball beats the fielder to the boundary for 4 runs. Score: 80/2 at 26.0 overs.';
 assert.doesNotThrow(()=>validateAiCommentary(grounded,event,evidence));
 assert.throws(()=>validateAiCommentary('Mohammed Siraj to Steve Smith: cover drive.',event,evidence),/two to four sentences/);
 assert.throws(()=>validateAiCommentary('Ball 25.6: Mohammed Siraj to Steve Smith, cover drive and the ball beats the fielder to the boundary for 4 runs. Score: 100/2 at 26.0 overs.',event,evidence),/unverified number/);
 assert.throws(()=>validateAiCommentary('Ball 26.0: Mohammed Siraj to Steve Smith, cover drive for 4 runs. Score: 80/2 at 26.0 overs.',event,evidence),/recorded delivery fact/);

 const chaseEvent={...event,state:{...event.state,runsRequired:100,ballsRemaining:142,requiredRunRate:4.23}};
 const chaseEvidence=JSON.stringify({score:80,wickets:2,deliveryInOver:6,deliveryLabel:'25.6',overs:'26.0',runs:4,totalRuns:4,runsRequired:100,ballsRemaining:142,requiredRunRate:4.23});
 const chaseCommentary='Ball 25.6: Mohammed Siraj to Steve Smith, cover drive and the ball beats the fielder to the boundary for 4 runs. Score: 80/2 at 26.0 overs. The chase needs 100 from 142 balls at a required rate of 4.23.';
 assert.doesNotThrow(()=>validateAiCommentary(chaseCommentary,chaseEvent,chaseEvidence));
});

test('Groq commentary limiter stays below free-tier RPM and enforces spacing',()=>{
 const canRequest=createGroqCommentaryLimiter();
 const start=Date.now();
 for(let request=0;request<8;request+=1)assert.equal(canRequest(start+request*7500),true);
 assert.equal(canRequest(start+59_999),false);
 assert.equal(canRequest(start+60_000),true);
});

test('50 websocket clients receive balls quickly and reconnect with the missed sequence',async()=>{
 const fanSockets=Array.from({length:50},()=>connect(origin,{path:'/ws',query:{matchId:'demo',since:0},transports:['websocket'],reconnection:false,timeout:3000}));
 clients.push(...fanSockets);
 await Promise.all(fanSockets.map(socket=>new Promise((resolve,reject)=>{socket.once('connect',resolve);socket.once('connect_error',reject)})));
 const firstMessages=fanSockets.map(socket=>waitForMessage(socket));
 const started=performance.now(),first=await simulate(),broadcast=await Promise.all(firstMessages);
 assert.ok(performance.now()-started<1000,'broadcast should reach all connected fans within one second');
 assert.equal(first.type,'ball');
 assert.equal(first.matchKey,'demo');
 assert.equal(first.state.seq,first.seq);
 assert.equal(first.state.batters.length,11);
 assert.ok(first.state.bowlers.length>=5);
 assert.ok(first.deliveryInOver>=1);
 assert.ok(first.shotDescription);
 assert.ok(first.fieldingAction);
 assert.ok(broadcast.every(message=>message.seq===first.seq));
 fanSockets.forEach(socket=>socket.disconnect());
 const missed=await simulate(),reconnected=connect(origin,{path:'/ws',query:{matchId:'demo',since:first.seq},transports:['websocket'],reconnection:false});
 clients.push(reconnected);
 const replay=waitForMessage(reconnected);
 await new Promise((resolve,reject)=>{reconnected.once('connect',resolve);reconnected.once('connect_error',reject)});
 assert.equal((await replay).seq,missed.seq);
});
