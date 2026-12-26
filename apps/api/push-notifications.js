export const PUSH_EVENT_TYPES=Object.freeze(['wicket','boundary','innings-break']);

export function normalizePushEventTypes(value){
 if(value===undefined)return ['wicket'];
 if(!Array.isArray(value)||value.some(type=>!PUSH_EVENT_TYPES.includes(type)))return null;
 return [...new Set(value)];
}

export function notificationForDelivery(event){
 if(event.wicket){
  return {type:'wicket',title:'Wicket!',body:`${event.dismissedBatterName||event.batterName||'A wicket'} out — ${event.state.battingTeam} ${event.state.runs}/${event.state.wickets}.`};
 }
 if(event.state?.inningsInMatch===1&&event.state.inningsStatus==='completed'){
  const target=(event.state.runs||0)+1;
  return {
   type:'innings-break',
   title:'Innings break',
   body:`${event.state.battingTeam} finish at ${event.state.runs}/${event.state.wickets}. ${event.state.bowlingTeam} need ${target} to win.`
  };
 }
 if(event.runs===4||event.runs===6){
  return {
   type:'boundary',
   title:event.runs===6?'Six!':'Four!',
   body:`${event.batterName||'The batter'} hits ${event.runs===6?'a six':'a four'} — ${event.state.battingTeam} ${event.state.runs}/${event.state.wickets}.`
  };
 }
 return null;
}
