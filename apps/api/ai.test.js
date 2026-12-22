import test from 'node:test';
import assert from 'node:assert/strict';
import {askAI} from './ai.js';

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
  assert.equal(body.model,'openai/gpt-oss-20b');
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
