import jwt from 'jsonwebtoken';

export const TOKEN_ISSUER='krikbuzz-api';
export const TOKEN_AUDIENCE='krikbuzz-web';
export const ACCESS_TOKEN_TTL='1h';

export function assertJwtSecret(secret){
 if(typeof secret!=='string'||Buffer.byteLength(secret)<32||secret.startsWith('replace-with-'))throw new Error('JWT_SECRET must be a generated secret of at least 32 bytes');
}

export function signAccessToken(user,secret){
 return jwt.sign({name:user.name,email:user.email,role:user.role},secret,{algorithm:'HS256',subject:String(user.id),issuer:TOKEN_ISSUER,audience:TOKEN_AUDIENCE,expiresIn:ACCESS_TOKEN_TTL});
}

export function verifyAccessToken(token,secret){
 const payload=jwt.verify(token,secret,{algorithms:['HS256'],issuer:TOKEN_ISSUER,audience:TOKEN_AUDIENCE});
 if(typeof payload==='string'||typeof payload.sub!=='string'||typeof payload.name!=='string'||typeof payload.email!=='string'||!['fan','admin'].includes(payload.role))throw new Error('Invalid token claims');
 return{id:payload.sub,name:payload.name,email:payload.email,role:payload.role};
}
