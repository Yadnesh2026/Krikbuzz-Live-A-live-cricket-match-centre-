import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {signAccessToken} from './auth.js';

process.env.NODE_ENV='test';
process.env.JWT_SECRET='route-test-signing-secret-that-is-at-least-thirty-two-bytes';
process.env.GROQ_ENABLED='false';
const {http}=await import('./server.js');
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
 assert.match((await response.json()).answer,/Krikbuzz match assistant/);
});

test('current score question returns live scoreboard state without model inference',async()=>{
 const response=await post('/api/matches/demo/ask',{question:'what is the current score'});
 assert.equal(response.status,200);
 assert.match((await response.json()).answer,/current score is \d+\/\d+ after \d+\.\d+ overs/);
});
