import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {assertJwtSecret,signAccessToken,verifyAccessToken} from './auth.js';

const secret='test-secret-that-is-at-least-thirty-two-bytes';

test('JWT secret must be strong and not the example placeholder',()=>{
 assert.doesNotThrow(()=>assertJwtSecret(secret));
 assert.throws(()=>assertJwtSecret('too-short'));
 assert.throws(()=>assertJwtSecret('replace-with-a-long-random-secret'));
});

test('access tokens carry a verified subject and expected identity claims',()=>{
 const user={id:'user-123',name:'Fan',email:'fan@example.com',role:'fan'};
 const token=signAccessToken(user,secret);
 const claims=jwt.decode(token);
 assert.equal(claims.iss,'krikbuzz-api');
 assert.equal(claims.aud,'krikbuzz-web');
 assert.equal(claims.exp-claims.iat,3600);
 assert.deepEqual(verifyAccessToken(token,secret),user);
 const [header,payload,signature]=token.split('.');
 const changedSignature=signature.slice(0,-1)+(signature.endsWith('a')?'b':'a');
 assert.throws(()=>verifyAccessToken(`${header}.${payload}.${changedSignature}`,secret));
 assert.throws(()=>verifyAccessToken(token,'a-different-secret-that-is-long-enough'));
});
