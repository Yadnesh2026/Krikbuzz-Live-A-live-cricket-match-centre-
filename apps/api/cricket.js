export const MAX_OVERS=50;
export const MAX_BOWLER_OVERS=10;

const squads={
 India:[
  ['Rohit Sharma',0.8,0],['Shubman Gill',0.78,0],['Virat Kohli',0.86,0],['Shreyas Iyer',0.75,0],
  ['KL Rahul',0.77,0],['Hardik Pandya',0.72,0.55],['Ravindra Jadeja',0.68,0.7],['Axar Patel',0.58,0.65],
  ['Kuldeep Yadav',0.38,0.82],['Jasprit Bumrah',0.32,0.95],['Mohammed Siraj',0.28,0.83]
 ],
 Australia:[
  ['Travis Head',0.82,0.15],['David Warner',0.8,0],['Steve Smith',0.84,0],['Marnus Labuschagne',0.78,0.2],
  ['Cameron Green',0.72,0.6],['Glenn Maxwell',0.7,0.7],['Alex Carey',0.68,0],['Mitchell Starc',0.48,0.9],
  ['Pat Cummins',0.42,0.88],['Adam Zampa',0.36,0.86],['Josh Hazlewood',0.3,0.9]
 ]
};

export const MATCH_PLAYERS=Object.freeze(Object.entries(squads).flatMap(([team,players])=>players.map(([name])=>({
 id:name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),name,team
}))));

const dismissalTypes=['bowled','caught','lbw','run-out','stumped','hit-wicket','obstructing-field','hit-ball-twice'];
const bowlerCreditedDismissals=new Set(['bowled','caught','lbw','stumped','hit-wicket']);
const shotDescriptions=new Set([
 'defensive block','leave outside off','beaten by the delivery','grounded drive',
 'flick into the leg side','push into a gap','cover drive','cut shot','pull shot',
 'lofted drive','lofted pull','slog sweep','no shot played','attempted run',
 'catchable shot','ball hits the stumps','ball strikes the pad','batter outside the crease',
 'batter hits own stumps','batter obstructs the field','ball struck twice',
 'no contact with bat or body',"ball strikes the batter's body"
]);
const fieldingActions=new Set([
 'fielder fields the ball cleanly','wicketkeeper collects the ball',
 'fielder retrieves and returns the ball','ball beats the fielder to the boundary',
 'ball clears the boundary','fielder completes the catch','run-out completed',
 'stumping completed by the wicketkeeper','no fielding action on the dismissal',
 'wicketkeeper gathers the wide','fielder retrieves the bye','fielder retrieves the leg-bye',
 'batter obstructs the fielder','fielder stops the second strike'
]);

const clampRandom=rng=>Math.min(0.999999,Math.max(0,rng()));
const oversText=balls=>`${Math.floor(balls/6)}.${balls%6}`;

function createBatter([name,battingSkill,bowlingSkill],index){
 return{id:`${name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}`,name,battingSkill,bowlingSkill,battingOrder:index+1,runs:0,ballsFaced:0,fours:0,sixes:0,status:index<2?'not-out':'did-not-bat',onStrike:false};
}

function createBowler(player){
 return{id:player.id,name:player.name,bowlingSkill:player.bowlingSkill,legalBalls:0,runsConceded:0,wickets:0,maidens:0,noBalls:0,wides:0,currentOverRuns:0};
}

function refreshPlayerStatus(state){
 for(const batter of state.batters){
  batter.onStrike=batter.id===state.strikerId;
  if(batter.id===state.strikerId||batter.id===state.nonStrikerId)batter.status='not-out';
 }
}

