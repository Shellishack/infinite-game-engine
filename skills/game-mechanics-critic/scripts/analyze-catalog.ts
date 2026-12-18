import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

type Machine = { period: number; input?: Record<string, number>; output?: Record<string, number>; power?: number };
type Catalog = { machines: Record<string, Machine> };
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));

function number(value: unknown, name: string, positive = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || (positive && value <= 0)) {
    throw Error(`${name}: expected a finite ${positive ? 'positive ' : ''}number`);
  }
  return value;
}

function decimal(value: number): [bigint, bigint] {
  const [mantissa, exponent = '0'] = String(value).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  const shift = Number(exponent) - fraction.length;
  const integer = BigInt(whole + fraction);
  return shift >= 0 ? [integer * 10n ** BigInt(shift), 1n] : [integer, 10n ** BigInt(-shift)];
}

function wholeProducers(input: number, consumerPeriod: number, output: number, producerPeriod: number) {
  const [a, b] = decimal(input), [c, d] = decimal(consumerPeriod);
  const [e, f] = decimal(output), [g, h] = decimal(producerPeriod);
  const numerator = a * d * f * g, denominator = b * c * e * h;
  return Number((numerator + denominator - 1n) / denominator);
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (object(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}

export function analyze(catalog: Catalog) {
  const machines = catalog.machines;
  if (!object(machines) || !Object.keys(machines).length) throw Error('Catalog needs a nonempty machines object');
  const rates = Object.fromEntries(Object.entries(machines).map(([id, spec]) => {
    if (!object(spec)) throw Error(`${id}: invalid machine`);
    const period = number(spec.period, `${id}.period`, true);
    const perSecond = (role: 'input' | 'output') => {
      const items = spec[role] === undefined ? {} : spec[role];
      if (!object(items)) throw Error(`${id}.${role}: expected quantities object`);
      return Object.fromEntries(Object.entries(items).map(([item, quantity]) => [item, number(quantity, `${id}.${role}.${item}`, true) / period]));
    };
    const power = number(spec.power === undefined ? 0 : spec.power, `${id}.power`);
    return [id, { cycleSeconds: period, nominalInputPerSecond: perSecond('input'), nominalOutputPerSecond: perSecond('output'),
      powerDemand: Math.max(0, power), powerCapacity: Math.max(0, -power) }];
  }));
  const feedRatios = [];
  for (const [producer, p] of Object.entries(machines)) for (const [consumer, c] of Object.entries(machines)) {
    if (producer === consumer) continue;
    for (const [item, quantity] of Object.entries(p.output ?? {})) {
      if (!Object.hasOwn(c.input ?? {}, item)) continue;
      const input = c.input![item];
      feedRatios.push({ producer, consumer, item, producerCapacityNeededPerConsumer: (input / c.period) / (quantity / p.period),
        wholeProducersPerSingleConsumer: wholeProducers(input, c.period, quantity, p.period) });
    }
  }
  return { method: 'source-calculated nominal capacity, not measured output or an engagement score',
    catalogHash: createHash('sha256').update(JSON.stringify(canonical(catalog))).digest('hex'), machines: rates, feedRatios,
    assumptions: ['Cycles run continuously at nominal period; initial stock, downtime and batches are not included.',
      'Actual routing, supported placement, power, raw-deposit availability and multi-input constraints may prevent these rates.',
      'A generator fuel input rate only applies during its actual active duty cycle; standby rules require separate observation.',
      'Ratio results are local theoretical feed requirements, not a complete buildable factory plan.'] };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { output: { type: 'string' } } });
  if (positionals.length !== 1) throw Error('Usage: node --experimental-strip-types analyze-catalog.ts <catalog.json> [--output <file>]');
  const catalog = JSON.parse(readFileSync(positionals[0], 'utf8').replace(/^\uFEFF/, ''));
  const text = JSON.stringify(analyze(catalog), null, 2) + '\n';
  if (values.output) writeFileSync(values.output, text);
  else process.stdout.write(text);
}
