function numbersIn(value){
 return new Set((String(value).match(/\d+(?:\.\d+)?/g)||[]));
}

export function hasUnsupportedNumbers(answer,evidence){
 const verified=numbersIn(evidence);
 return [...numbersIn(answer)].some(number=>!verified.has(number));
}

export function parseEvidenceSelection(text,allowedIds){
 let ids;
 try{ids=JSON.parse(String(text).trim())}catch{throw new Error('AI fact selection was not valid JSON')}
 if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'))throw new Error('AI fact selection must be a JSON array of IDs');
 const allowed=new Set(allowedIds);
 if(ids.some(id=>!allowed.has(id)))throw new Error('AI selected a fact outside the current match evidence');
 return [...new Set(ids)];
}
