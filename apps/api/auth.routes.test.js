import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {signAccessToken} from './auth.js';
import {MATCH_PLAYERS} from './cricket.js';

process.env.NODE_ENV='test';
process.env.JWT_SECRET='route-test-signing-secret-that-is-at-least-thirty-two-bytes';
process.env.GROQ_ENABLED='false';
const {http,createChatRateLimiter,isPredictionWindowOpen}=await import('./server.js');
await new Promise((resolve,reject)=>{http.once('error',reject);http.listen(0,'127.0.0.1',resolve)});
const origin=`http://127.0.0.1:${http.address().port}`;
after(()=>new Promise((resolve,reject)=>http.close(error=>error?reject(error):resolve())));

async function post(path,body,token){
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization=`Bearer ${token}`;
 return fetch(origin+path,{method:'POST',headers,body:JSON.stringify(body)});
}

test('protected routes reject absent and invalid bearer tokens',async()=>{
 const absent=await post('/api/matches/demo/chat',{text:'Hello'});
 assert.equal(absent.status,401);
 const invalid=await post('/api/matches/demo/chat',{text:'Hello'},'not-a-jwt');
 assert.equal(invalid.status,401);
});

test('push endpoints require authentication and valid subscription data',async()=>{
 const absent=await post('/api/push/subscribe',{endpoint:'https://fcm.googleapis.com/test',keys:{}});
 assert.equal(absent.status,401);
 const token=signAccessToken({id:'fan-push',name:'Fan',email:'fan@example.com',role:'fan'},process.env.JWT_SECRET);
 const invalid=await post('/api/push/subscribe',{endpoint:'http://127.0.0.1/private',keys:{p256dh:'invalid',auth:'invalid'}},token);
 assert.equal(invalid.status,400);
 const invalidUnsubscribe=await post('/api/push/unsubscribe',{endpoint:'https://example.com/endpoint'},token);
 assert.equal(invalidUnsubscribe.status,400);
});

test('push subscription reports missing server VAPID configuration',async()=>{
 const response=await fetch(`${origin}/api/push/vapid-public-key`);
 assert.equal(response.status,503);
 assert.match((await response.json()).error,/web push is not configured/i);
});

test('push preference routes validate event choices before requiring MongoDB',async()=>{
 const token=signAccessToken({id:'fan-prefs',name:'Fan',email:'fan@example.com',role:'fan'},process.env.JWT_SECRET);
 const invalid=await post('/api/push/preferences',{endpoint:'https://example.com/endpoint',eventTypes:['innings-start']},token);
 assert.equal(invalid.status,400);
 const invalidSubscribe=await post('/api/push/subscribe',{endpoint:'https://example.com/endpoint',keys:{},eventTypes:['innings-start']},token);
 assert.equal(invalidSubscribe.status,400);
});

test('Player of the Match voting requires authentication and validates players',async()=>{
 const absent=await post('/api/matches/demo/player-of-match/vote',{playerId:'invalid'});
 assert.equal(absent.status,401);
 const token=signAccessToken({id:'fan-vote',name:'Fan',email:'fan@example.com',role:'fan'},process.env.JWT_SECRET);
 const invalid=await post('/api/matches/demo/player-of-match/vote',{playerId:'invalid'},token);
 assert.equal(invalid.status,400);
 const valid=await post('/api/matches/demo/player-of-match/vote',{playerId:MATCH_PLAYERS[0].id},token);
 assert.equal(valid.status,503);
 const publicSummary=await fetch(`${origin}/api/matches/demo/player-of-match`);
 assert.equal(publicSummary.status,503);
});

test('match winner predictions require authentication and validate teams',async()=>{
 const absent=await post('/api/matches/demo/match-winner/vote',{team:'India'});
 assert.equal(absent.status,401);
 const token=signAccessToken({id:'fan-winner',name:'Fan',email:'fan@example.com',role:'fan'},process.env.JWT_SECRET);
 const invalid=await post('/api/matches/demo/match-winner/vote',{team:'Not a playing team'},token);
 assert.equal(invalid.status,400);
 const valid=await post('/api/matches/demo/match-winner/vote',{team:'India'},token);
 assert.equal(valid.status,503);
 const summary=await fetch(`${origin}/api/matches/demo/match-winner`);
 assert.equal(summary.status,503);
});

