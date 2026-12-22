function numbersIn(value){
 return new Set((String(value).match(/\d+(?:\.\d+)?/g)||[]));
}

export function hasUnsupportedNumbers(answer,evidence){
 const verified=numbersIn(evidence);
 return [...numbersIn(answer)].some(number=>!verified.has(number));
}
