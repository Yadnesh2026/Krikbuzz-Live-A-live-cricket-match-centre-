import './style.css';
import './theme.css';
import {io} from 'socket.io-client';
import indiaFlag from './assets/india-flag.svg';
import australiaFlag from './assets/australia-flag.svg';
import mumbaiIndiansLogo from './assets/teams/mumbai-indians.png';
import chennaiSuperKingsLogo from './assets/teams/chennai-super-kings.png';
import melbourneStarsLogo from './assets/teams/melbourne-stars.png';
import sydneySixersLogo from './assets/teams/sydney-sixers.png';
import brisbaneHeatLogo from './assets/teams/brisbane-heat.png';
import afghanistanFlag from './assets/flags/afghanistan.svg';
import bangladeshFlag from './assets/flags/bangladesh.svg';
import englandFlag from './assets/flags/england.svg';
import irelandFlag from './assets/flags/ireland.svg';
import namibiaFlag from './assets/flags/namibia.svg';
import nepalFlag from './assets/flags/nepal.svg';
import netherlandsFlag from './assets/flags/netherlands.svg';
import newZealandFlag from './assets/flags/new-zealand.svg';
import pakistanFlag from './assets/flags/pakistan.svg';
import scotlandFlag from './assets/flags/scotland.svg';
import southAfricaFlag from './assets/flags/south-africa.svg';
import sriLankaFlag from './assets/flags/sri-lanka.svg';
import uaeFlag from './assets/flags/united-arab-emirates.svg';
import westIndiesFlag from './assets/flags/west-indies.svg';
import zimbabweFlag from './assets/flags/zimbabwe.svg';
import usaFlag from './assets/flags/usa.svg';
import rohitPortrait from './assets/players/rohit-sharma.jpg';
import shubmanPortrait from './assets/players/shubman-gill.jpg';
import travisPortrait from './assets/players/travis-head.jpg';
import warnerPortrait from './assets/players/david-warner.jpg';
import cameronPortrait from './assets/players/cameron-green.jpg';
import careyPortrait from './assets/players/alex-carey.jpg';
import { createTacticalRoom } from './tactical-room.js';

