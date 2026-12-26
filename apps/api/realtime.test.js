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

test('each delivery receives one grounded commentary line',()=>{
 const boundary=localCommentary({batterName:'Steve Smith',bowlerName:'Mohammed Siraj',runs:4,totalRuns:4,score:80,wickets:2,over:7,ball:4,deliveryInOver:4,legalBalls:40,state:{overs:'6.4',runRate:9.3},overComplete:false});
 assert.doesNotMatch(boundary,/\r?\n|Maya:|Ravi:/);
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

test('Groq commentary validation requires one line, one sentence, recorded facts, and grounded numbers',()=>{
 const event={batterName:'Steve Smith',bowlerName:'Mohammed Siraj',shotDescription:'cover drive',fieldingAction:'ball beats the fielder to the boundary',runs:4,totalRuns:4,score:80,wickets:2,over:26,ball:6,deliveryInOver:6,state:{runs:80,wickets:2,legalBalls:156,overs:'26.0',requiredRunRate:null}};
 const evidence=JSON.stringify({score:80,wickets:2,deliveryInOver:6,deliveryLabel:'25.6',overs:'26.0',runs:4,totalRuns:4});
 const grounded='Ball 25.6: Mohammed Siraj to Steve Smith, cover drive; ball beats the fielder to the boundary; 4 runs; score is 80/2 at 26.0 overs.';
 assert.doesNotThrow(()=>validateAiCommentary(grounded,event,evidence));
 assert.throws(()=>validateAiCommentary(`${grounded}\n${grounded}`,event,evidence),/single line/);
 assert.throws(()=>validateAiCommentary(`${grounded} Another sentence.`,event,evidence),/exactly one sentence/);
 assert.throws(()=>validateAiCommentary('Ball 25.6: Mohammed Siraj to Steve Smith, cover drive; ball beats the fielder to the boundary; 4 runs; score is 100/2 at 26.0 overs.',event,evidence),/unverified number/);
 assert.throws(()=>validateAiCommentary('Ball 26.0: Mohammed Siraj to Steve Smith, cover drive; 4 runs; score is 80/2 at 26.0 overs.',event,evidence),/recorded delivery fact/);

 const chaseEvent={...event,state:{...event.state,runsRequired:100,ballsRemaining:142,requiredRunRate:4.23}};
 const chaseEvidence=JSON.stringify({score:80,wickets:2,deliveryInOver:6,deliveryLabel:'25.6',overs:'26.0',runs:4,totalRuns:4,runsRequired:100,ballsRemaining:142,requiredRunRate:4.23});
 const chaseCommentary='Ball 25.6: Mohammed Siraj to Steve Smith, cover drive; ball beats the fielder to the boundary; 4 runs; score is 80/2 at 26.0 overs; the chase needs 100 from 142 balls at a required rate of 4.23.';
 assert.doesNotThrow(()=>validateAiCommentary(chaseCommentary,chaseEvent,chaseEvidence));
});

test('Groq commentary limiter supports one request per simulator delivery',()=>{
 const canRequest=createGroqCommentaryLimiter();
 const start=Date.now();
 for(let request=0;request<20;request+=1)assert.equal(canRequest(start+request*3000),true);
 assert.equal(canRequest(start+59_999),false);
 assert.equal(canRequest(start+60_000),true);
});

test('tactical endpoints return live context and keep Groq credentials on the server',async()=>{
 const nativeFetch=globalThis.fetch,previousEnabled=process.env.GROQ_ENABLED,previousKey=process.env.GROQ_API_KEY,previousTacticalKey=process.env.GROQ_TACTICAL_API_KEY;
 const contextResponse=await nativeFetch(`${origin}/api/matches/demo/tactical-context`);
 assert.equal(contextResponse.status,200);
 assert.equal(contextResponse.headers.get('cache-control'),'no-store');
 const context=await contextResponse.json();
 assert.ok(context.match.battingTeam);
 assert.ok(context.match.currentBowler);
 assert.ok(context.recentDeliveries.length<=18);
 assert.ok(context.fieldPositions.some(position=>position.id==='deep-cover'));
 assert.ok(context.pressureIndex.value>=0&&context.pressureIndex.value<=100);
 assert.ok(Array.isArray(context.momentum.overs));
 assert.ok(Array.isArray(context.matchup));
 assert.deepEqual(context.fieldPresets.map(preset=>preset.id),['attacking','balanced','defensive']);
 assert.ok(context.recommendations.length>0);

 const beforeScenario=await (await nativeFetch(`${origin}/api/matches/demo`)).json();
 const scenarioResponse=await nativeFetch(`${origin}/api/matches/demo/tactical-scenario`,{
  method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({runsAdded:12,wicketsLost:1})
 });
 assert.equal(scenarioResponse.status,200);
 const scenario=await scenarioResponse.json();
 assert.equal(scenario.baseSeq,beforeScenario.seq);
 assert.equal(scenario.ballsAdded,6);
 const afterScenario=await (await nativeFetch(`${origin}/api/matches/demo`)).json();
 assert.equal(afterScenario.seq,beforeScenario.seq);
 assert.equal(afterScenario.runs,beforeScenario.runs);
 assert.equal(afterScenario.wickets,beforeScenario.wickets);

 process.env.GROQ_ENABLED='true';
 process.env.GROQ_API_KEY='shared-test-key';
 process.env.GROQ_TACTICAL_API_KEY='tactical-test-key';
 const analysis={
  summary:'Keep the bowling plan disciplined.',
  pressure:{level:'moderate',reason:'The recorded score and wickets shape the current phase.'},
  bowlingStrategy:{plan:'Change pace and attack the stumps.',lineAndLength:'Recommend a full, straight line.',reason:'This is a situational recommendation.'},
  batterRead:{observedWeaknesses:['No reliable weakness is visible in the recorded deliveries.'],scoringOpportunities:[{areaId:'cover-gap',reason:'A possible option if width is offered.'}]},
  fieldChanges:[{positionId:'deep-cover',action:'Move deeper',reason:'Protect the boundary on the off side.'}],
  risks:['A deep fielder may concede an easy single.'],
  alternatives:['Bring the fielder in and attack the stumps.'],
 };
 let promptContext;
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(options.headers.authorization,'Bearer tactical-test-key');
  const requestBody=JSON.parse(options.body);
  assert.equal(requestBody.model,process.env.GROQ_MODEL||'qwen/qwen3.8-27b');
  assert.match(requestBody.messages[0].content,/Current match context/);
  promptContext=requestBody.messages[0].content;
  return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(analysis)}}]}),{
   status:200,headers:{'content-type':'application/json'}
  });
 };
 try{
  const response=await nativeFetch(`${origin}/api/matches/demo/tactical-analysis`,{
   method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({question:'How should we control the run rate?',history:[{role:'user',content:'Keep the previous plan in mind.'}]})
  });
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.analysis.summary,analysis.summary);
  assert.ok(promptContext.includes(`"runs":${result.groundedIn.match.runs}`));
  assert.doesNotMatch(JSON.stringify(result),/tactical-test-key/);

  delete process.env.GROQ_TACTICAL_API_KEY;
  globalThis.fetch=async()=>new Response(JSON.stringify({error:{message:'Rate limit reached in organization org-secret'}}),{
   status:429,headers:{'content-type':'application/json','retry-after':'20'}
  });
  const limitedResponse=await nativeFetch(`${origin}/api/matches/demo/tactical-analysis`,{
   method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({question:'How should we control the run rate?'})
  });
  const limitedResult=await limitedResponse.json();
  assert.equal(limitedResponse.status,429);
  assert.equal(limitedResponse.headers.get('retry-after'),'20');
  assert.match(limitedResult.error,/GROQ_TACTICAL_API_KEY/);
  assert.doesNotMatch(limitedResult.error,/org-secret|Rate limit reached/);
 }finally{
  globalThis.fetch=nativeFetch;
  if(previousEnabled===undefined)delete process.env.GROQ_ENABLED;else process.env.GROQ_ENABLED=previousEnabled;
  if(previousKey===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=previousKey;
  if(previousTacticalKey===undefined)delete process.env.GROQ_TACTICAL_API_KEY;else process.env.GROQ_TACTICAL_API_KEY=previousTacticalKey;
 }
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
