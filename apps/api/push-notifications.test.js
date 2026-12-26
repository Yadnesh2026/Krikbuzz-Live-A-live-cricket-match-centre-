import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePushEventTypes, notificationForDelivery } from './push-notifications.js';

const state={battingTeam:'India',bowlingTeam:'Australia',runs:120,wickets:3,inningsInMatch:2,inningsStatus:'live'};

test('notifications describe wickets, boundaries and the first-innings break',()=>{
 const wicketNotification=notificationForDelivery({wicket:true,dismissedBatterName:'A. Batter',state});
 assert.equal(wicketNotification.type,'wicket');
 assert.match(wicketNotification.body,/A\. Batter out/);
 assert.equal(notificationForDelivery({runs:4,batterName:'A. Batter',state}).type,'boundary');
 assert.equal(notificationForDelivery({runs:6,batterName:'A. Batter',state}).title,'Six!');
 const breakNotification=notificationForDelivery({
  runs:0,state:{...state,inningsInMatch:1,inningsStatus:'completed'}
 });
 assert.equal(breakNotification.type,'innings-break');
 assert.match(breakNotification.body,/need 121 to win/);
});

test('ordinary deliveries do not trigger fan push notifications',()=>{
 assert.equal(notificationForDelivery({runs:1,state}),null);
 assert.equal(notificationForDelivery({runs:0,state}),null);
});

test('push preferences default to wickets and reject unknown event types',()=>{
 assert.deepEqual(normalizePushEventTypes(undefined),['wicket']);
 assert.deepEqual(normalizePushEventTypes(['boundary','wicket','boundary']),['boundary','wicket']);
 assert.deepEqual(normalizePushEventTypes([]),[]);
 assert.equal(normalizePushEventTypes(['unrecognized']),null);
});