test('health returns the exact public contract and readiness reports Mongo separately',async()=>{
 const health=await fetch(`${origin}/api/health`);
 assert.equal(health.status,200);
 assert.deepEqual(await health.json(),{status:'ok'});
 const ready=await fetch(`${origin}/api/ready`);
 assert.equal(ready.status,503);
 assert.deepEqual(await ready.json(),{status:'not_ready',database:'disconnected'});
});

test('prediction window closes as soon as any delivery starts an over',()=>{
 const base={inningsStatus:'live',inningsInMatch:1,legalBalls:0,deliveriesInOver:0};
 assert.equal(isPredictionWindowOpen(base,1,1),true);
 assert.equal(isPredictionWindowOpen({...base,legalBalls:1,deliveriesInOver:1},1,1),false);
 assert.equal(isPredictionWindowOpen({...base,legalBalls:0,deliveriesInOver:1},1,1),false);
 assert.equal(isPredictionWindowOpen({...base,legalBalls:6,deliveriesInOver:0},1,2),true);
 assert.equal(isPredictionWindowOpen({...base,legalBalls:6,deliveriesInOver:0},1,1),false);
 assert.equal(isPredictionWindowOpen({...base,inningsStatus:'completed'},1,1),false);
});

test('chat rate limit permits five messages per user per ten seconds',()=>{
 const limit=createChatRateLimiter(),start=1_000_000;
 for(let index=0;index<5;index+=1)assert.equal(limit('fan-a',start+index).allowed,true);
 const blocked=limit('fan-a',start+5);
 assert.equal(blocked.allowed,false);
 assert.ok(blocked.retryAfterMs>0&&blocked.retryAfterMs<=10_000);
 assert.equal(limit('fan-b',start+5).allowed,true);
 assert.equal(limit('fan-a',start+10_001).allowed,true);
});

test('fan tokens cannot invoke admin-only match simulation',async()=>{
 const token=signAccessToken({id:'fan-1',name:'Fan',email:'fan@example.com',role:'fan'},process.env.JWT_SECRET);
 const response=await post('/api/matches/demo/simulate',{},token);
 assert.equal(response.status,403);
});

test('signup and login do not pretend to persist accounts without MongoDB',async()=>{
 const signup=await post('/api/auth/signup',{name:'Fan',email:'fan@example.com',password:'good-password-123'});
 assert.equal(signup.status,503);
 assert.match((await signup.json()).error,/database/i);
 const login=await post('/api/auth/login',{email:'fan@example.com',password:'good-password-123'});
 assert.equal(login.status,503);
});

test('signup validates fields before requiring database availability',async()=>{
 const response=await post('/api/auth/signup',{name:'',email:'not-an-email',password:'short'});
 assert.equal(response.status,400);
});

test('match assistant responds to greetings without requiring stats or provider access',async()=>{
 const response=await post('/api/matches/demo/ask',{question:'hi'});
 assert.equal(response.status,200);
 assert.match((await response.json()).answer,/following the live match/);
});

test('current score question returns live scoreboard state without model inference',async()=>{
 const response=await post('/api/matches/demo/ask',{question:'what is the current score'});
 assert.equal(response.status,200);
 assert.match((await response.json()).answer,/current score is \d+\/\d+ after \d+\.\d+ overs/);
});

test('top-scorer question answers from the current scorecard',async()=>{
 const response=await post('/api/matches/demo/ask',{question:'Who is the top scorer?'});
 assert.equal(response.status,200);
 const body=await response.json();
 assert.notEqual(body.refused,true);
 assert.match(body.answer,/leading scorer in this innings is .+ with \d+ runs from \d+ balls/i);
});

test('match assistant refuses predictions and questions absent from recorded data',async()=>{
 const response=await post('/api/matches/demo/ask',{question:'Who will win this match?'});
 assert.equal(response.status,200);
 const body=await response.json();
 assert.equal(body.refused,true);
 assert.match(body.answer,/only answer from recorded match data/i);

 const unknown=await post('/api/matches/demo/ask',{question:'What is the crowd temperature?'});
 assert.equal(unknown.status,200);
 const unknownBody=await unknown.json();
 assert.equal(unknownBody.refused,true);
 assert.match(unknownBody.answer,/only answer from recorded match data/i);
});
