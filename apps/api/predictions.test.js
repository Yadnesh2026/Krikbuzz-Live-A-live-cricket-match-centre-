import test from 'node:test';import assert from 'node:assert/strict';import {predictionOutcome} from './cricket.js';
test('prediction buckets score exact and adjacent outcomes',()=>{assert.deepEqual(predictionOutcome('6-10',8),{actual:'6-10',result:'correct',points:10});assert.equal(predictionOutcome('0-5',8).points,3);assert.equal(predictionOutcome('11+',4).points,0)});
test('bucket thresholds use inclusive 5 and 10',()=>{assert.equal(predictionOutcome('0-5',5).actual,'0-5');assert.equal(predictionOutcome('6-10',10).actual,'6-10');assert.equal(predictionOutcome('11+',11).actual,'11+')});