const API=(import.meta.env.VITE_API_URL||window.KRIKBUZZ_API_URL||(location.hostname==='localhost'||location.hostname==='127.0.0.1'?'http://127.0.0.1:4000':location.origin)).replace(/\/$/,'');let latest=0,latestCommentarySeq=0,selected='6-10',matchSnapshot=null,pushEnabled=false;const timelineEvents=new Map();let token=localStorage.getItem('krikbuzz_token')||'',currentUser=null;try{const saved=JSON.parse(localStorage.getItem('krikbuzz_user')||'null');if(saved&&typeof saved.name==='string'&&saved.name.trim()&&typeof saved.email==='string'&&saved.email.trim())currentUser=saved}catch{}if(!token||!currentUser){token='';currentUser=null;localStorage.removeItem('krikbuzz_token');localStorage.removeItem('krikbuzz_user')}const set=(id,v)=>{let e=document.getElementById(id);if(e)e.textContent=v};
const PUSH_EVENT_TYPES=['wicket','boundary','innings-break'];
let tacticalRoom;
function readPushEventTypes(){try{const stored=JSON.parse(localStorage.getItem('krikbuzz_push_event_types')||'null');if(Array.isArray(stored))return PUSH_EVENT_TYPES.filter(type=>stored.includes(type))}catch{}return['wicket']}
let pushEventTypes=readPushEventTypes();
function saveLocalPushEventTypes(){localStorage.setItem('krikbuzz_push_event_types',JSON.stringify(pushEventTypes))}
function createPages(){
 const main=document.querySelector('main'),oldLayout=document.querySelector('.layout'),footer=document.querySelector('footer');
 const hero=document.querySelector('.hero'),innings=oldLayout.querySelector('.innings-card'),otherBatters=oldLayout.querySelector('.other-batters-card'),bowling=oldLayout.querySelector('.bowling-card'),ballCard=document.getElementById('timeline').closest('.card');
 const prediction=document.getElementById('predictions'),leaderboard=document.getElementById('leaderboard'),community=document.getElementById('community'),assistant=document.querySelector('.assistant'),connection=document.querySelector('.connection');
 const host=document.createElement('div');host.id='page-host';
 function page(key,title,description,contentClass){
  const section=document.createElement('section');section.className='page-view';section.id=`view-${key}`;section.dataset.page=key;
  if(title||description){
   const heading=document.createElement('header');heading.className='page-heading';
   const titleElement=document.createElement('h1');titleElement.textContent=title;
   const summary=document.createElement('p');summary.textContent=description;
   heading.append(titleElement,summary);section.append(heading);
  }
  const content=document.createElement('div');content.className=contentClass;
  section.append(content);host.append(section);return content;
 }
 const home=page('home','','','home-page-content');
 const homeHero=document.createElement('section');homeHero.className='home-hero card';homeHero.innerHTML=`<div class="home-hero-glow"></div><div class="home-hero-copy"><p class="home-kicker">THE MATCH IS ALIVE</p><h1>Feel every<br><em>moment.</em></h1><p class="home-description">Live scores, sharp insights and a stadium full of fans. Stay in the game, ball by ball.</p><div class="home-actions"><button type="button" data-page-link="matches" class="home-primary">Watch live match <span>↗</span></button><button type="button" data-page-link="community" class="home-secondary">Join the community</button></div></div><div class="home-score-card"><div class="home-score-top"><span><i></i> ON THE FIELD</span><small id="home-venue">KRIKBUZZ LIVE</small></div><div class="home-team-line"><img id="home-bat-flag" src="./assets/india-flag.svg" alt=""><b id="home-bat-team">—</b><strong id="home-score">—</strong></div><div class="home-score-meta"><span id="home-overs">— overs</span><span>CRR <b id="home-rate">—</b></span></div><div class="home-versus">VS</div><div class="home-team-line"><img id="home-bowl-flag" src="./assets/australia-flag.svg" alt=""><b id="home-bowl-team">—</b><span class="home-bowling-label">BOWLING</span></div><div class="home-score-bottom"><span id="home-innings">—</span><span id="home-target">Live match</span></div></div><div class="stadium-lights" aria-hidden="true"><i></i><i></i><i></i><i></i></div></section>`;
 const homeGrid=document.createElement('div');homeGrid.className='home-grid';homeGrid.innerHTML=`<section class="card home-preview"><div class="section-title"><div><span class="bar"></span><h3>On the pitch</h3></div><button class="text-link" data-page-link="matches">FULL MATCH ↗</button></div><div id="home-players" class="home-players"><div class="list-state">Loading live players…</div></div><div class="home-balls-title">RECENT BALLS</div><div id="home-balls" class="home-balls"><span class="home-empty">Waiting for deliveries…</span></div><p id="home-commentary" class="home-commentary">Waiting for live commentary…</p></section><section class="card home-preview"><div class="section-title"><div><span class="bar"></span><h3>Make your call</h3></div><span class="prediction-state open">NEXT OVER</span></div><p id="home-prediction-question">Predict the next over’s runs.</p><div class="home-prediction-options"><button type="button" data-home-bucket="0-5" aria-pressed="false">0–5</button><button type="button" data-home-bucket="6-10" aria-pressed="true" class="selected">6–10</button><button type="button" data-home-bucket="11+" aria-pressed="false">11+</button></div><button id="home-predict-submit" class="submit">Lock prediction ↗</button><p class="home-scoring">10 exact · 3 adjacent · 0 incorrect</p><div class="home-mini-board"><b>Fan leaderboard</b><button class="text-link" data-page-link="leaderboard">TOP 5 ↗</button></div><div id="home-leaderboard" class="home-leaderboard"><div class="list-state">Loading leaderboard…</div></div></section><section class="card home-preview home-community-preview"><div class="section-title"><div><span class="bar"></span><h3>Inside the fan zone</h3></div><span class="online" id="home-online">Connecting…</span></div><div id="home-chat-preview" class="home-chat-preview"><div class="list-state">Loading real chat…</div></div><button class="submit" data-page-link="community">Join the conversation ↗</button></section><section class="card home-preview home-ai-preview"><div class="section-title"><div><span class="bar"></span><h3>Ask the Match</h3></div><span class="prediction-state open">AI ASSISTANT</span></div><p>Answers grounded in the live match data.</p><div class="home-ask-row"><input id="home-question" placeholder="Who is batting right now?" aria-label="Ask the match"><button id="home-ask-submit" aria-label="Ask question">↗</button></div><div class="home-ask-suggestions"><button type="button">Who is batting right now?</button><button type="button">What is the current score?</button></div><div id="home-answer" class="home-answer" aria-live="polite"></div></section>`;
 const homeSuggestions=homeGrid.querySelector('.home-ask-suggestions');
 ['Who is the top scorer?','Who is bowling right now?','What is the current run rate?','What happened on the last ball?'].forEach(text=>{const button=document.createElement('button');button.type='button';button.textContent=text;homeSuggestions?.append(button)});
 const homeBowler=document.createElement('div');homeBowler.id='home-bowler';homeBowler.className='home-bowler';homeBowler.setAttribute('role','group');homeBowler.setAttribute('aria-label','Current bowler');homeGrid.querySelector('.home-balls-title').before(homeBowler);
 home.append(homeHero,homeGrid);
 const navAlerts=document.getElementById('nav-alerts');
 const homeAskRow=home.querySelector('#home-ask-submit')?.parentElement;
 if(homeAskRow){const voice=document.createElement('button');voice.type='button';voice.id='home-ask-voice';voice.className='voice-ask-button';voice.setAttribute('aria-label','Ask using voice');voice.title='Ask using voice';voice.textContent='🎙';homeAskRow.insertBefore(voice,home.querySelector('#home-ask-submit'));}
 const notificationButton=document.createElement('button');notificationButton.type='button';notificationButton.id='match-alerts-toggle';notificationButton.className='match-alerts-toggle';notificationButton.innerHTML='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg>';navAlerts.append(notificationButton);
 const alertSettings=document.createElement('details');alertSettings.className='nav-alert-settings';const alertSummary=document.createElement('summary');alertSummary.setAttribute('aria-label','Alert preferences');alertSummary.title='Alert preferences';alertSummary.innerHTML='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h6m4 0h6M4 17h3m4 0h9"></path><circle cx="12" cy="7" r="2"></circle><circle cx="9" cy="17" r="2"></circle></svg>';const alertOptions=document.createElement('div');alertOptions.className='alert-preference-options';
 for(const [type,label] of [['wicket','Wickets'],['boundary','Boundaries (4s & 6s)'],['innings-break','Innings breaks']]){
  const option=document.createElement('label'),checkbox=document.createElement('input'),text=document.createElement('span');checkbox.type='checkbox';checkbox.name='push-event-type';checkbox.value=type;checkbox.checked=pushEventTypes.includes(type);text.textContent=label;option.append(checkbox,text);alertOptions.append(option);
 }
 const saveAlertPreferences=document.createElement('button');saveAlertPreferences.type='button';saveAlertPreferences.id='save-alert-preferences';saveAlertPreferences.textContent='Save choices';alertOptions.append(saveAlertPreferences);alertSettings.append(alertSummary,alertOptions);navAlerts.append(alertSettings);
 const alertStatus=document.createElement('p');alertStatus.id='match-alerts-status';alertStatus.className='alert-settings-status';alertStatus.setAttribute('role','status');alertStatus.setAttribute('aria-live','polite');navAlerts.append(alertStatus);
 const voiceStatus=document.createElement('p');voiceStatus.id='voice-status';voiceStatus.className='voice-status';voiceStatus.setAttribute('aria-live','polite');home.querySelector('.home-ai-preview')?.append(voiceStatus);
 const matches=page('matches','','','matches-page-content');
 matches.append(hero);
 const matchPanels=document.createElement('div');matchPanels.className='match-panels';const matchSide=document.createElement('div');matchSide.className='match-side';const matchLeft=document.createElement('div');matchLeft.className='match-left';matchPanels.append(matchLeft,matchSide);matchLeft.append(innings,otherBatters);matchSide.append(bowling,ballCard);
 const pulse=document.createElement('section');pulse.className='card match-pulse-card';
 const pulseHeading=document.createElement('div');pulseHeading.className='section-title';
 const pulseTitle=document.createElement('div'),pulseBar=document.createElement('span'),pulseName=document.createElement('h3'),pulseStatus=document.createElement('span');
 pulseBar.className='bar';pulseName.textContent='Match Pulse';pulseStatus.className='muted';pulseStatus.id='pulse-status';pulseStatus.textContent='CONNECTING';
 pulseTitle.append(pulseBar,pulseName);pulseHeading.append(pulseTitle,pulseStatus);
 const pulseStats=document.createElement('div');pulseStats.className='pulse-stats';pulseStats.id='pulse-stats';
 const pulsePlaceholder=document.createElement('p');pulsePlaceholder.className='pulse-placeholder';pulsePlaceholder.textContent='Waiting for live match data…';pulseStats.append(pulsePlaceholder);
 const chartHeading=document.createElement('div');chartHeading.className='pulse-chart-heading';
 const chartTitle=document.createElement('b'),chartCaption=document.createElement('span');
 chartTitle.textContent='RECENT MOMENTUM';chartCaption.textContent='RUNS PER OVER';
 chartHeading.append(chartTitle,chartCaption);
 const chart=document.createElement('div');chart.className='pulse-chart';chart.id='pulse-chart';chart.setAttribute('role','img');chart.setAttribute('aria-label','Recent runs per over');
 const chartPlaceholder=document.createElement('span');chartPlaceholder.className='pulse-chart-empty';chartPlaceholder.textContent='Scoring momentum will appear after the first delivery.';chart.append(chartPlaceholder);
 pulse.append(pulseHeading,pulseStats,chartHeading,chart);matchSide.append(pulse);
 const outlook=document.createElement('section');outlook.className='card outlook-card';outlook.innerHTML='<div class="section-title"><div><span class="bar"></span><h3>Match outlook</h3></div><span class="muted">LIVE DATA</span></div><div class="outlook-grid"><div><small>LAST OVER</small><b id="outlook-last-over">—</b><span id="outlook-last-wickets">Awaiting delivery data</span></div><div><small>CHASE EQUATION</small><b id="outlook-equation">—</b><span id="outlook-equation-note">Updated every ball</span></div><div><small>INNINGS PROJECTION</small><b id="outlook-projection">—</b><span>At current scoring rate</span></div></div><section id="win-probability-card" class="win-probability-card" hidden aria-live="polite"><div class="win-probability-heading"><div><small>LIVE CHASE ESTIMATE</small><b id="win-probability-chasing-team">—</b></div><strong id="win-probability-value">—%</strong></div><div id="win-probability-track" class="win-probability-track" role="img" aria-label="Estimated chance for chasing team"><span id="win-probability-fill"></span></div><div class="win-probability-teams"><span>Chasing side</span><b id="win-probability-defending-team">—</b><span>Defending side · <strong id="win-probability-defending-value">—%</strong></span></div><p>Model estimate based on the chase state; not an official forecast.</p></section>';
 const winProbability=outlook.querySelector('#win-probability-card');if(winProbability)hero.insertBefore(winProbability,hero.querySelector('.hero-bottom'));
 matches.append(matchPanels);
 const playerVoteCard=document.createElement('section');playerVoteCard.className='card player-vote-card';playerVoteCard.innerHTML='<div class="section-title"><div><span class="bar"></span><h3>Player of the Match</h3></div><span id="player-vote-total" class="muted">Loading votes…</span></div><p class="player-vote-intro">Choose the standout player. You can update your vote until the match ends.</p><div class="player-vote-controls"><label for="player-of-match-select">Your pick</label><select id="player-of-match-select"><option value="">Loading players…</option></select><button id="player-of-match-submit" class="submit" type="button">Save vote</button></div><p id="player-vote-feedback" class="player-vote-feedback" aria-live="polite">Loading live vote totals…</p><div id="player-of-match-results" class="player-of-match-results"></div>';
 matchLeft.append(playerVoteCard);
 const winnerVoteCard=document.createElement('section');winnerVoteCard.className='card winner-vote-card';winnerVoteCard.innerHTML='<div class="section-title"><div><span class="bar"></span><h3>Predict the winner</h3></div><span id="winner-vote-total" class="muted">Loading votes…</span></div><p class="player-vote-intro">Who will win this match? You can change your prediction until the match ends.</p><div id="winner-vote-options" class="winner-vote-options"></div><p id="winner-vote-feedback" class="player-vote-feedback" aria-live="polite">Loading match predictions…</p>';
 matchLeft.append(winnerVoteCard);
 matchLeft.append(outlook);
 const predictionsPage=page('predictions','Prediction centre','Read the match, back your call, and climb the fan leaderboard.','prediction-page');
 const predictionScore=document.createElement('section');predictionScore.className='card prediction-scoreboard';predictionScore.innerHTML=`<div class="pred-team"><span class="pred-team-flag" id="pred-batting-flag" role="img" aria-label="India national flag"><img src="${indiaFlag}" alt=""></span><div><small>BATTING</small><b id="pred-batting-name">Loading match…</b></div></div><div class="pred-live-score"><strong id="pred-score">—</strong><span id="pred-overs">— overs</span></div><div class="pred-team pred-away"><span class="pred-team-flag" id="pred-bowling-flag" role="img" aria-label="Australia national flag"><img src="${australiaFlag}" alt=""></span><div><small>BOWLING</small><b id="pred-bowling-name">—</b></div></div><div class="pred-next"><small>NEXT PREDICTION</small><b id="pred-next-over">Over —</b><span id="pred-countdown">Waiting for match…</span></div>`;
 predictionsPage.append(predictionScore);
 const predictionLayout=document.createElement('div');predictionLayout.className='prediction-action-layout';predictionLayout.append(prediction);
 prediction.classList.add('prediction-feature-card');
 const predictionStatus=document.createElement('span');predictionStatus.id='prediction-current-state';predictionStatus.className='prediction-state open';predictionStatus.textContent='OPEN';prediction.querySelector('.section-title')?.append(predictionStatus);
 const scoring=document.createElement('p');scoring.className='prediction-scoring-note';scoring.textContent='Scoring: 10 points for an exact bucket · 3 for an adjacent bucket · 0 if incorrect.';prediction.append(scoring);
 const strategy=document.createElement('aside');strategy.className='card prediction-guide';strategy.innerHTML='<div class="section-title"><div><span class="bar"></span><h3>Prediction guide</h3></div><span class="muted">HOW TO PLAY</span></div><p>Pick the total runs the batting side will score in the over. Extras count toward the total.</p><div class="guide-bucket"><span>0–5</span><div><b>Quiet over</b><small>A low-scoring six-ball spell</small></div></div><div class="guide-bucket"><span>6–10</span><div><b>Steady over</b><small>Consistent scoring through the over</small></div></div><div class="guide-bucket"><span>11+</span><div><b>Big over</b><small>Boundaries or a run-heavy spell</small></div></div><div class="guide-points"><b>10</b><span>Exact bucket</span><b>3</b><span>Adjacent bucket</span><b>0</b><span>Incorrect</span></div>';
 predictionLayout.append(strategy);predictionsPage.append(predictionLayout);
 const overview=document.createElement('div');overview.className='prediction-overview';overview.innerHTML='<section class="card performance-card"><div class="section-title"><div><span class="bar"></span><h3>My performance</h3></div><span id="prediction-login-hint" class="muted"></span></div><div class="performance-metrics"><div><small>POINTS</small><b id="my-points">—</b></div><div><small>ACCURACY</small><b id="my-accuracy">—</b></div><div><small>PREDICTIONS</small><b id="my-total">—</b></div></div></section><section class="card top-predictors"><div class="section-title"><div><span class="bar"></span><h3>Top predictors</h3></div><span class="muted">TOP 5</span></div><div id="prediction-top-five"></div></section><section class="card prediction-history"><div class="section-title"><div><span class="bar"></span><h3>My prediction history</h3></div><span class="muted">THIS MATCH</span></div><div id="prediction-history-list"></div></section></div>';
 predictionsPage.append(overview);
 const leaderboardPage=page('leaderboard','Leaderboard','See how fans are climbing the match-day rankings.','leaderboard-page');
 const leaderboardBanner=document.createElement('section');leaderboardBanner.className='leaderboard-banner';leaderboardBanner.innerHTML='<div class="leaderboard-banner-copy"><span class="leaderboard-kicker"><i></i> MATCH DAY · FAN RANKINGS</span><h2>Every prediction moves you up.</h2><p>Back your cricket instincts, earn points, and see where you stand against the fans.</p><a href="#page-predictions" data-page-link="predictions">Make a prediction <span aria-hidden="true">→</span></a></div><div class="leaderboard-banner-mark" aria-hidden="true"><span>🏆</span></div>';
 const leaderboardStats=document.createElement('div');leaderboardStats.className='leaderboard-stats';leaderboardStats.innerHTML='<div class="leaderboard-stat"><span class="leaderboard-stat-icon blue" aria-hidden="true">#</span><div><small>FANS ON THE BOARD</small><b id="leaderboard-fans">—</b></div></div><div class="leaderboard-stat"><span class="leaderboard-stat-icon gold" aria-hidden="true">✦</span><div><small>LEADER’S SCORE</small><b id="leaderboard-top-score">—</b></div></div><div class="leaderboard-stat"><span class="leaderboard-stat-icon green" aria-hidden="true">＋</span><div><small>EXACT CALL BONUS</small><b>10 <span>PTS</span></b></div></div>';
 leaderboard.querySelector('.section-title h3').textContent='Current standings';
 leaderboard.querySelector('.view').textContent='UPDATED EACH OVER';
 const leaderboardRows=document.createElement('div');leaderboardRows.id='leaderboard-rows';leaderboardRows.className='leaderboard-rows';const leaderboardLoading=leaderboard.querySelector('.list-state');if(leaderboardLoading)leaderboardRows.append(leaderboardLoading);leaderboard.append(leaderboardRows);
 leaderboardPage.append(leaderboardBanner,leaderboardStats,leaderboard);
 const communityPanels=page('community','Community','Chat with other fans and ask the match assistant.','community-panels');
 const fanStack=document.createElement('div');fanStack.className='fan-stack';fanStack.append(community);
 const activity=document.createElement('section');activity.className='card activity-card';activity.innerHTML='<div class="section-title"><div><span class="bar"></span><h3>Live match activity</h3></div><span class="live-text">● LIVE</span></div><div id="activity-feed" class="activity-feed"><div class="list-state">Waiting for live match events…</div></div>';
 const poll=document.createElement('section');poll.className='card fan-poll';poll.innerHTML='<div class="section-title"><div><span class="bar"></span><h3>Over poll</h3></div><span id="poll-state" class="prediction-state locked">LOADING</span></div><p id="poll-question">Loading the live over poll…</p><div id="poll-options" class="poll-options"></div><p id="poll-feedback" class="poll-feedback" aria-live="polite"></p>';fanStack.append(poll);
 const communitySide=document.createElement('div');communitySide.className='community-side-stack';communitySide.append(assistant,activity);communityPanels.append(fanStack,communitySide);
 const reactions=document.createElement('div');reactions.className='fan-reactions';reactions.setAttribute('aria-label','Quick fan reactions');['🔥','👏','🏏','💙','😮'].forEach(emoji=>{const button=document.createElement('button');button.type='button';button.textContent=emoji;button.setAttribute('aria-label',`Send ${emoji} reaction`);button.onclick=()=>{if(!token){openAuth('community');return}const input=document.getElementById('chatinput');input.value=emoji;document.getElementById('chatform').requestSubmit()};reactions.append(button)});community.querySelector('.chat-form')?.before(reactions);
 const suggestions=document.createElement('div');suggestions.className='ask-suggestions';suggestions.innerHTML='<span>TRY ASKING</span>';['Who is batting?','Who is the top scorer?','Who is bowling right now?','What is the current score?','What is the current run rate?','What happened on the last ball?','What happened in the last over?','How many runs are needed?'].forEach(text=>{const button=document.createElement('button');button.type='button';button.textContent=text;button.onclick=()=>{document.getElementById('question').value=text;document.getElementById('ask').click()};suggestions.append(button)});assistant.querySelector('.ask-row')?.before(suggestions);
 communityPanels.append(connection);
 const schedule=page('schedule','Cricket schedule','Upcoming fixtures and match times in your local timezone.','schedule-page');
 schedule.innerHTML='<div class="schedule-toolbar"><div class="schedule-window-note"><strong>Upcoming fixtures</strong><span>Men’s and women’s cricket · local times</span></div><label class="schedule-search"><span aria-hidden="true">⌕</span><input id="schedule-search" type="search" placeholder="Search teams, series or venue" aria-label="Search cricket fixtures"></label></div><div class="schedule-filters" role="group" aria-label="Fixture categories"><button type="button" data-schedule-category="all" class="active">All matches</button><button type="button" data-schedule-category="international">International</button><button type="button" data-schedule-category="t20-leagues">T20 leagues</button><button type="button" data-schedule-category="domestic">Domestic</button><button type="button" data-schedule-category="women">Women</button></div><div id="schedule-source-note" class="schedule-source-note" aria-live="polite"></div><div id="schedule-days" class="schedule-days"><div class="list-state">Loading verified fixtures…</div></div>';
 const detail=page('schedule-detail','Match details','Fixture information and local start time.','schedule-detail-page');
 detail.innerHTML='<button type="button" id="schedule-back" class="schedule-back">← Back to schedule</button><div id="schedule-detail-content"><div class="list-state">Loading fixture details…</div></div>';
 const tactical=page('tactical','Cricket Tactical Room','Live match intelligence and deterministic tactical insights.','tactical-room-page');
 tacticalRoom=createTacticalRoom(tactical,get);
 for(const mode of ['signin','signup']){
  const isSignup=mode==='signup',content=page(mode,isSignup?'Create your account':'Welcome back',isSignup?'Join the fan zone and make your match predictions.':'Sign in to chat, predict, and follow your fan profile.','auth-page');
  const story=document.createElement('aside');story.className='auth-story';story.innerHTML=`<span class="auth-story-kicker"><i></i> KRIKBUZZ LIVE</span><h2>${isSignup?'Be part of every ball.':'The match is waiting for you.'}</h2><p>${isSignup?'Follow the score, make your over predictions and join fans watching the same match.':'Your match centre is live. Pick up the score, predictions and fan conversation right where you left them.'}</p><div class="auth-story-points"><span><b>01</b> Ball-by-ball match updates</span><span><b>02</b> Predictions that score points</span><span><b>03</b> Live fan community</span></div>`;content.append(story);
  const card=document.createElement('section');card.className='auth-card';
  const form=document.createElement('form');form.dataset.authForm=mode;
  const addField=(name,labelText,type,autocomplete,minlength,maxlength)=>{const label=document.createElement('label'),input=document.createElement('input');label.append(document.createTextNode(labelText));input.name=name;input.type=type;input.autocomplete=autocomplete;input.required=true;input.maxLength=maxlength;if(minlength)input.minLength=minlength;label.append(input);form.append(label)};
  if(isSignup)addField('name','Name','text','name',1,80);
  addField('email','Email','email','email',0,254);addField('password','Password','password',isSignup?'new-password':'current-password',isSignup?8:0,72);
  const message=document.createElement('p');message.className='auth-message';message.setAttribute('role','status');message.setAttribute('aria-live','polite');
  const submit=document.createElement('button');submit.type='submit';submit.className='submit';submit.textContent=isSignup?'Create account →':'Sign in →';
  form.append(message,submit);
  const switchText=document.createElement('p'),switchLink=document.createElement('a');switchText.className='auth-switch';switchLink.href=`#page-${isSignup?'signin':'signup'}`;switchLink.dataset.pageLink=isSignup?'signin':'signup';switchLink.textContent=isSignup?'Sign in':'Create an account';switchText.append(document.createTextNode(isSignup?'Already have an account? ':'New to Krikbuzz? '),switchLink);
  card.append(form,switchText);content.append(card);
  const benefits=document.createElement('div');benefits.className='auth-benefit-strip';benefits.innerHTML='<div><span>01</span><b>Every ball, live</b><small>Follow the score as it happens.</small></div><div><span>02</span><b>Make your call</b><small>Predict an over and earn points.</small></div><div><span>03</span><b>Fans together</b><small>Join the match-day conversation.</small></div>';content.append(benefits);
 }
 oldLayout.remove();main.insertBefore(host,footer);
}
createPages();
const nav=document.getElementById('primary-nav'),navToggle=document.querySelector('.nav-toggle'),pageKeys=['home','matches','tactical','schedule','schedule-detail','predictions','leaderboard','community','signin','signup'];let authReturnPage='home';
let chatHistoryLoaded=false,pendingChatMessages=[],seenChatMessages=new Set(),selectedFixtureId='',scheduleFixtures=[],scheduleCategory='all',scheduleQuery='',scheduleCountdownTimer=null;
function setPage(key,scroll=false){
 if(key.startsWith('fixture-')){try{selectedFixtureId=decodeURIComponent(key.slice(8))}catch{selectedFixtureId=key.slice(8)}key='schedule-detail'}
 if(!pageKeys.includes(key))key='matches';
 document.querySelectorAll('.page-view').forEach(page=>{page.hidden=page.dataset.page!==key});
 const activeKey=key==='schedule-detail'?'schedule':key;
 document.querySelectorAll('.top nav a').forEach(link=>{const active=link.getAttribute('href')===`#${activeKey}`;link.classList.toggle('active',active);if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')});
 nav.classList.remove('open');navToggle.setAttribute('aria-expanded','false');navToggle.setAttribute('aria-label','Open navigation');
 const title={matches:'Matches',tactical:'Cricket Tactical Room',schedule:'Cricket Schedule', 'schedule-detail':'Match details',predictions:'Predictions',leaderboard:'Leaderboard',community:'Community',signin:'Sign in',signup:'Sign up'}[key];document.title=key==='home'?'Krikbuzz Live':`${title} — Krikbuzz Live`;
 if(key==='predictions')refreshPredictionCentre();
 if(key==='schedule')refreshSchedule();
 if(key==='schedule-detail')renderScheduleDetail();
 if(key==='tactical')tacticalRoom.activate();else tacticalRoom.deactivate();
 if(scroll)window.scrollTo({top:0,behavior:'smooth'});
}
function pageFromHash(){return location.hash.replace(/^#(?:page-)?/,'')||'home'}
function navigateTo(key){if(!pageKeys.includes(key)&&!key.startsWith('fixture-'))key='matches';if(location.hash!==`#page-${key}`)history.pushState({page:key},'',`#page-${key}`);setPage(key,true);if(key==='matches')void refreshPlayerOfMatch()}
function openAuth(returnTo=pageFromHash()){if(pageKeys.includes(returnTo)&&!['signin','signup'].includes(returnTo))authReturnPage=returnTo;navigateTo('signin')}
navToggle.onclick=()=>{const expanded=navToggle.getAttribute('aria-expanded')==='true';navToggle.setAttribute('aria-expanded',String(!expanded));navToggle.setAttribute('aria-label',expanded?'Open navigation':'Close navigation');nav.classList.toggle('open',!expanded)};
document.querySelectorAll('.top nav a[href^="#"]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();navigateTo(link.getAttribute('href').slice(1))}));
document.querySelectorAll('[data-page-link]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();navigateTo(link.dataset.pageLink)}));
window.addEventListener('popstate',()=>setPage(pageFromHash(),true));
window.addEventListener('hashchange',()=>setPage(pageFromHash(),true));
setPage(pageFromHash());
async function get(path,opts={}){let headers={'Content-Type':'application/json',...(opts.headers||{})};if(token&&!path.startsWith('/api/auth/'))headers.Authorization=`Bearer ${token}`;let r=await fetch(API+path,{...opts,headers}),d;try{d=await r.json()}catch{throw Error('The server returned an invalid response')}if(!r.ok){if(r.status===401&&token&&!path.startsWith('/api/auth/'))logout();throw Error(d.error||'Request failed')}return d}
function setProfileMenuOpen(open,restoreFocus=false){const trigger=document.querySelector('.profile-trigger'),menu=document.getElementById('profile-menu');if(!trigger||!menu)return;trigger.setAttribute('aria-expanded',String(open));menu.hidden=!open;if(restoreFocus)trigger.focus()}
document.addEventListener('click',event=>{const trigger=document.querySelector('.profile-trigger[aria-expanded="true"]');if(trigger&&!trigger.parentElement.contains(event.target))setProfileMenuOpen(false)});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&document.querySelector('.profile-trigger[aria-expanded="true"]'))setProfileMenuOpen(false,true)});
function updateUser(){setMatchAlertsLabel();void refreshPushStatus();const user=document.querySelector('.user');if(!user)return;user.replaceChildren();if(currentUser){const profile=document.createElement('div'),trigger=document.createElement('button'),avatar=document.createElement('span'),caret=document.createElement('span'),menu=document.createElement('div'),identity=document.createElement('div'),name=document.createElement('strong'),email=document.createElement('span'),logoutButton=document.createElement('button');profile.className='profile-control';trigger.type='button';trigger.className='profile-trigger';trigger.setAttribute('aria-label','Open profile menu');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls','profile-menu');avatar.className='profile-avatar';avatar.textContent=currentUser.name.trim().slice(0,1).toUpperCase();avatar.setAttribute('aria-hidden','true');caret.className='profile-caret';caret.setAttribute('aria-hidden','true');trigger.append(avatar,caret);menu.className='profile-menu';menu.id='profile-menu';menu.hidden=true;identity.className='profile-identity';name.textContent=currentUser.name;email.textContent=currentUser.email;identity.append(name,email);logoutButton.type='button';logoutButton.className='profile-logout';logoutButton.textContent='Log out';logoutButton.onclick=logout;menu.append(identity,logoutButton);trigger.onclick=()=>setProfileMenuOpen(trigger.getAttribute('aria-expanded')!=='true');profile.append(trigger,menu);user.append(profile);return}const signIn=document.createElement('a'),signUp=document.createElement('a');signIn.className=signUp.className='auth-link';signIn.href='#page-signin';signIn.dataset.pageLink='signin';signIn.textContent='Sign in';signUp.href='#page-signup';signUp.dataset.pageLink='signup';signUp.textContent='Sign up';[signIn,signUp].forEach(link=>link.addEventListener('click',event=>{event.preventDefault();const current=pageFromHash();if(!['signin','signup'].includes(current))authReturnPage=current;navigateTo(link.dataset.pageLink)}));user.append(signIn,signUp)}
function logout(){token='';currentUser=null;localStorage.removeItem('krikbuzz_token');localStorage.removeItem('krikbuzz_user');updateUser();navigateTo('matches')}
document.querySelectorAll('[data-auth-form]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const mode=form.dataset.authForm,fields=Object.fromEntries(new FormData(form)),message=form.querySelector('.auth-message'),button=form.querySelector('[type="submit"]');message.textContent='';button.disabled=true;try{const data=await get(`/api/auth/${mode==='signup'?'signup':'login'}`,{method:'POST',body:JSON.stringify(fields)});if(typeof data.token!=='string'||!data.user||typeof data.user.name!=='string'||typeof data.user.email!=='string')throw Error('The server returned an invalid sign-in response');token=data.token;currentUser=data.user;localStorage.setItem('krikbuzz_token',token);localStorage.setItem('krikbuzz_user',JSON.stringify(currentUser));form.reset();updateUser();navigateTo(authReturnPage)}catch(error){message.textContent=error instanceof TypeError?'Could not connect to the account service. Please try again.':error.message}finally{button.disabled=false}}));
function setCommentary(text){
 const container=document.getElementById('commentary-lines');if(!container)return;
 const commentary=(text||'').split(/\r?\n/).map(line=>line.trim().replace(/^(Maya|Ravi|AI):\s*/,'')).filter(Boolean).join(' ')||'Waiting for the next delivery.';
 const line=document.createElement('p'),speech=document.createElement('span');
 line.className='commentary-line';speech.textContent=commentary;line.append(speech);container.replaceChildren(line);
}
function setDeliveryContext(ball){
 const overs=scoreOvers(ball),position=deliveryPosition(ball),extra=ball.extraType?` · ${ball.extraType.replace(/-/g,' ').toUpperCase()}`:'';
 const context=`BALL ${position}${extra} · SCORE ${overs} OV`;
 set('commentary-delivery',context);
 set('timeline-label',`LIVE TIMELINE · ${context} · ${ball.bowlerName||'BOWLER'} TO ${ball.batterName||'BATTER'}`);
}
function setBallState(text){const list=document.getElementById('balls'),state=document.createElement('span');list.replaceChildren();state.className='ball-state';state.dataset.placeholder='true';state.textContent=text;list.append(state)}
function scoreOvers(ball){
 const state=ball.state||{},legalBalls=state.legalBalls??ball.legalBalls??0;
 return state.overs||`${Math.floor(legalBalls/6)}.${legalBalls%6}`;
}
function deliveryPosition(ball){
 if(Number.isInteger(ball.ball)&&ball.ball>0)return`${Math.max(0,(Number(ball.over)||1)-1)}.${ball.ball}`;
 const legalBalls=ball.state?.legalBalls??ball.legalBalls??0;
 return`${Math.floor(legalBalls/6)}.${legalBalls%6}`;
}
function eventResult(ball){
 if(ball.wicket)return`${(ball.dismissalType||'').replace(/-/g,' ').toUpperCase()||'WICKET'} · WICKET · +${ball.totalRuns??ball.runs??0} RUNS`;
 if(ball.extraType)return`${ball.extraType.replace(/-/g,' ').toUpperCase()} · +${ball.totalRuns??ball.extras??0}`;
 if(ball.runs===6)return'SIX';
 if(ball.runs===4)return'FOUR';
 if(ball.runs===0)return'DOT BALL';
 return`${ball.runs} RUN${ball.runs===1?'':'S'}`;
}
function eventContext(ball){
 const state=ball.state||{},legalBalls=state.legalBalls??ball.legalBalls??0;
 const score=state.runs??ball.score??0,wickets=state.wickets??ball.wickets??0;
 const overs=scoreOvers(ball);
 const rate=state.runRate??(legalBalls?Number((score/(legalBalls/6)).toFixed(2)):0);
 const context=Number.isFinite(state.requiredRunRate)
  ?[{className:'delivery-need',text:`NEED ${state.runsRequired} FROM ${state.ballsRemaining}`},{className:'delivery-rate',text:`RRR ${Number(state.requiredRunRate).toFixed(2)}`}]
  :[{className:'delivery-rate',text:`CRR ${Number(rate).toFixed(2)}`}];
 return{score,wickets,legalBalls,overs,context};
}
function makeDeliveryCard(ball){
 const card=document.createElement('article');card.className='delivery-card';card.dataset.seq=String(ball.seq);
 const heading=document.createElement('div');heading.className='delivery-card-heading';
 const number=document.createElement('span');number.className='delivery-number';
 const extra=ball.extraType?` · ${ball.extraType.replace(/-/g,' ').toUpperCase()} · EXTRA DELIVERY ${ball.deliveryInOver??'?'}`:'';
 number.textContent=`BALL ${deliveryPosition(ball)}${extra}`;
 const result=document.createElement('span');result.className='delivery-result';
 if(ball.wicket)result.classList.add('wicket');else if(ball.runs===4||ball.runs===6)result.classList.add('boundary');else if(ball.extraType)result.classList.add('extra');
 result.textContent=eventResult(ball);heading.append(number,result);
 const matchup=document.createElement('p');matchup.className='delivery-matchup';matchup.textContent=`${ball.bowlerName||'Bowler'} to ${ball.batterName||'Batter'}`;
 const details=document.createElement('div');details.className='delivery-details';
 const addDetail=(labelText,valueText)=>{
  const item=document.createElement('div'),label=document.createElement('b'),value=document.createElement('span');
  item.className='delivery-detail';label.className='delivery-detail-label';value.className='delivery-detail-value';
  label.textContent=labelText;value.textContent=valueText;item.append(label,value);details.append(item);
 };
 if(ball.shotDescription)addDetail('SHOT',ball.shotDescription);
 if(ball.fieldingAction)addDetail('FIELDING',ball.fieldingAction);
 const context=eventContext(ball),scoreline=document.createElement('div');scoreline.className='delivery-scoreline';
 const stats=[{className:'delivery-score-stat',text:`${context.score}/${context.wickets}`},{className:'delivery-overs-stat',text:`${context.overs} OV`},...context.context];
 stats.forEach(stat=>{const item=document.createElement('span');item.className=`delivery-stat ${stat.className}`;item.textContent=stat.text;scoreline.append(item)});
 const commentary=document.createElement('p');commentary.className='delivery-commentary';commentary.textContent=ball.commentary||'Commentary pending…';
 card.append(heading,matchup,details,scoreline,commentary);return card;
}
function renderTimeline(){
 const root=document.getElementById('balls');if(!root)return;
 if(!timelineEvents.size)return;
 const wasAtTop=root.scrollTop<=24,oldScrollTop=root.scrollTop,oldScrollHeight=root.scrollHeight;
 const events=[...timelineEvents.values()].sort((a,b)=>Number(b.seq)-Number(a.seq)),groups=[];
 for(const event of events){
  const key=`${event.matchCycle??1}:${event.innings??event.inningsInMatch??1}:${event.over??'?'}`;
  let group=groups[groups.length-1];
  if(!group||group.key!==key){group={key,events:[]};groups.push(group)}
  group.events.push(event);
 }
 root.replaceChildren(...groups.map(group=>{
  const section=document.createElement('section');section.className='over-group';
  const header=document.createElement('div');header.className='over-group-heading';
  const overNumber=Number(group.events[0].over)||1;
  const title=document.createElement('b');title.textContent=`OVER ${overNumber}`;
  const bowler=document.createElement('span');bowler.textContent=group.events[0].bowlerName||'Bowling unit';
  const runs=group.events.reduce((total,event)=>total+Number(event.totalRuns??event.runs??0),0);
  const wickets=group.events.filter(event=>event.wicket).length;
  const summary=document.createElement('small');summary.textContent=`${runs} RUN${runs===1?'':'S'} · ${wickets} WICKET${wickets===1?'':'S'}`;
  header.append(title,bowler,summary);section.append(header,...group.events.map(makeDeliveryCard));return section;
 }));
 root.scrollTop=wasAtTop?0:oldScrollTop+root.scrollHeight-oldScrollHeight;
}
function upsertTimeline(event,render=true){
 const seq=Number(event?.seq);if(!Number.isSafeInteger(seq))return;
 const previous=timelineEvents.get(seq);
 timelineEvents.set(seq,{...previous,...event,state:event.state||previous?.state});
 const ordered=[...timelineEvents.keys()].sort((a,b)=>a-b);
 ordered.slice(0,Math.max(0,ordered.length-120)).forEach(key=>timelineEvents.delete(key));
 if(render)renderTimeline();
}
function ordinal(value){return value===1?'1ST':value===2?'2ND':value===3?'3RD':`${value}TH`}
const playerPortraits={
 'Rohit Sharma':{
  image:rohitPortrait,
  source:'https://commons.wikimedia.org/wiki/File:Rohit_Sharma_November_2016_(cropped).jpg',
  credit:'Bollywood Hungama · CC BY 3.0'
 },
 'Shubman Gill':{
  image:shubmanPortrait,
  source:'https://commons.wikimedia.org/wiki/File:Shubman_Gill_2023_(cropped).jpg',
  credit:'Bollywood Hungama · CC BY 3.0'
 },
 'Travis Head':{
  image:travisPortrait,
  source:'https://commons.wikimedia.org/wiki/File:RSA_vs_AUS_Day_3-Travis_Head-1.jpg',
  credit:'EGilham · CC BY 4.0'
 },
 'David Warner':{
  image:warnerPortrait,
  source:'https://commons.wikimedia.org/wiki/File:DAVID_WARNER_(11704782453).jpg',
  credit:'NAPARAZZI · CC BY-SA 2.0'
 },
 'Cameron Green':{
  image:cameronPortrait,
  source:'https://commons.wikimedia.org/wiki/File:RSA_vs_AUS_Day_4-Cameron_Green-1.jpg',
  credit:'EGilham · CC BY-SA 4.0'
 },
 'Alex Carey':{
  image:careyPortrait,
  source:'https://commons.wikimedia.org/wiki/File:Alex_Carey_wicket-keeping_Ashes_2021_(cropped_2).jpg',
  credit:'WikiWanderer261 · CC BY-SA 4.0'
 }
};
const playerArticleTitles={
 'David Warner':'David Warner (cricketer)',
 'Steve Smith':'Steve Smith (cricketer)',
 'Cameron Green':'Cameron Green'
};
const portraitRequests=new Map();
async function findCommonsPortrait(name){
 const title=playerArticleTitles[name]||name;
 const summaryUrl=`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g,'_'))}`;
 const summaryResponse=await fetch(summaryUrl);
 if(!summaryResponse.ok)throw Error(`Wikipedia portrait lookup failed (${summaryResponse.status}) for ${name}`);
 const summary=await summaryResponse.json(),thumbnail=summary.thumbnail?.source;
 if(!thumbnail)return null;
 const thumbUrl=new URL(thumbnail),pathParts=thumbUrl.pathname.split('/'),thumbIndex=pathParts.indexOf('thumb');
 if(!thumbUrl.pathname.includes('/wikipedia/commons/'))return null;
 const fileName=decodeURIComponent(thumbIndex>=0?pathParts[thumbIndex+3]:pathParts[pathParts.length-1]||'');
 if(!fileName)return null;
 const fileTitle=`File:${fileName.replace(/_/g,' ')}`;
 const metadataUrl=new URL('https://commons.wikimedia.org/w/api.php');
 metadataUrl.search=new URLSearchParams({action:'query',titles:fileTitle,prop:'imageinfo',iiprop:'url|extmetadata',iiurlwidth:'120',format:'json',origin:'*'}).toString();
 const metadataResponse=await fetch(metadataUrl);
 if(!metadataResponse.ok)throw Error(`Wikimedia photo details failed (${metadataResponse.status}) for ${name}`);
 const metadata=await metadataResponse.json();
 const file=Object.values(metadata.query?.pages||{})[0]?.imageinfo?.[0];
 if(!file?.thumburl||!file.descriptionurl)return null;
 const license=(file.extmetadata?.LicenseShortName?.value||'').replace(/<[^>]*>/g,'').trim();
 if(!/^(CC BY(?:-SA)?(?:\s|$)|CC0\b|Public domain\b|GODL-India\b)/i.test(license))return null;
 const artist=(file.extmetadata?.Artist?.value||'Wikimedia contributor').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
 return{image:file.thumburl,source:file.descriptionurl,credit:`${artist} · ${license}`};
}
function getPlayerPortrait(name){
 if(playerPortraits[name])return Promise.resolve(playerPortraits[name]);
 if(!portraitRequests.has(name)){
  portraitRequests.set(name,findCommonsPortrait(name).catch(error=>{console.warn(`Could not load portrait for ${name}.`,error);return null}));
 }
 return portraitRequests.get(name);
}
function renderTeamFlag(id,team){
 const badge=document.getElementById(id);if(!badge)return;
 const teamName=String(team||'').trim().toLowerCase();
 const isIndia=teamName.includes('india'),isAustralia=teamName.includes('australia');
 const imageUrl=nationalFlagForTeam(team);
 const teamBlock=badge.closest('.team');
 teamBlock?.classList.toggle('team-india',isIndia);
 teamBlock?.classList.toggle('team-australia',isAustralia);
 badge.classList.toggle('india',isIndia);
 badge.classList.toggle('aus',isAustralia);
 badge.replaceChildren();
 badge.setAttribute('aria-label',`${team} national flag`);
 if(!imageUrl){badge.textContent='🏏';return}
 const image=document.createElement('img');image.src=imageUrl;image.alt='';badge.append(image);
}
function renderPredictionFlag(id,team){
 const badge=document.getElementById(id);if(!badge)return;
 const imageUrl=nationalFlagForTeam(team);
 badge.replaceChildren();
 if(!imageUrl){badge.textContent='🏏';badge.setAttribute('aria-label',`Flag unavailable for ${team}`);return}
 const image=document.createElement('img');image.src=imageUrl;image.alt='';
 badge.setAttribute('aria-label',`${team} national flag`);badge.append(image);
}
function makePortraitIcon(name,className){
 const initials=(name.match(/\b\w/g)||[]).slice(0,2).join('').toUpperCase(),portrait=playerPortraits[name]||null;
 const icon=document.createElement('a');icon.className=className;icon.href=portrait?.source||'#';icon.target='_blank';icon.rel='noopener noreferrer';icon.title=portrait?`${portrait.credit} · Open photo source and license`:'Loading licensed player portrait';icon.setAttribute('aria-label',portrait?`${name} photo by ${portrait.credit}. Open photo source and license.`:`Loading licensed portrait of ${name}.`);
 icon.dataset.portraitReady=portrait?'true':'false';
 icon.addEventListener('click',event=>{if(icon.dataset.portraitReady!=='true')event.preventDefault()});
 const image=document.createElement('img');image.alt='';image.loading='eager';image.referrerPolicy='no-referrer';
 const fallback=document.createElement('span');fallback.textContent=initials;fallback.className='photo-fallback';
 image.addEventListener('error',()=>{image.hidden=true;fallback.hidden=false});
 image.addEventListener('load',()=>{image.hidden=false;fallback.hidden=true});
 image.hidden=true;icon.append(image,fallback);
 if(portrait)image.src=portrait.image;
 else getPlayerPortrait(name).then(result=>{
  if(!icon.isConnected)return;
  if(!result){icon.title=`No licensed portrait available for ${name}`;icon.setAttribute('aria-label',`No licensed portrait available for ${name}.`);return}
  icon.href=result.source;icon.dataset.portraitReady='true';icon.title=`${result.credit} · Open photo source and license`;icon.setAttribute('aria-label',`${name} photo by ${result.credit}. Open photo source and license.`);
  image.src=result.image;
 });
 return icon;
}
function makeScorecardPlayerIdentity(name,photoClass,detail){
 const identity=document.createElement('span');identity.className='scorecard-player-identity';
 identity.append(makePortraitIcon(name,`${photoClass} player-photo scorecard-player-photo`));
 const copy=document.createElement('span');copy.className='scorecard-player-copy';
 const label=document.createElement('b');label.textContent=name;
 const status=document.createElement('small');status.className='scorecard-dismissal';status.textContent=detail;
 copy.append(label,status);identity.append(copy);return identity;
}
function makePlayerRow(batter,showStrikeStatus=false){
 const row=document.createElement('tr');row.className='scorecard-batter';
 const name=document.createElement('th');name.scope='row';name.className='scorecard-player-name';
 const detail=batter.status==='out'?(batter.dismissalType||'out').replace(/-/g,' '):batter.status==='did-not-bat'?'did not bat':showStrikeStatus&&batter.onStrike?'not out · striker':'not out';
 name.append(makeScorecardPlayerIdentity(batter.name,'player-icon',detail));row.append(name);
 const stats=batter.status==='did-not-bat'?['—','—','—','—','—']:[batter.runs,batter.ballsFaced,batter.fours||0,batter.sixes||0,Number(batter.strikeRate||0).toFixed(1)];
 for(const value of stats){const cell=document.createElement('td');cell.textContent=String(value);row.append(cell)}
 return row;
}
function makeBowlerRow(bowler,current=false){
 const row=document.createElement('tr');row.className='scorecard-bowler';
 const name=document.createElement('th');name.scope='row';name.className='scorecard-player-name';
 const hasBowled=current||Number(bowler.legalBalls||0)>0||Number(bowler.runsConceded||0)>0||Number(bowler.noBalls||0)>0||Number(bowler.wides||0)>0||Number(bowler.wickets||0)>0;
 name.append(makeScorecardPlayerIdentity(bowler.name,'bowler-icon',current?'now bowling':hasBowled?'bowled':'did not bowl'));row.append(name);
 const stats=hasBowled?[bowler.overs,bowler.maidens||0,bowler.runsConceded,bowler.wickets,bowler.noBalls||0,bowler.wides||0,Number(bowler.economy||0).toFixed(2)]:['—','—','—','—','—','—','—'];
 for(const value of stats){const cell=document.createElement('td');cell.textContent=String(value);row.append(cell)}
 return row;
}
function makeScorecardTable(className,labels,rows){
 const table=document.createElement('table');table.className=`scorecard-table ${className}`;
 const head=document.createElement('thead'),heading=document.createElement('tr');
 labels.forEach((label,index)=>{const cell=document.createElement('th');cell.scope='col';cell.textContent=label;if(index)cell.className='scorecard-number';heading.append(cell)});
 head.append(heading);const body=document.createElement('tbody');rows.forEach(row=>body.append(row));table.append(head,body);return table;
}
function makeScorecardSummaryRow(label,value,detail){
 const row=document.createElement('tr');row.className='scorecard-summary-row';const heading=document.createElement('th');heading.scope='row';heading.textContent=label;
 const score=document.createElement('td');score.textContent=value;const note=document.createElement('td');note.colSpan=4;note.textContent=detail;row.append(heading,score,note);return row;
}
function renderWinProbability(snapshot,isChase){
 const card=document.getElementById('win-probability-card'),probability=snapshot?.winProbability;
 if(!card)return;
 if(snapshot.inningsStatus==='completed'||snapshot.status==='completed'){card.hidden=true;return}
 card.hidden=false;
 const hasProbability=isChase&&Number.isFinite(probability),caption=card.querySelector('.win-probability-heading small'),note=card.querySelector('p');
 card.classList.toggle('is-pending',!hasProbability);
 if(caption)caption.textContent=hasProbability?'LIVE CHASE ESTIMATE':'WIN PROBABILITY';
 if(!hasProbability){
  set('win-probability-chasing-team','Available once the chase begins');set('win-probability-value','—');
  if(note)note.textContent='The live estimate will appear once the first innings target is set.';
  const fill=document.getElementById('win-probability-fill'),track=document.getElementById('win-probability-track');
  if(fill)fill.style.width='0%';
  if(track)track.setAttribute('aria-label','Win probability will be available once the chase begins');
  return;
 }
 const chance=Math.max(0,Math.min(100,Math.round(probability)));
 set('win-probability-chasing-team',snapshot.battingTeam||'Chasing side');set('win-probability-value',`${chance}%`);
 set('win-probability-defending-team',snapshot.bowlingTeam||'Defending side');set('win-probability-defending-value',`${100-chance}%`);
 const fill=document.getElementById('win-probability-fill'),track=document.getElementById('win-probability-track');
 if(fill)fill.style.width=`${chance}%`;
 if(track)track.setAttribute('aria-label',`Estimated chance: ${snapshot.battingTeam||'Chasing side'} ${chance}%, ${snapshot.bowlingTeam||'Defending side'} ${100-chance}%`);
}
function renderMatchPulse(snapshot){
 const statsContainer=document.getElementById('pulse-stats'),chart=document.getElementById('pulse-chart');
 if(!snapshot||!statsContainer||!chart)return;
 const isChase=snapshot.inningsInMatch===2&&Number.isFinite(snapshot.target);
 renderWinProbability(snapshot,isChase);
 const score=Number(snapshot.runs??snapshot.score??0),wickets=Number(snapshot.wickets??0);
 const legalBalls=Number(snapshot.legalBalls??0),overs=snapshot.overs||`${Math.floor(legalBalls/6)}.${legalBalls%6}`;
 const currentRate=Number(snapshot.runRate||0),wicketsLeft=Math.max(0,10-wickets);
 const isComplete=snapshot.inningsStatus==='completed'||snapshot.status==='completed';
 const stats=isChase?[
  ['SCORE',`${score}/${wickets}`,'CURRENT INNINGS'],
  ['NEED',String(Math.max(0,Number(snapshot.target)-score)),`TARGET ${snapshot.target}`],
  ['BALLS LEFT',String(snapshot.ballsRemaining??Math.max(0,300-legalBalls)),'INNINGS'],
  ['REQUIRED RATE',Number.isFinite(snapshot.requiredRunRate)?Number(snapshot.requiredRunRate).toFixed(2):'—','RUNS PER OVER'],
  ['CURRENT RATE',currentRate.toFixed(2),'RUNS PER OVER'],
  ['WICKETS LEFT',String(wicketsLeft),'IN HAND']
 ]:[
  ['SCORE',`${score}/${wickets}`,'CURRENT INNINGS'],
  ['OVERS',overs,'COMPLETED'],
  ['CURRENT RATE',currentRate.toFixed(2),'RUNS PER OVER'],
  [isComplete?'INNINGS TOTAL':'50-OVER PROJECTION',String(isComplete?score:(legalBalls?Math.round(currentRate*50):'—')),isComplete?'FINAL SCORE':'ESTIMATE AT CURRENT RATE'],
  ['WICKETS LEFT',String(wicketsLeft),'IN HAND']
 ];
 const events=(snapshot.recentBalls||[]).filter(event=>event.innings==null||event.innings===snapshot.innings),lastOver=events.filter(event=>Number(event.over)===Math.max(0,...events.map(x=>Number(x.over)||0))),lastRuns=lastOver.reduce((sum,event)=>sum+Number(event.totalRuns??(Number(event.runs||0)+Number(event.extras||0))),0),lastWickets=lastOver.filter(event=>event.wicket).length;
 document.getElementById('outlook-last-over').textContent=lastOver.length?`${lastRuns} runs`: '—';
 document.getElementById('outlook-last-wickets').textContent=lastOver.length?`${lastWickets} wicket${lastWickets===1?'':'s'} · over ${lastOver[0].over}`:'Awaiting delivery data';
 document.getElementById('outlook-equation').textContent=isChase?`${Math.max(0,Number(snapshot.target)-score)} off ${snapshot.ballsRemaining??Math.max(0,300-legalBalls)}`:`${score}/${wickets} after ${overs}`;
 document.getElementById('outlook-equation-note').textContent=isChase?`${Number.isFinite(snapshot.requiredRunRate)?snapshot.requiredRunRate.toFixed(2):'—'} required · ${wicketsLeft} wickets left`:`${wicketsLeft} wickets in hand`;
 document.getElementById('outlook-projection').textContent=isComplete?String(score):(legalBalls?String(Math.round(currentRate*50)):'—');
 document.getElementById('pulse-status').textContent=`${snapshot.battingTeam||'BATTING'} · ${isChase?'CHASE':'INNINGS '+(snapshot.inningsInMatch||1)}`;
 statsContainer.replaceChildren(...stats.map(([label,value,detail])=>{
  const item=document.createElement('div'),name=document.createElement('small'),number=document.createElement('strong'),caption=document.createElement('span');
  item.className='pulse-stat';name.textContent=label;number.textContent=value;caption.textContent=detail;
  item.append(name,number,caption);return item;
 }));
 const oversByNumber=new Map();
 timelineEvents.forEach(event=>{
  if(event.matchCycle!=null&&event.matchCycle!==snapshot.matchCycle)return;
  if(event.innings!=null&&event.innings!==snapshot.innings)return;
  const over=Number(event.over);if(!Number.isInteger(over)||over<1)return;
  const row=oversByNumber.get(over)||{over,runs:0,wickets:0,events:[]};
  row.runs+=Number(event.totalRuns??(Number(event.runs||0)+Number(event.extras||0)));
  if(event.wicket)row.wickets+=1;
  row.events.push(event);oversByNumber.set(over,row);
 });
 const recentOvers=[...oversByNumber.values()].sort((a,b)=>a.over-b.over).slice(-6);
 if(!recentOvers.length){
  const empty=document.createElement('span');empty.className='pulse-chart-empty';empty.textContent='Scoring momentum will appear after the first delivery.';
  chart.replaceChildren(empty);chart.setAttribute('aria-label','No recent over data');return;
 }
 const maxRuns=Math.max(1,...recentOvers.map(row=>row.runs));
 const activeOver=Math.floor(legalBalls/6)+1;
 chart.setAttribute('aria-label',`Runs per over: ${recentOvers.map(row=>`over ${row.over}, ${row.runs} runs`).join('; ')}`);
 chart.replaceChildren(...recentOvers.map(row=>{
  const column=document.createElement('div'),value=document.createElement('span'),track=document.createElement('div'),bar=document.createElement('i'),label=document.createElement('small');
  const live=row.over===activeOver&&!isComplete&&row.events.some(event=>!event.overComplete);
  column.className=`pulse-chart-column${live?' live-over':''}`;value.className='pulse-chart-value';track.className='pulse-chart-track';bar.className='pulse-chart-bar';label.className='pulse-chart-label';
  value.textContent=String(row.runs);bar.style.height=`${Math.max(4,Math.round(row.runs/maxRuns*58))}px`;
  bar.setAttribute('aria-hidden','true');track.append(bar);label.textContent=`O${row.over}`;
  const wicket=document.createElement('span');wicket.className='pulse-chart-wickets';wicket.textContent=row.wickets?`${row.wickets} W`:'';
  column.title=`Over ${row.over}: ${row.runs} runs${row.wickets?`, ${row.wickets} wicket${row.wickets===1?'':'s'}`:''}${live?' · in progress':''}`;
  column.append(value,track,label,wicket);return column;
 }));
}
function renderMatch(snapshot){
 if(!snapshot||typeof snapshot!=='object')return;
 try{localStorage.setItem('krikbuzz_last_match_state',JSON.stringify(snapshot))}catch{}
 const previousCycle=matchSnapshot?.matchCycle;
 matchSnapshot=snapshot;latest=Math.max(latest,Number(snapshot.seq)||0);
 if(previousCycle!=null&&previousCycle!==snapshot.matchCycle){void refreshPlayerOfMatch();void refreshMatchWinner()}
 const batting=snapshot.battingTeam||'Batting side',bowling=snapshot.bowlingTeam||'Bowling side';
 renderHomeMatch(snapshot);renderHomeBowler(snapshot);
 document.querySelector('.score-pair')?.classList.toggle('batting-right',batting==='India');
 set('score',snapshot.runs??snapshot.score??0);set('wickets',snapshot.wickets??0);set('overs',snapshot.overs||'0.0');set('rr',Number(snapshot.runRate||0).toFixed(2));
 set('batting-team',batting);set('bowling-team',bowling);set('batting-code','BATTING');set('bowling-code','BOWLING');set('score-team-label','CURRENT INNINGS');
 renderTeamFlag('batting-flag',batting);renderTeamFlag('bowling-flag',bowling);
 set('innings-team',`${batting.toUpperCase()} BATTING`);set('innings-label',`${ordinal(snapshot.inningsInMatch||1)} INNINGS`);
 set('opponent-score',snapshot.firstInningsScore==null?'—':snapshot.firstInningsScore);
 set('target-label',snapshot.target==null?'BOWLING':`TARGET ${snapshot.target}`);
 set('match-status',snapshot.status==='completed'?'INNINGS COMPLETE':`LIVE · MATCH ${snapshot.matchCycle||1}`);
 set('match-result',snapshot.lastResult?.winner?`${snapshot.lastResult.winner} won the previous match`:'');
 const batters=document.getElementById('batters'),otherBatterList=document.getElementById('other-batters');
 batters.replaceChildren();otherBatterList.replaceChildren();
 const roster=snapshot.batters||[],atCrease=roster.filter(batter=>batter.status==='not-out');
 const activeRows=atCrease.map(batter=>makePlayerRow(batter,true));
 if(!activeRows.length){const row=document.createElement('tr'),message=document.createElement('td');message.colSpan=6;message.textContent='No batters currently at the crease.';row.append(message);activeRows.push(row)}
 batters.append(makeScorecardTable('batting-scorecard',['Batter','R','B','4s','6s','SR'],activeRows));
 const batterRows=roster.map(batter=>makePlayerRow(batter));
 const batterRuns=roster.reduce((total,batter)=>total+Number(batter.runs||0),0),extras=snapshot.extras||{};
 const extrasTotal=Math.max(0,Number(snapshot.runs??snapshot.score??0)-batterRuns);
 const breakdownTotal=Number(extras.byes||0)+Number(extras.legByes||0)+Number(extras.noBalls||0)+Number(extras.wides||0);
 const extrasBreakdown=breakdownTotal===extrasTotal?`b ${extras.byes||0}, lb ${extras.legByes||0}, nb ${extras.noBalls||0}, w ${extras.wides||0}`:'Team extras';
 batterRows.push(makeScorecardSummaryRow('Extras',String(extrasTotal),extrasBreakdown));
 batterRows.push(makeScorecardSummaryRow('Total',`${snapshot.runs??snapshot.score??0}/${snapshot.wickets??0}`,`${snapshot.overs||'0.0'} overs · RR ${Number(snapshot.runRate||0).toFixed(2)}`));
 otherBatterList.append(makeScorecardTable('batting-scorecard',['Batter','R','B','4s','6s','SR'],batterRows));
 const bowlerList=document.getElementById('bowlers');bowlerList.replaceChildren();
 const bowlers=snapshot.bowlers||[];
 const bowlingRows=bowlers.map(bowler=>makeBowlerRow(bowler,bowler.id===snapshot.currentBowlerId));
 if(!bowlingRows.length){const row=document.createElement('tr'),message=document.createElement('td');message.colSpan=8;message.textContent='No bowling figures yet.';row.append(message);bowlingRows.push(row)}
 bowlerList.append(makeScorecardTable('bowling-scorecard',['Bowler','O','M','R','W','NB','WD','ECO'],bowlingRows));
 const recent=snapshot.recentBalls||[];
 recent.slice(-6).forEach(ball=>upsertTimeline(ball,false));
 renderTimeline();
 renderMatchPulse(snapshot);
 renderPredictionScoreboard(snapshot);
 const last=recent[recent.length-1];if(last){setDeliveryContext(last)}
 if(last?.commentary||snapshot.latestCommentary){latestCommentarySeq=Math.max(latestCommentarySeq,Number(last?.seq||snapshot.seq)||0);setCommentary(snapshot.latestCommentary||last.commentary)}
 const over=Math.floor((snapshot.legalBalls||0)/6)+1;
 const striker=roster.find(batter=>batter.id===snapshot.strikerId);
 const bowler=snapshot.currentBowler?.name;
 if(!last){set('commentary-delivery','WAITING FOR DELIVERY');set('timeline-label',`NEXT DELIVERY · ${snapshot.overs||'0.0'} OV · ${bowler||'BOWLER'} TO ${striker?.name||'BATTER'}`)}
 const predictionText=document.getElementById('prediction-question');if(predictionText)predictionText.textContent=`How many runs in ${batting}'s over ${over}?`;
}
function homeFlag(team){return /india/i.test(team)?indiaFlag:/australia/i.test(team)?australiaFlag:null}
function renderHomeMatch(s){set('home-bat-team',s.battingTeam||'—');set('home-bowl-team',s.bowlingTeam||'—');set('home-score',`${s.runs??s.score??0}/${s.wickets??0}`);set('home-overs',`${s.overs||'0.0'} overs`);set('home-rate',Number(s.runRate||0).toFixed(2));set('home-innings',`${s.inningsStatus==='completed'?'INNINGS COMPLETE':`INNINGS ${s.inningsInMatch||1} · LIVE`}`);set('home-target',Number.isFinite(s.target)?`TARGET ${s.target}`:'LIVE MATCH');set('home-venue',s.venue||'KRIKBUZZ LIVE');let a=homeFlag(s.battingTeam),b=homeFlag(s.bowlingTeam);if(a)document.getElementById('home-bat-flag').src=a;if(b)document.getElementById('home-bowl-flag').src=b;let players=document.getElementById('home-players');if(players){players.replaceChildren();let batters=(s.batters||[]).filter(x=>x.status==='not-out').slice(0,2);if(!batters.length)showListState(players,'Batting details unavailable.');batters.forEach(x=>{let row=document.createElement('div');row.className='home-player';let name=document.createElement('b'),runs=document.createElement('strong');name.textContent=x.name;runs.textContent=`${x.runs} (${x.ballsFaced})`;row.append(name,runs);players.append(row)})}}
function renderHomeBowler(snapshot){
 const box=document.getElementById('home-bowler'),bowler=snapshot.currentBowler;
 if(!box)return;
 box.replaceChildren();
 if(!bowler?.name)return;
 const badge=document.createElement('span'),copy=document.createElement('div'),label=document.createElement('span'),name=document.createElement('b'),stats=document.createElement('span');
 badge.className='home-bowler-badge';badge.textContent='B';badge.setAttribute('aria-hidden','true');
 copy.className='home-bowler-copy';label.className='home-bowler-label';label.textContent='CURRENT BOWLER';name.className='home-bowler-name';name.textContent=bowler.name;
 const economy=Number(bowler.economy);
 stats.className='home-bowler-stats';stats.textContent=`${bowler.overs||'—'} OV · ${bowler.wickets??'—'}/${bowler.runsConceded??'—'} · ECO ${Number.isFinite(economy)?economy.toFixed(2):'—'}`;
 copy.append(label,name);box.append(badge,copy,stats);box.setAttribute('aria-label',`Current bowler: ${bowler.name}. Figures: ${stats.textContent}`);
}
function renderHomeBall(ball){
 const box=document.getElementById('home-balls');if(!box)return;
 box.querySelector('.home-empty')?.remove();
 const extraType=String(ball.extraType||'').toLowerCase(),extraLabels={'no-ball':'NB','no ball':'NB',wide:'WD',bye:'B','leg-bye':'LB','leg bye':'LB'};
 const node=document.createElement('span');node.className=`home-ball${ball.wicket?' wicket':''}${ball.runs===4||ball.runs===6?' boundary':''}`;
 node.textContent=ball.wicket?'W':extraLabels[extraType]||String(ball.extraType||(ball.totalRuns??ball.runs??0));
 const over=`${ball.over}${ball.ball?'.'+ball.ball:''}`,outcome=ball.wicket?'Wicket':ball.extraType?String(ball.extraType).replace(/-/g,' '):`${ball.totalRuns??ball.runs??0} runs`;
 node.title=`${outcome} · Over ${over}`;node.setAttribute('aria-label',node.title);
 box.append(node);while(box.children.length>8)box.firstElementChild.remove();
 if(ball.commentary)set('home-commentary',ball.commentary);
}
function renderInningsSummary(summary){const card=document.getElementById('innings-summary-card'),list=document.getElementById('innings-summary-highlights');if(!card||!list||!Array.isArray(summary?.highlights)||summary.highlights.length!==3)return;set('innings-summary-title',`${summary.battingTeam||'Team'} innings wrap`);set('innings-summary-source',summary.source==='ai'?'AI SUMMARY':'MATCH DATA SUMMARY');list.replaceChildren();summary.highlights.forEach(highlight=>{const item=document.createElement('li');item.textContent=highlight;list.append(item)});card.hidden=false}
async function refreshInningsSummary(){try{const result=await get('/api/matches/demo/innings-summary');if(result.summaries?.length)renderInningsSummary(result.summaries[0])}catch(error){console.warn('Could not load innings summary.',error)}}
async function refreshHomeData(){try{let [board,chat]=await Promise.all([get('/api/matches/demo/leaderboard'),get('/api/matches/demo/chat')]);const top=document.getElementById('home-leaderboard'),preview=document.getElementById('home-chat-preview');if(top){top.replaceChildren();if(!board.length)showListState(top,'No scored predictions yet.');board.slice(0,5).forEach((u,i)=>{let row=document.createElement('div');row.className='home-rank';let rank=document.createElement('span'),name=document.createElement('b'),pts=document.createElement('strong');rank.textContent=`#${i+1}`;name.textContent=u.name;pts.textContent=`${u.points} pts`;row.append(rank,name,pts);top.append(row)})}if(preview){preview.replaceChildren();chat.slice(-3).forEach(addHomeChat);if(!chat.length)showListState(preview,'No fan messages yet. Be the first to join.')}}catch{set('home-commentary','Live previews are temporarily unavailable.')}}
const homeChatKeys=new Set();function addHomeChat(m){let box=document.getElementById('home-chat-preview');if(!box)return;let key=m.id||`${m.name}:${m.at}:${m.text}`;if(homeChatKeys.has(key))return;homeChatKeys.add(key);box.querySelector('.list-state')?.remove();let row=document.createElement('div');row.className='home-chat-line';let avatar=document.createElement('span'),text=document.createElement('p');avatar.textContent=(m.name||'F').slice(0,1).toUpperCase();text.textContent=`${m.name||'Fan'} · ${m.text}`;row.append(avatar,text);box.append(row);while(box.children.length>3)box.firstElementChild.remove()}
function renderBall(message){
 if(message?.type==='innings-summary'){renderInningsSummary(message.summary);return}
 if(message?.type==='match-state'){renderMatch(message.match);return}
 if(message?.type==='commentary'){
  const seq=Number(message.seq),delivery=timelineEvents.get(seq);
  if(delivery)upsertTimeline({...delivery,commentary:message.text},false);
  renderTimeline();
  if(seq>=latestCommentarySeq){latestCommentarySeq=seq;setCommentary(message.text)}
  return;
 }
 if(message?.type!=='ball')return;
 renderHomeBall(message);
 if(Number(message.seq)>latest)addMatchActivity(message);
 upsertTimeline(message,false);
 const isNew=Number(message.seq)>latest;
 if(isNew)latest=Number(message.seq);
 if(isNew)notifyMatchBall(message);
 if(isNew&&message.state)renderMatch(message.state);
 else if(isNew){
  set('score',message.score);set('wickets',message.wickets);set('overs',`${Math.floor((message.legalBalls||0)/6)}.${(message.legalBalls||0)%6}`);
  set('rr',(message.score/Math.max(1,(message.legalBalls||1)/6)).toFixed(2));
  setDeliveryContext(message);
 }
 if(isNew&&!message.state&&matchSnapshot)renderMatchPulse(matchSnapshot);
 renderTimeline();
 if(message.commentary&&Number(message.seq)>=latestCommentarySeq){latestCommentarySeq=Number(message.seq);setCommentary(message.commentary)}
 if(isNew&&message.overComplete){refreshLeaderboard();refreshPredictionCentre()}
 if(isNew&&message.overComplete)refreshFanPoll();
}
function addMatchActivity(ball){const feed=document.getElementById('activity-feed');if(!feed)return;feed.querySelector('.list-state')?.remove();let kind=ball.wicket?'WICKET':ball.runs===6?'SIX':ball.runs===4?'FOUR':ball.overComplete?'OVER COMPLETE':'';if(!kind)return;let row=document.createElement('article');row.className=`activity-item ${kind.toLowerCase().replace(' ','-')}`;let icon=document.createElement('span'),body=document.createElement('div'),title=document.createElement('b'),detail=document.createElement('small'),time=document.createElement('time');icon.textContent=kind==='WICKET'?'W':kind==='OVER COMPLETE'?'OV':String(ball.runs);title.textContent=kind;detail.textContent=`Over ${ball.over}${ball.ball?'.'+ball.ball:''} · ${ball.score}/${ball.wickets}`;time.textContent=new Date(ball.ts||Date.now()).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});body.append(title,detail);row.append(icon,body,time);feed.prepend(row);while(feed.children.length>10)feed.lastElementChild.remove()}
async function loadTimeline(){const since=Math.max(0,latest-120),history=await get(`/api/matches/demo/balls?since=${since}`);if(!Array.isArray(history.balls))throw Error('The server returned invalid ball history');history.balls.forEach(ball=>{upsertTimeline(ball,false);addMatchActivity(ball);renderHomeBall(ball)});renderTimeline();renderMatchPulse(matchSnapshot)}
async function init(){
 updateUser();registerOfflineShell();
 document.getElementById('balls').setAttribute('aria-live','off');document.getElementById('chatlog').setAttribute('aria-live','polite');document.getElementById('conn').setAttribute('role','status');
 document.getElementById('chatinput').setAttribute('aria-label','Chat message');document.getElementById('question').setAttribute('aria-label','Ask the match');document.getElementById('ask').setAttribute('aria-label','Ask question');
 setMatchAlertsLabel();set('conn','Connecting…');setBallState('Waiting…');
 try{renderMatch(await get('/api/matches/demo'));void refreshInningsSummary()}
 catch(error){let cached=null;try{cached=JSON.parse(localStorage.getItem('krikbuzz_last_match_state')||'null')}catch{}if(cached){renderMatch(cached);set('conn','Offline · showing last saved score')}else{set('conn','Match state unavailable');setBallState('Live feed unavailable')}console.warn('Could not load initial match state.',error)}
 try{await loadTimeline()}catch(error){console.warn('Could not load ball-by-ball history.',error);if(!timelineEvents.size)setBallState('Ball history unavailable. Showing the last saved score.')}
 const socket=io(API,{path:'/ws',query:{matchId:'demo',since:latest},reconnection:true});
 socket.on('connect',()=>set('conn','Connected'));socket.on('disconnect',()=>set('conn','Reconnecting…'));socket.on('connect_error',()=>set('conn','Connection failed'));
 socket.on('presence',event=>{const indicator=document.querySelector('.online');if(indicator)indicator.textContent=`${event.online} fans online`;set('home-online',`${event.online} fans online`)});
 socket.on('message',renderBall);socket.on('chat',handleLiveChat);socket.on('player-of-match-votes',renderPlayerOfMatch);socket.on('match-winner-votes',renderMatchWinner);
 refreshChat();refreshLeaderboard();refreshFanPoll();refreshHomeData();void refreshPlayerOfMatch();void refreshMatchWinner();
}
function showListState(container,text,error=false){const state=document.createElement('div');state.className=`list-state${error?' error':''}`;state.textContent=text;container.append(state)}
function localDateKey(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`}
function scheduleLocalDate(fixture){if(fixture.startAt){const date=new Date(fixture.startAt);if(!Number.isNaN(date.getTime()))return localDateKey(date)}return fixture.scheduledDate||''}
function scheduleStatus(fixture,now=Date.now()){const raw=String(fixture.providerStatus||'').toLowerCase();if(/\b(won|draw|no result|abandoned|cancelled|completed|finished|result)\b/.test(raw))return'COMPLETED';if(/\b(live|innings|stumps|in progress|break)\b/.test(raw))return'LIVE';return fixture.startAt&&new Date(fixture.startAt).getTime()<=now?'LIVE':'UPCOMING'}
const domesticTeamLogos=[['mumbai indians',mumbaiIndiansLogo],['chennai super kings',chennaiSuperKingsLogo],['melbourne stars',melbourneStarsLogo],['sydney sixers',sydneySixersLogo],['brisbane heat',brisbaneHeatLogo]];
const nationalTeamFlags=[['united arab emirates',uaeFlag],['new zealand',newZealandFlag],['south africa',southAfricaFlag],['west indies',westIndiesFlag],['united states',usaFlag],['afghanistan',afghanistanFlag],['australia',australiaFlag],['bangladesh',bangladeshFlag],['england',englandFlag],['india',indiaFlag],['ireland',irelandFlag],['namibia',namibiaFlag],['nepal',nepalFlag],['netherlands',netherlandsFlag],['pakistan',pakistanFlag],['scotland',scotlandFlag],['sri lanka',sriLankaFlag],['zimbabwe',zimbabweFlag],['usa',usaFlag]];
function nationalFlagForTeam(team){const key=String(team||'').trim().toLowerCase();return nationalTeamFlags.find(([name])=>key.includes(name))?.[1]||null}
function scheduleFlag(team){
 const key=String(team||'').trim().toLowerCase();
 const logo=domesticTeamLogos.find(([name])=>key.includes(name));
 if(logo){const img=document.createElement('img');img.src=logo[1];img.alt='';img.className='schedule-team-flag schedule-team-logo';return img}
 const flag=nationalFlagForTeam(key);
 if(flag){const img=document.createElement('img');img.src=flag;img.alt='';img.className='schedule-team-flag schedule-country-flag';return img}
 const span=document.createElement('span');span.className='schedule-team-flag';span.setAttribute('aria-hidden','true');span.textContent='🏏';return span
}
function scheduleTime(fixture){if(!fixture.startAt)return'Time to be confirmed';const time=new Date(fixture.startAt);if(Number.isNaN(time.getTime()))return'Time to be confirmed';return new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(time)}
function fixtureCountdownText(fixture,now=Date.now()){if(scheduleStatus(fixture,now)!=='UPCOMING'||!fixture.startAt)return'';let ms=Math.max(0,new Date(fixture.startAt).getTime()-now),days=Math.floor(ms/86400000);ms%=86400000;const hours=Math.floor(ms/3600000);ms%=3600000;const minutes=Math.floor(ms/60000);const seconds=Math.floor(ms%60000/1000);return days?`Starts in ${days}d ${hours}h`:`Starts in ${hours}h ${minutes}m ${seconds}s`}
function updateScheduleCountdowns(){document.querySelectorAll('[data-fixture-countdown]').forEach(node=>{const fixture=scheduleFixtures.find(item=>item.externalId===node.dataset.fixtureCountdown);node.textContent=fixture?fixtureCountdownText(fixture):''})}
function renderSchedule(){
 const host=document.getElementById('schedule-days');if(!host)return;
 const now=Date.now(),query=scheduleQuery.toLowerCase();
 const matches=scheduleFixtures.filter(fixture=>(scheduleCategory==='all'||fixture.category===scheduleCategory)&&`${fixture.name} ${fixture.seriesName} ${fixture.venue} ${(fixture.teams||[]).join(' ')}`.toLowerCase().includes(query)).sort((a,b)=>(a.startAt?new Date(a.startAt).getTime():Number.MAX_SAFE_INTEGER)-(b.startAt?new Date(b.startAt).getTime():Number.MAX_SAFE_INTEGER));
 host.replaceChildren();
 if(!matches.length){const state=document.createElement('div');state.className='schedule-empty';state.innerHTML='<span>🏏</span><h2>No sample fixtures match this view</h2><p>Choose another category or clear your search to see more sample matches.</p>';host.append(state);updateScheduleCountdowns();return}
 const days=new Map();for(const fixture of matches){const key=scheduleLocalDate(fixture)||'date-tbc';if(!days.has(key))days.set(key,[]);days.get(key).push(fixture)}
 for(const [dateKey,dayMatches] of days){
  const seriesGroups=new Map();for(const fixture of dayMatches){const series=fixture.seriesName||'Sample series';if(!seriesGroups.has(series))seriesGroups.set(series,[]);seriesGroups.get(series).push(fixture)}
  const title=dateKey==='date-tbc'?'Date to be confirmed':new Date(`${dateKey}T12:00:00`).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  const day=document.createElement('section');day.className='schedule-day';const dayHeading=document.createElement('header');dayHeading.className='schedule-day-heading';dayHeading.innerHTML=`<div><span class="schedule-day-kicker">MATCH DAY</span><h2>${title}</h2></div><span>${dayMatches.length} fixture${dayMatches.length===1?'':'s'}</span>`;day.append(dayHeading);
  for(const [series,fixtures] of seriesGroups){const block=document.createElement('section');block.className='schedule-series';const seriesTitle=document.createElement('h3');seriesTitle.textContent=series;block.append(seriesTitle);fixtures.forEach(fixture=>{const card=document.createElement('article');card.className='schedule-match-card';const meta=document.createElement('div');meta.className='schedule-match-meta';const format=document.createElement('span');format.textContent=String(fixture.format||'Cricket').toUpperCase();const sample=document.createElement('span');sample.className='schedule-sample-tag';sample.textContent='SAMPLE';const status=document.createElement('span');status.className=`schedule-status ${scheduleStatus(fixture,now).toLowerCase()}`;status.textContent=scheduleStatus(fixture,now);meta.append(format,sample,status);const names=document.createElement('div');names.className='schedule-teams';for(const team of fixture.teams||[]){const side=document.createElement('div');side.className='schedule-team';side.append(scheduleFlag(team));const text=document.createElement('b');text.textContent=team;side.append(text);names.append(side)}const info=document.createElement('div');info.className='schedule-match-info';const when=document.createElement('span');when.textContent=scheduleTime(fixture);const venue=document.createElement('span');venue.textContent=fixture.venue||'Venue to be confirmed';info.append(when,venue);const countdown=document.createElement('small');countdown.className='schedule-countdown';countdown.dataset.fixtureCountdown=fixture.externalId;countdown.textContent=fixtureCountdownText(fixture,now);const open=document.createElement('button');open.type='button';open.className='schedule-open';open.textContent='Match details →';open.onclick=()=>navigateTo(`fixture-${encodeURIComponent(fixture.externalId)}`);card.append(meta,names,info,countdown,open);block.append(card)});day.append(block)}
  host.append(day)
 }
 updateScheduleCountdowns()
}
async function refreshSchedule(){const host=document.getElementById('schedule-days');if(!host)return;host.replaceChildren();showListState(host,'Loading sample fixtures…');try{const result=await get('/api/fixtures');scheduleFixtures=Array.isArray(result.fixtures)?result.fixtures:[];const note=document.getElementById('schedule-source-note');note.replaceChildren();if(result.sample){const text=document.createElement('span');text.textContent='Sample schedule · example fixtures for testing only; these are not real-world matches.';note.append(text)}renderSchedule();if(scheduleCountdownTimer)clearInterval(scheduleCountdownTimer);scheduleCountdownTimer=setInterval(updateScheduleCountdowns,1000)}catch(error){host.replaceChildren();showListState(host,`Could not load the sample cricket schedule: ${error.message}`,true)}}
async function renderScheduleDetail(){const host=document.getElementById('schedule-detail-content');if(!host)return;host.replaceChildren();showListState(host,'Loading fixture details…');let fixture=scheduleFixtures.find(item=>item.externalId===selectedFixtureId);if(!fixture){try{fixture=await get(`/api/fixtures/${encodeURIComponent(selectedFixtureId)}`)}catch(error){host.replaceChildren();showListState(host,`Fixture details are unavailable: ${error.message}`,true);return}}host.replaceChildren();const article=document.createElement('article');article.className='schedule-detail-card';const series=document.createElement('span');series.className='schedule-day-kicker';series.textContent=fixture.seriesName||'Series details unavailable';const title=document.createElement('h2');title.textContent=fixture.name;const status=document.createElement('span');status.className=`schedule-status ${scheduleStatus(fixture).toLowerCase()}`;status.textContent=scheduleStatus(fixture);const teams=document.createElement('div');teams.className='schedule-detail-teams';(fixture.teams||[]).forEach(team=>{const block=document.createElement('div');block.append(scheduleFlag(team));const name=document.createElement('b');name.textContent=team;block.append(name);teams.append(block)});const details=document.createElement('dl');details.className='schedule-detail-facts';for(const [label,value] of [['Format',String(fixture.format||'Not provided').toUpperCase()],['Local start time',scheduleTime(fixture)],['Venue',fixture.venue||'Venue to be confirmed'],['Status',fixture.providerStatus||scheduleStatus(fixture)]]){const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;row.append(dt,dd);details.append(row)}const countdown=document.createElement('p');countdown.className='schedule-detail-countdown';countdown.dataset.fixtureCountdown=fixture.externalId;countdown.textContent=fixtureCountdownText(fixture);article.append(series,title,status,teams,details,countdown);if(Array.isArray(fixture.score)&&fixture.score.length){const scoreTitle=document.createElement('h3');scoreTitle.textContent='Live score';const scoreList=document.createElement('div');scoreList.className='schedule-score-list';fixture.score.forEach(innings=>{const line=document.createElement('p');line.textContent=`${innings.inning||innings.team||'Innings'}: ${innings.r??'—'}/${innings.w??'—'} (${innings.o??'—'} overs)`;scoreList.append(line)});article.append(scoreTitle,scoreList)}host.append(article);updateScheduleCountdowns()}
document.getElementById('schedule-search').addEventListener('input',event=>{scheduleQuery=event.target.value.trim();renderSchedule()});document.querySelectorAll('[data-schedule-category]').forEach(button=>button.onclick=()=>{scheduleCategory=button.dataset.scheduleCategory;document.querySelectorAll('[data-schedule-category]').forEach(item=>item.classList.toggle('active',item===button));renderSchedule()});document.getElementById('schedule-back').onclick=()=>navigateTo('schedule');
async function refreshLeaderboard(){const rowsContainer=document.getElementById('leaderboard-rows');if(!rowsContainer)return;rowsContainer.replaceChildren();showListState(rowsContainer,'Loading the latest standings…');try{const rows=await get('/api/matches/demo/leaderboard');if(!Array.isArray(rows))throw Error('The server returned invalid leaderboard data');rowsContainer.replaceChildren();set('leaderboard-fans',String(rows.length));set('leaderboard-top-score',rows.length?`${Number(rows[0].points||0).toLocaleString()} pts`:'—');if(!rows.length){const empty=document.createElement('div');empty.className='leaderboard-empty';empty.innerHTML='<span class="leaderboard-empty-icon" aria-hidden="true">🏏</span><h3>The leaderboard is waiting for its first score.</h3><p>Make a prediction for the live match. Earn points when your call is right, then come back and find your name here.</p><a href="#page-predictions" data-page-link="predictions">Go to predictions <span aria-hidden="true">→</span></a>';rowsContainer.append(empty);const link=empty.querySelector('[data-page-link]');link.addEventListener('click',event=>{event.preventDefault();navigateTo(link.dataset.pageLink)});return}const header=document.createElement('div');header.className='leaderboard-columns';header.innerHTML='<span>RANK</span><span>FAN</span><span>POINTS</span>';rowsContainer.append(header);rows.forEach((player,index)=>{const row=document.createElement('div');row.className=`leaderboard-row${index<3?` top-rank rank-${index+1}`:''}`;const rank=document.createElement('span'),avatar=document.createElement('span'),name=document.createElement('b'),fan=document.createElement('span'),points=document.createElement('strong');rank.className='leaderboard-rank';rank.textContent=String(index+1).padStart(2,'0');avatar.className='leaderboard-avatar';avatar.textContent=(player.name||'?').trim().slice(0,1).toUpperCase();name.className='leaderboard-name';name.textContent=player.name||'Fan';fan.className='leaderboard-fan';fan.append(avatar,name);points.className='leaderboard-points';points.textContent=`${Number(player.points||0).toLocaleString()} pts`;row.append(rank,fan,points);rowsContainer.append(row)})}catch{rowsContainer.replaceChildren();set('leaderboard-fans','—');set('leaderboard-top-score','—');showListState(rowsContainer,'The leaderboard is unavailable right now. Please try again later.',true)}}
function renderPredictionScoreboard(s){if(!s)return;const batting=s.battingTeam||'—',bowling=s.bowlingTeam||'—';set('pred-batting-name',batting);set('pred-bowling-name',bowling);renderPredictionFlag('pred-batting-flag',batting);renderPredictionFlag('pred-bowling-flag',bowling);set('pred-score',`${s.runs??s.score??0}/${s.wickets??0}`);set('pred-overs',`${s.overs||'0.0'} overs`);const legal=Number(s.legalBalls||0),over=Math.floor(legal/6)+1,overStarted=Number(s.deliveriesInOver||0)>0,open=legal%6===0&&!overStarted&&s.inningsStatus==='live';set('pred-next-over',`Over ${over}`);let rem=6-(legal%6);set('pred-countdown',open?'Predictions open now':overStarted?'Predictions locked for this over':`Locks at over start · ${rem*3}s est.`);let badge=document.getElementById('prediction-current-state'),button=document.getElementById('predict');if(badge){badge.className=`prediction-state ${open?'open':'locked'}`;badge.textContent=open?'OPEN':'LOCKED'}document.querySelectorAll('[data-bucket]').forEach(x=>x.disabled=!open);if(button)button.disabled=!open}
function formatPredictionStatus(p){if(p.settledAt||p.result&&p.result!=='pending')return{label:'SETTLED',result:p.result||'settled'};let now=Math.floor(Number(matchSnapshot?.legalBalls||0)/6)+1;return p.over<now?{label:'LOCKED',result:'Awaiting over result'}:{label:'OPEN',result:'Awaiting over start'}}
async function refreshPredictionCentre(){const top=document.getElementById('prediction-top-five'),history=document.getElementById('prediction-history-list');if(!top||!history)return;top.replaceChildren();history.replaceChildren();let leaderboard=[];try{leaderboard=await get('/api/matches/demo/leaderboard')}catch{}if(!leaderboard.length)showListState(top,'No scored predictors yet.');else leaderboard.slice(0,5).forEach((p,i)=>{let row=document.createElement('div');row.className='predictor-row';let rank=document.createElement('span'),name=document.createElement('b'),points=document.createElement('strong');rank.textContent=`0${i+1}`;name.textContent=p.name;points.textContent=`${p.points} pts`;row.append(rank,name,points);top.append(row)});if(!token){set('my-points','—');set('my-accuracy','—');set('my-total','—');set('prediction-login-hint','Sign in to view');showListState(history,'Sign in to see your prediction history.');return}set('prediction-login-hint','YOUR ACCOUNT');try{let rows=await get('/api/matches/demo/predictions');let own=rows.filter(p=>p.own);let settled=own.filter(p=>p.settledAt||p.result&&p.result!=='pending'),correct=own.filter(p=>p.result==='correct').length;set('my-points',String(own.reduce((n,p)=>n+Number(p.points||0),0)));set('my-accuracy',settled.length?`${Math.round(correct/settled.length*100)}%`:'—');set('my-total',String(own.length));if(!own.length){showListState(history,'No predictions yet. Make your first call above.');return}own.sort((a,b)=>b.over-a.over).slice(0,12).forEach(p=>{let row=document.createElement('div');row.className='history-row';let over=document.createElement('b'),bucket=document.createElement('span'),status=document.createElement('span'),points=document.createElement('strong'),st=formatPredictionStatus(p);over.textContent=`Over ${p.over}`;bucket.textContent=p.bucket;status.className=`prediction-state ${st.label.toLowerCase()}`;status.textContent=st.label;points.textContent=p.settledAt?`${p.points} pts · ${p.result}`:st.result;row.append(over,bucket,status,points);history.append(row)})}catch{showListState(history,'Prediction history is unavailable.',true)}}
document.querySelectorAll('[data-bucket]').forEach(b=>b.onclick=()=>{selected=b.dataset.bucket;document.querySelectorAll('[data-bucket]').forEach(x=>x.classList.toggle('selected',x===b))});document.getElementById('predict').onclick=async()=>{if(!token)return openAuth('predictions');if(!matchSnapshot)return set('predict','Match state is not available yet');try{const over=Math.floor((matchSnapshot.legalBalls||0)/6)+1;await get('/api/matches/demo/predictions',{method:'POST',body:JSON.stringify({innings:matchSnapshot.inningsInMatch,over,bucket:selected})});set('predict','Prediction locked ✓')}catch(e){set('predict',e.message)}};
document.querySelectorAll('[data-home-bucket]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-home-bucket]').forEach(x=>{const selected=x===b;x.classList.toggle('selected',selected);x.setAttribute('aria-pressed',String(selected))})});document.getElementById('home-predict-submit').onclick=async()=>{if(!token)return openAuth('predictions');if(!matchSnapshot)return;const choice=document.querySelector('[data-home-bucket].selected')?.dataset.homeBucket;if(!choice)return set('home-prediction-question','Choose a run bucket first.');try{await get('/api/matches/demo/predictions',{method:'POST',body:JSON.stringify({innings:matchSnapshot.inningsInMatch,over:Math.floor(matchSnapshot.legalBalls/6)+1,bucket:choice})});set('home-prediction-question','Your prediction is locked in.');document.getElementById('home-predict-submit').disabled=true}catch(e){set('home-prediction-question',e.message)}};document.querySelectorAll('.home-ask-suggestions button').forEach(b=>b.onclick=()=>{document.getElementById('home-question').value=b.textContent;document.getElementById('home-ask-submit').click()});document.getElementById('home-question').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();document.getElementById('home-ask-submit').click()}});document.getElementById('home-ask-submit').onclick=async()=>{const q=document.getElementById('home-question').value.trim();if(!q)return;set('home-answer','Thinking…');try{set('home-answer',(await get('/api/matches/demo/ask',{method:'POST',body:JSON.stringify({question:q})})).answer)}catch(e){set('home-answer',e.message)}};
document.getElementById('chatform').onsubmit=async e=>{e.preventDefault();if(!token)return openAuth('community');let input=document.getElementById('chatinput'),text=input.value.trim();if(!text)return;try{let m=await get('/api/matches/demo/chat',{method:'POST',body:JSON.stringify({text})});input.value='';addChat(m)}catch(err){input.setCustomValidity(err.message);input.reportValidity();input.oninput=()=>input.setCustomValidity('')}};
function chatMessageKey(m){return m.id||`${m.at||''}:${m.name||''}:${m.text||''}`}
function addChat(m){let box=document.getElementById('chatlog'),key=chatMessageKey(m);if(seenChatMessages.has(key))return;seenChatMessages.add(key);box.querySelector('.list-state:not(.error)')?.remove();let row=document.createElement('div');row.className=`msg${m.userId===currentUser?.id?' own':''}`;let av=document.createElement('span');av.className='chat-avatar';av.textContent=(m.name||'?').trim().slice(0,1).toUpperCase();let d=document.createElement('div'),b=document.createElement('b'),small=document.createElement('small'),p=document.createElement('p');b.textContent=m.name||'Fan';let at=m.at||m.createdAt;small.textContent=at?` · ${new Date(at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}`:' · now';b.append(small);p.textContent=m.text;d.append(b,p);row.append(av,d);box.append(row);box.scrollTop=box.scrollHeight}
function handleLiveChat(message){addHomeChat(message);if(!chatHistoryLoaded){pendingChatMessages.push(message);return}addChat(message)}
async function refreshChat(){const box=document.getElementById('chatlog');box.replaceChildren();showListState(box,'Loading chat…');try{const history=await get('/api/matches/demo/chat');box.replaceChildren();history.forEach(addChat);chatHistoryLoaded=true;pendingChatMessages.forEach(addChat);pendingChatMessages=[];if(!box.children.length)showListState(box,'No messages yet. Start the conversation.')}catch{box.replaceChildren();showListState(box,'Chat is unavailable right now.',true);chatHistoryLoaded=true;pendingChatMessages.forEach(addChat);pendingChatMessages=[]}}
async function refreshFanPoll(){const question=document.getElementById('poll-question'),options=document.getElementById('poll-options'),stateBadge=document.getElementById('poll-state');if(!question||!options)return;try{const poll=await get('/api/matches/demo/poll');question.textContent=poll.question;stateBadge.textContent=poll.status;stateBadge.className=`prediction-state ${poll.status.toLowerCase()}`;options.replaceChildren();poll.options.forEach(item=>{let button=document.createElement('button');button.type='button';button.className=`poll-option${poll.myVote===item.option?' voted':''}`;button.disabled=poll.status!=='OPEN'||Boolean(poll.myVote);let label=document.createElement('b'),count=document.createElement('small');label.textContent=item.option;count.textContent=`${item.votes} vote${item.votes===1?'':'s'}`;button.append(label,count);button.onclick=async()=>{try{await get('/api/matches/demo/poll/vote',{method:'POST',body:JSON.stringify({option:item.option})});set('poll-feedback','Vote recorded');refreshFanPoll()}catch(e){set('poll-feedback',e.message);refreshFanPoll()}};options.append(button)})}catch(e){question.textContent=token?'Poll unavailable right now.':'Sign in to join the live over poll.';options.replaceChildren();if(stateBadge){stateBadge.textContent='SIGN IN';stateBadge.className='prediction-state locked'}}}
function renderPlayerOfMatch(data){
 const select=document.getElementById('player-of-match-select'),results=document.getElementById('player-of-match-results'),submit=document.getElementById('player-of-match-submit');
 if(!select||!results||!submit||!Array.isArray(data?.players))return;
 const previous=select.value,hasMyVote=Object.prototype.hasOwnProperty.call(data,'myVote');
 select.replaceChildren();const prompt=document.createElement('option');prompt.value='';prompt.textContent='Choose a player';select.append(prompt);
 data.players.forEach(player=>{const option=document.createElement('option');option.value=player.id;option.textContent=`${player.name} · ${player.team}`;select.append(option)});
 select.value=hasMyVote?(data.myVote||''):previous;
 const total=Number(data.totalVotes)||0;set('player-vote-total',`${total} vote${total===1?'':'s'}`);
 select.disabled=!data.votingOpen;submit.disabled=!data.votingOpen;
 if(hasMyVote){
  set('player-vote-feedback',!data.votingOpen?'Voting is closed for this match.':data.myVote?'Your vote is saved. You can change it until the match ends.':token?'Choose a player and cast your vote.':'Sign in to cast a vote.');
 }
 if(!data.votingOpen)set('player-vote-feedback','Voting is closed for this match.');
 const leaders=data.players.filter(player=>Number(player.votes)>0).sort((a,b)=>Number(b.votes)-Number(a.votes)||a.name.localeCompare(b.name)).slice(0,5);
 results.replaceChildren();
 if(!leaders.length){showListState(results,'No votes yet. Be the first to choose a standout player.');return}
 leaders.forEach(player=>{const row=document.createElement('div'),identity=document.createElement('span'),name=document.createElement('b'),team=document.createElement('small'),votes=document.createElement('strong');row.className='player-vote-result';name.textContent=player.name;team.textContent=player.team;votes.textContent=`${player.votes} vote${player.votes===1?'':'s'}`;identity.append(name,team);row.append(identity,votes);results.append(row)});
}
async function refreshPlayerOfMatch(){
 const feedback=document.getElementById('player-vote-feedback');if(!feedback)return;
 try{const data=await get('/api/matches/demo/player-of-match');renderPlayerOfMatch(data)}
 catch(error){set('player-vote-total','Unavailable');set('player-vote-feedback',`Player voting is unavailable: ${error.message}`)}
}
function renderMatchWinner(data){
 const options=document.getElementById('winner-vote-options');if(!options||!Array.isArray(data?.teams))return;
 const previous=options.dataset.matchCycle===String(data.matchCycle)?options.querySelector('[aria-pressed="true"]')?.dataset.team||'':'';
 options.dataset.matchCycle=String(data.matchCycle);
 const hasMyVote=Object.prototype.hasOwnProperty.call(data,'myVote');
 const myVote=hasMyVote?(data.myVote||''):previous;
 set('winner-vote-total',`${Number(data.totalVotes)||0} vote${Number(data.totalVotes)===1?'':'s'}`);
 options.replaceChildren();
 data.teams.forEach(item=>{
  const button=document.createElement('button'),name=document.createElement('span'),count=document.createElement('small');
  button.type='button';button.className=`winner-vote-option${myVote===item.team?' selected':''}`;button.dataset.team=item.team;button.setAttribute('aria-pressed',String(myVote===item.team));button.disabled=!data.votingOpen;
  name.textContent=item.team;count.textContent=`${item.votes} vote${item.votes===1?'':'s'}`;button.append(name,count);
  button.addEventListener('click',async()=>{
   if(!token){set('winner-vote-feedback','Sign in to predict the winner.');openAuth('matches');return}
   options.querySelectorAll('button').forEach(option=>{option.disabled=true});
   set('winner-vote-feedback','Saving your prediction…');
   try{renderMatchWinner(await get('/api/matches/demo/match-winner/vote',{method:'POST',body:JSON.stringify({team:item.team})}));set('winner-vote-feedback',`Your prediction is ${item.team}. You can change it until the match ends.`)}
   catch(error){set('winner-vote-feedback',error.message);options.querySelectorAll('button').forEach(option=>{option.disabled=!data.votingOpen})}
  });
  options.append(button);
 });
 if(!data.votingOpen)set('winner-vote-feedback','Predictions are closed for this match.');
 else if(hasMyVote)set('winner-vote-feedback',data.myVote?`Your prediction is ${data.myVote}. You can change it until the match ends.`:token?'Choose a team to predict the winner.':'Sign in to predict the winner.');
}
async function refreshMatchWinner(){
 const feedback=document.getElementById('winner-vote-feedback');if(!feedback)return;
 try{renderMatchWinner(await get('/api/matches/demo/match-winner'))}
 catch(error){set('winner-vote-total','Unavailable');set('winner-vote-feedback',`Winner predictions are unavailable: ${error.message}`)}
}
document.getElementById('player-of-match-submit')?.addEventListener('click',async()=>{
 if(!token){set('player-vote-feedback','Sign in to cast a vote.');openAuth('matches');return}
 const playerId=document.getElementById('player-of-match-select')?.value;
 if(!playerId){set('player-vote-feedback','Choose a player before saving your vote.');return}
 const button=document.getElementById('player-of-match-submit');button.disabled=true;set('player-vote-feedback','Saving your vote…');
 try{const data=await get('/api/matches/demo/player-of-match/vote',{method:'POST',body:JSON.stringify({playerId})});renderPlayerOfMatch(data);set('player-vote-feedback','Your vote is saved. You can change it until the match ends.')}
 catch(error){set('player-vote-feedback',error.message);button.disabled=false}
});
function showAssistantAnswer(text){const target=document.getElementById('answer');target.replaceChildren();String(text||'').split(/\n+/).filter(Boolean).forEach(line=>{const p=document.createElement('p');p.textContent=line;target.append(p)});}
async function registerOfflineShell(){if(!('serviceWorker'in navigator))return;try{if(import.meta.env.DEV){const registrations=await navigator.serviceWorker.getRegistrations();await Promise.all(registrations.filter(registration=>new URL(registration.scope).origin===location.origin).map(registration=>registration.unregister()));const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith('krikbuzz-shell-')).map(key=>caches.delete(key)));return}await navigator.serviceWorker.register('/sw.js',{scope:'/'});navigator.serviceWorker.ready.catch(()=>{})}catch(error){console.warn('Offline app support could not be enabled.',error)}}
function pushSupported(){return'Notification'in window&&'serviceWorker'in navigator&&'PushManager'in window}
function normalizeClientPushEventTypes(values){return Array.isArray(values)?PUSH_EVENT_TYPES.filter(type=>values.includes(type)):['wicket']}
function syncPushPreferenceControls(){document.querySelectorAll('input[name="push-event-type"]').forEach(input=>{input.checked=pushEventTypes.includes(input.value)})}
function setMatchAlertsLabel(){
 const button=document.getElementById('match-alerts-toggle');if(!button)return;
 const supported=pushSupported(),label=!supported?'Notifications unavailable':Notification.permission==='denied'?'Notifications blocked':!token?'Sign in to enable notifications':pushEnabled?'Turn off notifications':'Enable notifications';
 button.disabled=!supported||Notification.permission==='denied';
 button.title=label;button.setAttribute('aria-label',label);button.setAttribute('aria-pressed',String(pushEnabled));
 button.classList.toggle('is-enabled',pushEnabled);syncPushPreferenceControls();
}
function setVoiceStatus(text){set('voice-status',text);set('community-voice-status',text)}
function setPushStatus(text){set('match-alerts-status',text);setVoiceStatus(text)}
async function refreshPushStatus(){if(!pushSupported()){setMatchAlertsLabel();return}try{const registration=await navigator.serviceWorker.getRegistration(),subscription=await registration?.pushManager.getSubscription();pushEnabled=Boolean(subscription);setMatchAlertsLabel();if(subscription&&token){const endpoint=encodeURIComponent(subscription.endpoint),preferences=await get(`/api/push/preferences?endpoint=${endpoint}`);if(preferences.subscribed){pushEventTypes=normalizeClientPushEventTypes(preferences.eventTypes);saveLocalPushEventTypes();syncPushPreferenceControls()}else await get('/api/push/subscribe',{method:'POST',body:JSON.stringify({...subscription.toJSON(),eventTypes:pushEventTypes})})}}catch(error){setPushStatus(`Match alerts need attention: ${error.message}`)}}
function decodeVapidKey(key){const base64=key.replace(/-/g,'+').replace(/_/g,'/'),padded=base64+'='.repeat((4-base64.length%4)%4);return Uint8Array.from(atob(padded),character=>character.charCodeAt(0))}
async function saveMatchAlertPreferences(){const selected=[...document.querySelectorAll('input[name="push-event-type"]:checked')].map(input=>input.value);try{if(token&&pushEnabled){const registration=await navigator.serviceWorker.getRegistration(),subscription=await registration?.pushManager.getSubscription();if(subscription)await get('/api/push/preferences',{method:'POST',body:JSON.stringify({endpoint:subscription.endpoint,eventTypes:selected})})}pushEventTypes=normalizeClientPushEventTypes(selected);saveLocalPushEventTypes();syncPushPreferenceControls();setPushStatus(pushEventTypes.length?'Match alert choices saved.':'Alert preferences saved with all notifications turned off.')}catch(error){setPushStatus(`Could not save alert preferences: ${error.message}`)}}
async function enableMatchAlerts(){if(!pushSupported()){setPushStatus('Push alerts are unavailable in this browser.');return}if(!token){openAuth('home');setPushStatus('Sign in before enabling match alerts.');return}try{if(pushEnabled){const registration=await navigator.serviceWorker.getRegistration(),subscription=await registration?.pushManager.getSubscription();if(subscription){await get('/api/push/unsubscribe',{method:'POST',body:JSON.stringify({endpoint:subscription.endpoint})});await subscription.unsubscribe()}pushEnabled=false;setPushStatus('Match alerts are turned off.');setMatchAlertsLabel();return}const permission=await Notification.requestPermission();if(permission!=='granted'){setMatchAlertsLabel();setPushStatus('Notifications were not enabled.');return}const registration=await navigator.serviceWorker.register('/sw.js',{scope:'/'});const {publicKey}=await get('/api/push/vapid-public-key');let subscription=await registration.pushManager.getSubscription();if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeVapidKey(publicKey)});try{await get('/api/push/subscribe',{method:'POST',body:JSON.stringify({...subscription.toJSON(),eventTypes:pushEventTypes})})}catch(error){await subscription.unsubscribe();throw error}pushEnabled=true;setMatchAlertsLabel();setPushStatus(pushEventTypes.length?'Match alerts are enabled with your selected choices.':'Match alerts are enabled, but all event types are turned off.')}catch(error){setMatchAlertsLabel();setPushStatus(`Could not enable match alerts: ${error.message}`)}}
function notifyMatchBall(ball){if(pushEnabled||!document.hidden||!('Notification'in window)||Notification.permission!=='granted')return;const type=ball.wicket?'wicket':ball.state?.inningsInMatch===1&&ball.state?.inningsStatus==='completed'?'innings-break':ball.runs===4||ball.runs===6?'boundary':null;if(!type||!pushEventTypes.includes(type))return;const title=type==='wicket'?'Wicket!':type==='innings-break'?'Innings break':ball.runs===6?'Six!':'Four!';const state=ball.state||matchSnapshot;const body=type==='innings-break'?`${state.battingTeam} finish at ${state.runs}/${state.wickets}. ${state.bowlingTeam} need ${state.runs+1} to win.`:`${state.battingTeam||'Live match'} · ${ball.score}/${ball.wickets} after ${ball.over}${ball.ball?'.'+ball.ball:''}`;navigator.serviceWorker?.ready.then(registration=>registration.showNotification(title,{body,tag:`krikbuzz-${type}-${ball.matchCycle}-${ball.seq}`,icon:'/icon.svg',badge:'/icon.svg',data:{url:'/#matches'}})).catch(()=>new Notification(title,{body,tag:`krikbuzz-${type}-${ball.seq}`}))}
function speakMatchAnswer(text){if(!('speechSynthesis'in window)||!text)return;window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang=navigator.language||'en-IN';window.speechSynthesis.speak(utterance)}
function startVoiceQuestion(inputId,isHome=false){const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Recognition){setVoiceStatus('Voice input is unavailable in this browser. You can type your question instead.');return}const input=document.getElementById(inputId);const recognition=new Recognition();recognition.lang=navigator.language||'en-IN';recognition.interimResults=false;recognition.maxAlternatives=1;recognition.onstart=()=>setVoiceStatus('Listening… ask your cricket question.');recognition.onerror=event=>setVoiceStatus(event.error==='not-allowed'?'Microphone permission was blocked. Allow microphone access or type your question.':`Voice input stopped: ${event.error}.`);recognition.onresult=async event=>{const question=event.results?.[0]?.[0]?.transcript?.trim();if(!question)return;input.value=question;setVoiceStatus('Checking the live match…');if(isHome)set('home-answer','Thinking…');else showAssistantAnswer('Thinking…');try{const answer=(await get('/api/matches/demo/ask',{method:'POST',body:JSON.stringify({question})})).answer;if(isHome)set('home-answer',answer);else showAssistantAnswer(answer);setVoiceStatus('Answer ready.');speakMatchAnswer(answer)}catch(error){if(isHome)set('home-answer',error.message);else showAssistantAnswer(error.message);setVoiceStatus(error.message)}};recognition.onend=()=>{};try{recognition.start()}catch{setVoiceStatus('Voice input is already listening.')}}
document.getElementById('ask').onclick=async()=>{let q=document.getElementById('question').value;if(!q.trim())return;showAssistantAnswer('Thinking…');try{showAssistantAnswer((await get('/api/matches/demo/ask',{method:'POST',body:JSON.stringify({question:q})})).answer)}catch(e){showAssistantAnswer(e.message)}};document.getElementById('question').onkeydown=e=>{if(e.key==='Enter')document.getElementById('ask').click()};
document.getElementById('ask-voice')?.addEventListener('click',()=>startVoiceQuestion('question'));
document.getElementById('home-ask-voice')?.addEventListener('click',()=>startVoiceQuestion('home-question',true));
document.getElementById('match-alerts-toggle')?.addEventListener('click',enableMatchAlerts);
document.getElementById('save-alert-preferences')?.addEventListener('click',saveMatchAlertPreferences);
init();
