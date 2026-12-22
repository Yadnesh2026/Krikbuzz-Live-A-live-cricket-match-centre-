import test from 'node:test';
import assert from 'node:assert/strict';
import {hasUnsupportedNumbers} from './grounding.js';

test('AI answers may use recorded numbers but not introduce new statistics',()=>{
 const evidence=JSON.stringify({score:142,wickets:3,overs:5.2,batterRuns:61});
 assert.equal(hasUnsupportedNumbers('Gill has 61 runs; India has 142.',evidence),false);
 assert.equal(hasUnsupportedNumbers('Gill has 99 runs.',evidence),true);
 assert.equal(hasUnsupportedNumbers('There is not enough match data.',evidence),false);
});