function makeInnings({seq=0,matchCycle=1,innings=1,target=null,firstInningsScore=null,lastResult=null}={},rng=Math.random){
 const inningsInMatch=((innings-1)%2)+1;
 const battingTeam=inningsInMatch===1?'India':'Australia';
 const bowlingTeam=inningsInMatch===1?'Australia':'India';
 const battingRoster=squads[battingTeam];
 const bowlers=squads[bowlingTeam].filter(([, ,skill])=>skill>0).map(createBatter).map(createBowler);
 const batterRoster=battingRoster.map(createBatter);
 const initialBowler=bowlers[Math.floor(clampRandom(rng)*bowlers.length)];
 const state={
  schemaVersion:1,matchKey:'demo',matchCycle,innings,inningsInMatch,status:'live',inningsStatus:'live',
  battingTeam,bowlingTeam,target,firstInningsScore,lastResult,
  runs:0,wickets:0,legalBalls:0,deliveriesInOver:0,seq,extras:{byes:0,legByes:0,noBalls:0,wides:0},
  batters:batterRoster,bowlers,strikerId:batterRoster[0].id,nonStrikerId:batterRoster[1].id,
  nextBatterIndex:2,currentBowlerId:initialBowler.id,recentBalls:[],latestCommentary:''
 };
 refreshPlayerStatus(state);
 return state;
}

export const emptyScore=()=>({runs:0,wickets:0,legalBalls:0,seq:0});

export function estimateChaseWinProbability(state){
 if(state.inningsInMatch!==2||!Number.isFinite(state.target))return null;
 const runsRequired=Math.max(0,state.target-state.runs);
 const ballsRemaining=Math.max(0,MAX_OVERS*6-state.legalBalls);
 const wicketsRemaining=Math.max(0,10-state.wickets);
 if(runsRequired===0)return 100;
 if(wicketsRemaining===0||ballsRemaining===0)return 0;
 const currentRunRate=state.legalBalls?state.runs/(state.legalBalls/6):5.5;
 const estimatedRunRate=state.legalBalls<12?5.5:currentRunRate*0.7+5.5*0.3;
 const requiredRunRate=runsRequired/(ballsRemaining/6);
 const logOdds=(estimatedRunRate-requiredRunRate)*0.55+(wicketsRemaining-5)*0.11;
 return Math.max(1,Math.min(99,Math.round(100/(1+Math.exp(-logOdds)))));
}

export function createMatchState(options={},rng=Math.random){
 return makeInnings(options,rng);
}

export function inningsComplete(state){
 return state.inningsStatus==='completed'||state.wickets>=10||state.legalBalls>=MAX_OVERS*6||
  (state.inningsInMatch===2&&Number.isFinite(state.target)&&state.runs>=state.target);
}

export function isPlayerOfMatchVotingOpen(state){
 return state?.status!=='completed'&&!(state?.inningsInMatch===2&&state?.inningsStatus==='completed');
}

export function matchComplete(state){
 return state.status==='completed';
}

export function nextMatchPhase(state,rng=Math.random){
 if(!inningsComplete(state))throw new Error('The current innings is not complete');
 if(state.inningsInMatch===1){
  return makeInnings({
   seq:state.seq,matchCycle:state.matchCycle,innings:state.innings+1,
   target:state.runs+1,firstInningsScore:state.runs,
   lastResult:state.lastResult
  },rng);
 }
 const result={
  winner:state.runs>=state.target?state.battingTeam:state.bowlingTeam,
  firstInningsScore:state.firstInningsScore,secondInningsScore:state.runs,
  matchCycle:state.matchCycle
 };
 return makeInnings({
  seq:state.seq,matchCycle:state.matchCycle+1,innings:state.innings+1,lastResult:result
 },rng);
}

