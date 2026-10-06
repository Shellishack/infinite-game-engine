import test from 'node:test';
import assert from 'node:assert/strict';
import { createHarness } from '../src/index.js';

test('optional Jev route only accepts an allowed confident choice', async () => {
  const original=globalThis.fetch;
  try {
    let request;
    globalThis.fetch=async(url,options)=>{request={url,body:JSON.parse(options.body)};return {ok:true,json:async()=>({answers:{decision:{type:'choice',choice:'Reinforce walls',confidence:.92}}})};};
    const harness=createHarness({apiKey:'test-key',jevEnabled:true});
    const selected=await harness.decide({state:{home:4},options:['Supply cache','Reinforce walls'],purpose:'Choose one event'});
    assert.equal(selected,'Reinforce walls');assert.equal(request.url,'https://openrouter.ai/api/alpha/decisions');assert.equal(request.body.questions.decision.type,'choice');
    globalThis.fetch=async()=>({ok:true,json:async()=>({answers:{decision:{choice:'Invent a new rule',confidence:1}}})});
    assert.equal(await harness.decide({state:{},options:['Supply cache','Reinforce walls'],purpose:'Choose one event'}),null);
  } finally { globalThis.fetch=original; }
});

test('generation sends a skill and bounded context through the model interface', async () => {
  const original=globalThis.fetch;
  try {
    let request;
    globalThis.fetch=async(url,options)=>{request={url,body:JSON.parse(options.body)};return {ok:true,json:async()=>({choices:[{message:{content:'{"title":"A new chapter"}'}}]})};};
    const harness=createHarness({apiKey:'test-key',model:'test/model'});
    const result=await harness.generate({skill:'Return a title',context:{seed:'A city in the clouds'}});
    assert.deepEqual(result,{title:'A new chapter'});
    assert.equal(request.url,'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(request.body.model,'test/model');
    assert.match(request.body.messages[0].content,/Return a title/);
    assert.match(request.body.messages[1].content,/city in the clouds/);
  } finally { globalThis.fetch=original; }
});
