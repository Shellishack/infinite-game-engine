import test from 'node:test';
import assert from 'node:assert/strict';
import {compileCode,executeCode} from '../src/code-runtime.js';
import {behaviorIntentions} from '../src/game-code.js';

test('generated agent code reads copied snapshots and emits bounded legal intentions',()=>{
 const artifact=compileCode('export function run(ctx, sdk) { for (const p of ctx.players) { if (p.hp < 100) { sdk.intent({kind: "say", text: "Stay close"}); return; } } sdk.intent({kind: "idle"}); }');
 const snapshot={agent:{id:'neighbor'},players:[{hp:60}]};assert.deepEqual(behaviorIntentions(artifact,snapshot),[{kind:'say',text:'Stay close'}]);assert.equal(snapshot.players[0].hp,60);
});
test('ambient code, prototype escapes, snapshot mutation and forged artifacts are rejected',()=>{
 for(const source of ['export function run(ctx,sdk){fetch("secret");}','export function run(ctx,sdk){ctx.agent.hp=999;}','export function run(ctx,sdk){sdk.constructor("return process")();}','import fs from "node:fs"; export function run(ctx,sdk){}','export async function run(ctx,sdk){}'])assert.throws(()=>compileCode(source));
 const c=compileCode('export function run(ctx,sdk){sdk.intent({kind:"idle"});}');assert.throws(()=>executeCode({...c,source:c.source+' '},'run',{},{}),/integrity/);
 assert.throws(()=>behaviorIntentions(compileCode('export function run(ctx,sdk){sdk.intent({kind:ctx.agent["constructor"]});}'),{agent:{}}),/Forbidden/);
});
test('loops, cancellation, strings and expanded output cannot exceed execution budgets',()=>{
 assert.throws(()=>behaviorIntentions(compileCode('export function run(ctx,sdk){while(true) {}}'),{}),/instruction budget/);
 assert.throws(()=>behaviorIntentions(compileCode('export function run(ctx,sdk){let x="a";while(true){x+=x;}}'),{}),/String too large/);
 assert.throws(()=>behaviorIntentions(compileCode('export function run(ctx,sdk){let x=[];let n=0;while(n<30){x=[x,x];n++;}sdk.intent({kind:"say",text:x});}'),{}),/Data structure|Snapshot/);
 const controller=new AbortController();controller.abort();assert.throws(()=>behaviorIntentions(compileCode('export function run(ctx,sdk){sdk.intent({kind:"idle"});}'),{},{signal:controller.signal}),/cancelled/);
});
