const model=process.env.GROQ_MODEL||'qwen/qwen3.8-27b';
const endpoint='https://api.groq.com/openai/v1/chat/completions';

export async function askAI(prompt,{timeout=15000}={}){
 if(process.env.GROQ_ENABLED==='false')throw new Error('Groq is disabled');
 const apiKey=process.env.GROQ_API_KEY;
 if(!apiKey)throw new Error('GROQ_API_KEY is not configured');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const response=await fetch(endpoint,{method:'POST',signal:controller.signal,headers:{'content-type':'application/json',authorization:`Bearer ${apiKey}`},body:JSON.stringify({model,messages:[{role:'user',content:prompt}],max_completion_tokens:256,reasoning_effort:'low'})});
  if(!response.ok){
   let detail='';
   try{const body=await response.json();if(typeof body.error?.message==='string')detail=body.error.message.slice(0,200)}catch{}
   const error=new Error(`Groq HTTP ${response.status}${detail?`: ${detail}`:''}`);
   if(response.status===429){
    const retryAfter=response.headers.get('retry-after'),retrySeconds=Number(retryAfter);
    const retryDate=retryAfter?Date.parse(retryAfter):NaN;
    error.retryAfterMs=Number.isFinite(retrySeconds)&&retrySeconds>0
     ?retrySeconds*1000
     :Number.isFinite(retryDate)?Math.max(1000,retryDate-Date.now()):60_000;
   }
   throw error;
  }
  const data=await response.json(),text=data.choices?.[0]?.message?.content?.trim();
  if(!text)throw new Error('Groq returned no text');
  return text;
 }finally{clearTimeout(timer)}
}

export const moderate=async(text)=>{
 const result=await askAI(`You moderate a cricket fan chat. Reply exactly ALLOW or BLOCK. Block abuse, slurs, threats, sexual content and harassment. Message: ${JSON.stringify(text)}`);
 const decision=result.trim().toUpperCase();
 if(!['ALLOW','BLOCK'].includes(decision))throw new Error('Invalid moderation result');
 return decision==='ALLOW';
};
