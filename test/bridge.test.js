import test from 'node:test';
import assert from 'node:assert/strict';
import { createProcessHarness } from '../src/jobs.js';
test('host process receives bounded skill/context and cancellation terminates work', async () => {
  const harness = createProcessHarness({ executable: process.execPath, args: ['-e', "let text='';process.stdin.on('data',b=>text+=b);process.stdin.on('end',()=>{const input=JSON.parse(text);process.stdout.write(JSON.stringify({received:input.context.target,skill:input.skill}));});"], capabilities: ['content'] });
  const result = await harness.generate({ skill: 'Only bounded proposals', context: { target: 'next-region' } });
  assert.equal(result.received, 'next-region'); assert.equal(result.skill, 'Only bounded proposals');
  const long = createProcessHarness({ executable: process.execPath, args: ['-e', 'setInterval(()=>{},1000)'], capabilities: ['content'] });
  const controller = new AbortController(), pending = long.generate({ skill: 'test', context: {}, signal: controller.signal }); controller.abort(); await assert.rejects(pending, /cancelled/);
});