export function publicMatchState(state){
 const currentBowler=state.bowlers.find(bowler=>bowler.id===state.currentBowlerId)||null;
 const ballsRemaining=Math.max(0,MAX_OVERS*6-state.legalBalls);
 const runsRequired=Number.isFinite(state.target)?Math.max(0,state.target-state.runs):null;
 const requiredRunRate=state.inningsInMatch===2&&runsRequired!==null&&ballsRemaining?
  Number((runsRequired/(ballsRemaining/6)).toFixed(2)):null;
 return{
  id:'demo',score:state.runs,status:state.status,inningsStatus:state.inningsStatus,matchCycle:state.matchCycle,
  innings:state.innings,inningsInMatch:state.inningsInMatch,battingTeam:state.battingTeam,
  bowlingTeam:state.bowlingTeam,target:state.target,firstInningsScore:state.firstInningsScore,
  winProbability:estimateChaseWinProbability(state),
  lastResult:state.lastResult,runs:state.runs,wickets:state.wickets,legalBalls:state.legalBalls,
  deliveriesInOver:Number.isInteger(state.deliveriesInOver)?state.deliveriesInOver:state.legalBalls%6,overs:oversText(state.legalBalls),runRate:runRate(state),
  ballsRemaining:state.inningsInMatch===2?ballsRemaining:null,
  runsRequired:state.inningsInMatch===2?runsRequired:null,requiredRunRate,
  extras:{byes:0,legByes:0,noBalls:0,wides:0,...state.extras},
  batters:state.batters.map(batter=>({...batter,strikeRate:batter.ballsFaced?Number((batter.runs/batter.ballsFaced*100).toFixed(2)):0})),
  bowlers:state.bowlers.map(bowler=>({...bowler,overs:oversText(bowler.legalBalls),economy:bowler.legalBalls?Number((bowler.runsConceded/(bowler.legalBalls/6)).toFixed(2)):0})),
  strikerId:state.strikerId,nonStrikerId:state.nonStrikerId,
  currentBowlerId:state.currentBowlerId,currentBowler:currentBowler?{
   ...currentBowler,overs:oversText(currentBowler.legalBalls),
   economy:currentBowler.legalBalls?Number((currentBowler.runsConceded/(currentBowler.legalBalls/6)).toFixed(2)):0
  }:null,
  nextBatter:state.batters[state.nextBatterIndex]?.name||null,latestCommentary:state.latestCommentary||'',
  recentBalls:state.recentBalls.map(({state:ballState,...ball})=>({...ball})),seq:state.seq
 };
}

function validateDelivery(input){
 const runs=input.runs??0;
 if(!Number.isInteger(runs)||runs<0||runs>6)throw new Error('Batter runs must be an integer from zero to six');
 const type=input.extraType||null;
 if(type&&!['wide','no-ball','bye','leg-bye'].includes(type))throw new Error('Invalid extra type');
 let extras=input.extras??input.extraRuns;
 let completedRuns=input.completedRuns;
 if(completedRuns===undefined){
  if(type==='wide'||type==='no-ball')completedRuns=Math.max(0,(extras??1)-1);
  else if(type==='bye'||type==='leg-bye')completedRuns=extras??0;
  else completedRuns=0;
 }
 if(extras===undefined){
  if(type==='wide')extras=1+completedRuns;
  else if(type==='no-ball')extras=1+completedRuns;
  else if(type==='bye'||type==='leg-bye')extras=completedRuns;
  else extras=0;
 }
 if(type==='wide'||type==='no-ball')extras=Math.max(extras,1+completedRuns);
 else if(type==='bye'||type==='leg-bye')extras=Math.max(extras,completedRuns);
 if(!Number.isInteger(extras)||extras<0)throw new Error('Extras must be a nonnegative integer');
 if(!Number.isInteger(completedRuns)||completedRuns<0)throw new Error('Completed runs must be a nonnegative integer');
 const wicket=Boolean(input.wicket);
 const dismissalType=wicket?(input.dismissalType||'bowled'):null;
 if(wicket&&!dismissalTypes.includes(dismissalType))throw new Error('Invalid dismissal type');
 if(wicket&&type==='no-ball'&&!['run-out','obstructing-field','hit-ball-twice'].includes(dismissalType))throw new Error('Invalid dismissal for a no-ball');
 if(wicket&&type==='wide'&&!['stumped','run-out','obstructing-field','hit-ball-twice'].includes(dismissalType))throw new Error('Invalid dismissal for a wide');
 if(type==='wide'&&runs!==0)throw new Error('Wide deliveries cannot score batter runs');
 if((type==='bye'||type==='leg-bye')&&runs!==0)throw new Error('Byes and leg-byes cannot score batter runs');
 const shotDescription=shotDescriptions.has(input.shotDescription)?input.shotDescription:null;
 const fieldingAction=fieldingActions.has(input.fieldingAction)?input.fieldingAction:null;
 return{runs,extraType:type,extras,completedRuns,wicket,dismissalType,dismissedBatter:input.dismissedBatter||'striker',shotDescription,fieldingAction};
}

