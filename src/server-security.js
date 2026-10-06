import {timingSafeEqual} from 'node:crypto';
export function matchesAccessKey(actual,expected){if(!expected)return true;if(typeof actual!=='string')return false;const a=Buffer.from(actual),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b);}
export function originAllowed(origin,host,allowed=[]){if(!origin)return true;try{const u=new URL(origin);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&(u.host===host||allowed.includes(u.origin));}catch{return false;}}
export function canonicalOrigins(values){return values.map(value=>{const url=new URL(value);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.origin!==value.replace(/\/$/,''))throw Error('Allowed origins must be exact HTTP(S) origins');return url.origin;});}
