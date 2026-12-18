import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from './analyze-catalog.ts';

test('nominal rates and feed ratio', () => {
  const result = analyze({machines: { drill: {period: 3, output: {ore:1}, power:1}, furnace: {period:4, input:{ore:2}, output:{iron:1}, power:1} }});
  assert.equal(result.machines.furnace.nominalOutputPerSecond.iron, .25);
  assert.equal(result.feedRatios[0].producerCapacityNeededPerConsumer, 1.5);
  assert.equal(result.feedRatios[0].wholeProducersPerSingleConsumer, 2);
  assert.ok(!('observedOutput' in result));
});

test('invalid inputs fail', () => {
  for (const [field, value] of [['period',0], ['period',Infinity], ['period',true], ['input',{ore:-1}], ['output',{ore:NaN}]]) {
    assert.throws(() => analyze({machines:{invalid:{period:1, output:{ore:1}, [String(field)]:value}}}));
  }
});

test('power supply and exact whole-producer ratios', () => {
  const result = analyze({machines:{generator:{period:15,input:{coal:1},output:{},power:-8}}});
  assert.equal(result.machines.generator.powerCapacity,8);
  assert.equal(result.machines.generator.powerDemand,0);
  assert.deepEqual(result.feedRatios,[]);
  const ratio = analyze({machines:{a:{period:.3,output:{ore:.1}}, b:{period:.9,input:{ore:.3}}}});
  assert.equal(ratio.feedRatios[0].wholeProducersPerSingleConsumer,1);
});