function chooseNextBowler(state,rng){
 const options=state.bowlers.filter(bowler=>bowler.id!==state.currentBowlerId&&bowler.legalBalls<MAX_BOWLER_OVERS*6);
 if(!options.length)throw new Error('No eligible bowler is available for the next over');
 return options[Math.floor(clampRandom(rng)*options.length)];
}

export function scoreDelivery(state,input,rng=Math.random){
 if(inningsComplete(state))throw new Error('The innings is complete');
 const delivery=validateDelivery(input);
 const next={
  ...state,runs:state.runs+delivery.runs+delivery.extras,
  wickets:state.wickets+(delivery.wicket?1:0),legalBalls:state.legalBalls+(delivery.extraType==='wide'||delivery.extraType==='no-ball'?0:1),
  seq:state.seq+1,batters:state.batters.map(batter=>({...batter})),
  bowlers:state.bowlers.map(bowler=>({...bowler})),recentBalls:[...state.recentBalls]
 };
 const striker=next.batters.find(batter=>batter.id===state.strikerId);
 const nonStriker=next.batters.find(batter=>batter.id===state.nonStrikerId);
 const bowler=next.bowlers.find(player=>player.id===state.currentBowlerId);
 if(!striker||!nonStriker||!bowler)throw new Error('The active innings is missing a batter or bowler');

 const totalRuns=delivery.runs+delivery.extras;
 const legal=delivery.extraType!=='wide'&&delivery.extraType!=='no-ball';
 const faced=delivery.extraType!=='wide';
 striker.runs+=delivery.runs;
 if(faced)striker.ballsFaced++;
 if(delivery.runs===4)striker.fours++;
 if(delivery.runs===6)striker.sixes++;
 const bowlerExtras=delivery.extraType==='wide'||delivery.extraType==='no-ball'?delivery.extras:0;
 const conceded=delivery.runs+bowlerExtras;
 bowler.runsConceded+=conceded;
 bowler.currentOverRuns+=conceded;
 if(delivery.extraType==='wide')bowler.wides=(bowler.wides||0)+1;
 if(delivery.extraType==='no-ball')bowler.noBalls=(bowler.noBalls||0)+1;
 const extrasKey={wide:'wides','no-ball':'noBalls',bye:'byes','leg-bye':'legByes'}[delivery.extraType];
 if(extrasKey)next.extras={byes:0,legByes:0,noBalls:0,wides:0,...state.extras,[extrasKey]:(state.extras?.[extrasKey]||0)+delivery.extras};
 if(legal)bowler.legalBalls++;

 const dismissedId=delivery.wicket?(delivery.dismissedBatter==='non-striker'?nonStriker.id:striker.id):null;
 if(delivery.wicket){
  const dismissed=next.batters.find(batter=>batter.id===dismissedId);
  dismissed.status='out';dismissed.dismissalType=delivery.dismissalType;dismissed.onStrike=false;
  if(delivery.extraType!=='no-ball'&&bowlerCreditedDismissals.has(delivery.dismissalType))bowler.wickets++;
 }
 let runsForStrike=delivery.runs;
 if(delivery.extraType==='wide')runsForStrike=delivery.completedRuns;
 else if(delivery.extraType==='no-ball')runsForStrike+=delivery.completedRuns;
 else if(delivery.extraType==='bye'||delivery.extraType==='leg-bye')runsForStrike=delivery.extras;
 if(runsForStrike%2===1)[next.strikerId,next.nonStrikerId]=[next.nonStrikerId,next.strikerId];

 if(delivery.wicket){
  const incoming=next.batters[next.nextBatterIndex];
  if(incoming&&next.wickets<10){
   if(next.strikerId===dismissedId)next.strikerId=incoming.id;
   else if(next.nonStrikerId===dismissedId)next.nonStrikerId=incoming.id;
   incoming.status='not-out';next.nextBatterIndex++;
  }else{
   if(next.strikerId===dismissedId)next.strikerId=null;
   if(next.nonStrikerId===dismissedId)next.nonStrikerId=null;
  }
 }

 const over=Math.floor(state.legalBalls/6)+1;
 const deliveryInOver=(Number.isInteger(state.deliveriesInOver)?state.deliveriesInOver:state.legalBalls%6)+1;
 const ballNumber=legal?state.legalBalls%6+1:null;
 const overComplete=legal&&next.legalBalls%6===0;
 next.deliveriesInOver=overComplete?0:deliveryInOver;
 if(overComplete){
  if(bowler.currentOverRuns===0)bowler.maidens++;
  bowler.currentOverRuns=0;
  if(next.wickets<10&&next.legalBalls<MAX_OVERS*6){
   [next.strikerId,next.nonStrikerId]=[next.nonStrikerId,next.strikerId];
   next.currentBowlerId=chooseNextBowler(next,rng).id;
  }
 }
 refreshPlayerStatus(next);
 next.inningsStatus=next.wickets>=10||next.legalBalls>=MAX_OVERS*6||
  (next.inningsInMatch===2&&Number.isFinite(next.target)&&next.runs>=next.target)?'completed':'live';
 next.status=next.inningsInMatch===2&&next.inningsStatus==='completed'?'completed':'live';
 const currentBowler=next.bowlers.find(player=>player.id===state.currentBowlerId);
 const ball={
  type:'ball',seq:next.seq,matchId:'demo',matchCycle:next.matchCycle,innings:next.innings,
  inningsInMatch:next.inningsInMatch,over,ball:ballNumber,deliveryInOver,runs:delivery.runs,
  extras:delivery.extras,extraType:delivery.extraType,completedRuns:delivery.completedRuns,
  totalRuns,wicket:delivery.wicket,dismissalType:delivery.dismissalType,
  shotDescription:delivery.shotDescription,fieldingAction:delivery.fieldingAction,
  dismissedBatterId:dismissedId,dismissedBatterName:dismissedId?next.batters.find(batter=>batter.id===dismissedId)?.name:null,
  score:next.runs,wickets:next.wickets,legalBalls:next.legalBalls,overComplete,
  batterId:striker.id,batterName:striker.name,bowlerId:currentBowler.id,bowlerName:currentBowler.name,
  commentary:'Commentary generating…',ts:Date.now()
 };
 next.recentBalls=[...state.recentBalls.slice(-5),ball];
 next.latestCommentary=ball.commentary;
 ball.state=publicMatchState(next);
 return{...next,ball};
}

