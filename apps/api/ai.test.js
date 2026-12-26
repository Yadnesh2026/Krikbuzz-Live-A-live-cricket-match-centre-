import test from 'node:test';
import assert from 'node:assert/strict';
import {askAI,moderateLocally,moderateWithFallback,selectGroundedFactIds} from './ai.js';

test('disabled Groq uses no provider request',async()=>{
 const previousEnabled=process.env.GROQ_ENABLED,previousKey=process.env.GROQ_API_KEY,originalFetch=globalThis.fetch;
 let requested=false;
 process.env.GROQ_ENABLED='false';
 process.env.GROQ_API_KEY='test-key';
 globalThis.fetch=async()=>{requested=true;throw new Error('fetch should not be called')};
 try{
  await assert.rejects(askAI('test'),/Groq is disabled/);
  assert.equal(requested,false);
 }finally{
  globalThis.fetch=originalFetch;
  if(previousEnabled===undefined)delete process.env.GROQ_ENABLED;else process.env.GROQ_ENABLED=previousEnabled;
  if(previousKey===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=previousKey;
 }
});





test('Groq API key is sent in a header and provider errors remain actionable',async()=>{
 const previousEnabled=process.env.GROQ_ENABLED,previousKey=process.env.GROQ_API_KEY,originalFetch=globalThis.fetch;
 process.env.GROQ_ENABLED='true';
 process.env.GROQ_API_KEY='test-key';
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(options.headers.authorization,'Bearer test-key');
  return new Response(JSON.stringify({error:{message:'API key not valid'}}),{status:403,headers:{'content-type':'application/json'}});
 };
 try{
  await assert.rejects(askAI('test'),error=>error.message==='Groq HTTP 403: API key not valid'&&!error.message.includes('test-key'));
 }finally{
  globalThis.fetch=originalFetch;
  if(previousEnabled===undefined)delete process.env.GROQ_ENABLED;else process.env.GROQ_ENABLED=previousEnabled;
  if(previousKey===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=previousKey;
 }
});

test('Groq requests can use a service-specific API key without replacing the shared key',async()=>{
 const previousEnabled=process.env.GROQ_ENABLED,previousKey=process.env.GROQ_API_KEY,originalFetch=globalThis.fetch;
 process.env.GROQ_ENABLED='true';
 process.env.GROQ_API_KEY='shared-test-key';
 globalThis.fetch=async(_url,options)=>{
  assert.equal(options.headers.authorization,'Bearer tactical-test-key');
  return new Response(JSON.stringify({choices:[{message:{content:'Tactical response.'}}]}),{status:200,headers:{'content-type':'application/json'}});
 };
 try{
  assert.equal(await askAI('test',{apiKey:'tactical-test-key'}),'Tactical response.');
  assert.equal(process.env.GROQ_API_KEY,'shared-test-key');
 }finally{
  globalThis.fetch=originalFetch;
  if(previousEnabled===undefined)delete process.env.GROQ_ENABLED;else process.env.GROQ_ENABLED=previousEnabled;
  if(previousKey===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=previousKey;
 }
});

test('Groq rate-limit errors expose a safe retry delay',async()=>{
 const previousEnabled=process.env.GROQ_ENABLED,previousKey=process.env.GROQ_API_KEY,originalFetch=globalThis.fetch;
 process.env.GROQ_ENABLED='true';
 process.env.GROQ_API_KEY='test-key';
 globalThis.fetch=async()=>new Response(JSON.stringify({error:{message:'Rate limit reached'}}),{
  status:429,headers:{'content-type':'application/json','retry-after':'12'}
 });
 try{
  await assert.rejects(askAI('test'),error=>error.message==='Groq HTTP 429: Rate limit reached'&&error.retryAfterMs===12000);
 }finally{
  globalThis.fetch=originalFetch;
  if(previousEnabled===undefined)delete process.env.GROQ_ENABLED;else process.env.GROQ_ENABLED=previousEnabled;
  if(previousKey===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=previousKey;
 }
});

test('Groq chat completion responses return assistant text',async()=>{
 const previousEnabled=process.env.GROQ_ENABLED,previousKey=process.env.GROQ_API_KEY,originalFetch=globalThis.fetch;
 process.env.GROQ_ENABLED='true';
 process.env.GROQ_API_KEY='test-key';
 globalThis.fetch=async(_url,options)=>{
  const body=JSON.parse(options.body);
  assert.equal(body.model,process.env.GROQ_MODEL||'qwen/qwen3.8-27b');
  assert.equal(body.reasoning_effort,'none');
  assert.equal(body.max_completion_tokens,96);
  assert.equal(body.messages[0].content,'Give one short cricket update.');
  return new Response(JSON.stringify({choices:[{message:{content:'A single is taken.'}}]}),{status:200,headers:{'content-type':'application/json'}});
 };
 try{
  assert.equal(await askAI('Give one short cricket update.'),'A single is taken.');
 }finally{
  globalThis.fetch=originalFetch;
  if(previousEnabled===undefined)delete process.env.GROQ_ENABLED;else process.env.GROQ_ENABLED=previousEnabled;
  if(previousKey===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=previousKey;
 }
});

test('chat moderation keeps a local fallback when Groq quota is exhausted',async()=>{
 const exhausted=async()=>{const error=new Error('Groq HTTP 429: Rate limit reached');error.retryAfterMs=60_000;throw error};
 assert.equal(await moderateWithFallback('Great cover drive!',exhausted),true);
 assert.equal(await moderateWithFallback('I will kill you',exhausted),false);
 assert.equal(moderateLocally('Nice shot, well played!'),true);
 assert.equal(moderateLocally('you are worthless'),false);
});

test('Groq Q&A can return only allowlisted fact IDs, never answer prose',async()=>{
 const previousEnabled=process.env.GROQ_ENABLED,previousKey=process.env.GROQ_API_KEY,originalFetch=globalThis.fetch;
 process.env.GROQ_ENABLED='true';process.env.GROQ_API_KEY='test-key';
 const candidates=[{id:'score',text:'Score is 89/2.'},{id:'run_rate',text:'Run rate is 8.22.'}];
 let responseText='["score"]';
 globalThis.fetch=async(_url,options)=>{
  assert.match(JSON.parse(options.body).messages[0].content,/never write answer prose/i);
  return new Response(JSON.stringify({choices:[{message:{content:responseText}}]}),{status:200,headers:{'content-type':'application/json'}});
 };
 try{
  assert.deepEqual(await selectGroundedFactIds('What is the score?',candidates),['score']);
  responseText='["winner"]';
  await assert.rejects(selectGroundedFactIds('Who won?',candidates),/outside the current match evidence/);
 }finally{
  globalThis.fetch=originalFetch;
  if(previousEnabled===undefined)delete process.env.GROQ_ENABLED;else process.env.GROQ_ENABLED=previousEnabled;
  if(previousKey===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=previousKey;
 }
});