function describeSimulatedDelivery(outcome,state,roll){
 const variation=(state.seq+Math.floor(roll*1000))%3;
 let shotDescription,fieldingAction;
 if(outcome.wicket){
  const dismissal=outcome.dismissalType;
  if(dismissal==='caught'){shotDescription='catchable shot';fieldingAction='fielder completes the catch'}
  else if(dismissal==='run-out'){shotDescription='attempted run';fieldingAction='run-out completed'}
  else if(dismissal==='stumped'){shotDescription='batter outside the crease';fieldingAction='stumping completed by the wicketkeeper'}
  else if(dismissal==='bowled'){shotDescription='ball hits the stumps';fieldingAction='no fielding action on the dismissal'}
  else if(dismissal==='lbw'){shotDescription='ball strikes the pad';fieldingAction='no fielding action on the dismissal'}
  else if(dismissal==='hit-wicket'){shotDescription='batter hits own stumps';fieldingAction='no fielding action on the dismissal'}
  else if(dismissal==='obstructing-field'){shotDescription='batter obstructs the field';fieldingAction='batter obstructs the fielder'}
  else{shotDescription='ball struck twice';fieldingAction='fielder stops the second strike'}
 }else if(outcome.extraType==='wide'){
  shotDescription='no shot played';fieldingAction='wicketkeeper gathers the wide';
 }else if(outcome.extraType==='bye'){
  shotDescription='no contact with bat or body';fieldingAction='fielder retrieves the bye';
 }else if(outcome.extraType==='leg-bye'){
  shotDescription="ball strikes the batter's body";fieldingAction='fielder retrieves the leg-bye';
 }else if(outcome.runs===6){
  shotDescription=['lofted drive','lofted pull','slog sweep'][variation];fieldingAction='ball clears the boundary';
 }else if(outcome.runs===4){
  shotDescription=['cover drive','cut shot','pull shot'][variation];fieldingAction='ball beats the fielder to the boundary';
 }else if(outcome.runs>0){
  shotDescription=['grounded drive','flick into the leg side','push into a gap'][variation];fieldingAction='fielder retrieves and returns the ball';
 }else{
  shotDescription=['defensive block','leave outside off','beaten by the delivery'][variation];
  fieldingAction=variation===0?'fielder fields the ball cleanly':'wicketkeeper collects the ball';
 }
 return{...outcome,shotDescription,fieldingAction};
}

export function simulateDelivery(state,rng=Math.random){
 const roll=clampRandom(rng);
 const current=state.batters.find(batter=>batter.id===state.strikerId);
 const bowler=state.bowlers.find(player=>player.id===state.currentBowlerId);
 const battingSkill=current?.battingSkill??0.5,bowlingSkill=bowler?.bowlingSkill??0.5;
 const wicketChance=Math.min(0.08,Math.max(0.02,0.025+bowlingSkill*0.035+(0.65-battingSkill)*0.02));
 if(roll<wicketChance){
  const dismissalRoll=clampRandom(rng);
  const dismissalType=dismissalRoll<0.38?'caught':dismissalRoll<0.65?'bowled':dismissalRoll<0.84?'lbw':dismissalRoll<0.95?'run-out':'stumped';
  return describeSimulatedDelivery({runs:0,wicket:true,dismissalType},state,roll);
 }
 const playRoll=(roll-wicketChance)/(1-wicketChance);
 const boundaryChance=0.075+battingSkill*0.045;
 if(playRoll<0.28)return describeSimulatedDelivery({runs:0},state,roll);
 if(playRoll<0.61)return describeSimulatedDelivery({runs:1},state,roll);
 if(playRoll<0.75)return describeSimulatedDelivery({runs:2},state,roll);
 if(playRoll<0.765)return describeSimulatedDelivery({runs:3},state,roll);
 if(playRoll<0.765+boundaryChance*0.72)return describeSimulatedDelivery({runs:4},state,roll);
 if(playRoll<0.765+boundaryChance)return describeSimulatedDelivery({runs:6},state,roll);
 if(playRoll<0.94)return describeSimulatedDelivery({runs:1},state,roll);
 if(playRoll<0.96)return describeSimulatedDelivery({runs:0,extraType:'wide',extras:1},state,roll);
 if(playRoll<0.975)return describeSimulatedDelivery({runs:0,extraType:'no-ball',extras:1},state,roll);
 if(playRoll<0.987)return describeSimulatedDelivery({runs:0,extraType:'bye',extras:1+Math.floor(clampRandom(rng)*3)},state,roll);
 return describeSimulatedDelivery({runs:0,extraType:'leg-bye',extras:1+Math.floor(clampRandom(rng)*3)},state,roll);
}

export function runRate(score){
 return score.legalBalls?Number((score.runs/(score.legalBalls/6)).toFixed(2)):0;
}

export function predictionOutcome(predicted,totalRuns){
 const actual=totalRuns<=5?'0-5':totalRuns<=10?'6-10':'11+',rank={'0-5':0,'6-10':1,'11+':2};
 if(!(predicted in rank))throw new Error('Invalid prediction bucket');
 const distance=Math.abs(rank[predicted]-rank[actual]);
 return{actual,result:distance===0?'correct':distance===1?'adjacent':'miss',points:distance===0?10:distance===1?3:0};
}
