import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

type RecordData = Record<string, any>;
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function isFile(path: string): boolean {
  try { return statSync(path).isFile(); } catch { return false; }
}
function timestamp(value: string): number {
  check(typeof value === 'string' && /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value), 'play timestamps must include a timezone');
  const result = Date.parse(value);
  check(Number.isFinite(result), 'invalid play timestamp');
  return result;
}
function nonempty(value: any): boolean {
  return Boolean(value) && (!Array.isArray(value) || value.length > 0);
}
export function validate(directory: string): RecordData {
  const root = resolve(directory);
  check(isFile(resolve(root, 'critic.md')), `${root}: missing critic.md`);
  check(readFileSync(resolve(root, 'critic.md'), 'utf8').trim().length > 100, `${root}: critic.md is empty or only a stub`);
  const data = JSON.parse(readFileSync(resolve(root, 'findings.json'), 'utf8').replace(/^\uFEFF/, ''));
  check(data.format === 'infinite-games-critique' && data.version === 1, 'unsupported report format');
  for (const key of ['game','buildIdentity','method','environment','coverage','unassessed','evidencePaths','dimensions','strengths','findings','verdict']) check(key in data, `missing ${key}`);
  check(['direct','automated-plus-inspection','evidence-only'].includes(data.method), 'invalid method');
  check(data.reviewScope == null || ['whole-game','focused','evidence-review'].includes(data.reviewScope), 'invalid review scope');
  if (data.setupStatus === 'blocked-before-play') check(data.method === 'evidence-only' && data.playStartedAt == null && data.playFinishedAt == null, 'pre-play blocker cannot claim gameplay');
  const dimensions = new Set<string>();
  for (const entry of data.dimensions) {
    let name = entry.dimension.toLowerCase().replaceAll('_', '-').replaceAll(' ', '-');
    if (['ui','ui-feedback','ui/action-feedback','ui-action-feedback'].includes(name)) name = 'ui-feedback';
    dimensions.add(name);
    check(['strong','adequate','needs-work','unassessed','not-applicable'].includes(entry.judgment), `invalid judgment: ${name}`);
    check(nonempty(entry.rationale), `missing rationale: ${name}`);
    check('evidence' in entry, `missing evidence field: ${name}`);
  }
  check(['aesthetics','interaction','terrain','ui-feedback'].every(name => dimensions.has(name)), 'missing mandatory dimensions');
  if (data.reviewScope === 'whole-game') {
    check(['mechanics','storytelling','player-experience'].every(name => dimensions.has(name)), 'whole-game report missing a core lens');
    check(Array.isArray(data.mechanicsNumbers) && data.mechanicsNumbers.length > 0, 'whole-game report needs numbers or explicit unassessed quantities');
    for (const metric of data.mechanicsNumbers) {
      for (const key of ['name','value','unit','method','evidence','window','assumptions']) check(key in metric, `metric missing ${key}`);
      check(['measured','source-calculated','unassessed'].includes(metric.method), 'invalid metric method');
      if (metric.method === 'unassessed') check(metric.value === null && nonempty(metric.reason), 'unassessed metric needs null and reason');
      else {
        check(typeof metric.value === 'number' && Number.isFinite(metric.value), 'metric must be a finite number');
        check(nonempty(metric.unit) && nonempty(metric.evidence) && nonempty(metric.window), 'metric needs units/evidence/window');
        if (metric.method === 'source-calculated') check(nonempty(metric.formula), 'calculated metric needs formula');
      }
    }
    check(data.templateFeedback && typeof data.templateFeedback === 'object' && !Array.isArray(data.templateFeedback) && ['useful','friction','nextRevision'].every(key => key in data.templateFeedback), 'whole-game review needs template feedback');
  }
  for (const evidence of data.evidencePaths) {
    const path = typeof evidence === 'string' ? evidence : evidence.path;
    check(isFile(resolve(root, path)), `missing evidence file: ${path}`);
  }
  const ids = new Set();
  for (const entry of data.findings) {
    for (const key of ['id','category','kind','priority','confidence','title','observation','playerImpact','evidence','improvementOptions','tradeoffs','verification']) check(key in entry, `finding missing ${key}`);
    check(!ids.has(entry.id), 'duplicate finding ID'); ids.add(entry.id);
    check(['P0','P1','P2','P3'].includes(entry.priority), 'invalid priority');
    check(['observed-defect','design-judgment','inferred-risk'].includes(entry.kind), 'invalid finding kind');
    check('reproduction' in entry || 'observationConditions' in entry, 'finding needs conditions');
  }
  check(typeof data.verdict.provisional === 'boolean' && nonempty(data.verdict.summary), 'verdict needs provisional flag and summary');
  console.log(`Valid critic report: ${root}`);
  return data;
}
function stable(value: any): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
export function panel(reports: RecordData[]): void {
  check(reports.length === 3, 'panel requires exactly three reports');
  for (const key of ['criticId','panelId','lens','playStartedAt','playFinishedAt']) check(reports.every(report => nonempty(report[key])), `panel missing ${key}`);
  check(new Set(reports.map(report => report.criticId)).size === 3, 'panel needs three unique critics');
  check(new Set(reports.map(report => report.panelId)).size === 1, 'panel IDs differ');
  check(new Set(reports.map(report => report.buildIdentity?.sourceFingerprint || stable(report.buildIdentity))).size === 1, 'build identities differ');
  check(reports.every(report => report.method !== 'evidence-only'), 'panel requires actual play');
  const segments = reports.map(report => {
    const raw = report.playSegments?.length ? report.playSegments : [{startedAt: report.playStartedAt, finishedAt: report.playFinishedAt}];
    return raw.map((segment: RecordData) => {
      const interval = [timestamp(segment.startedAt), timestamp(segment.finishedAt)];
      check(interval[0] < interval[1], 'invalid play interval');
      return interval;
    }) as number[][];
  });
  let overlap: number[] | undefined;
  for (const a of segments[0]) for (const b of segments[1]) for (const c of segments[2]) {
    const start = Math.max(a[0], b[0], c[0]), end = Math.min(a[1], b[1], c[1]);
    if (!overlap && start < end) overlap = [start, end];
  }
  check(overlap, 'actual uninterrupted play segments do not overlap');
  console.log(`Reported play-segment overlap: ${new Date(overlap[0]).toISOString()} to ${new Date(overlap[1]).toISOString()}`);
  console.log('Inspect timestamped input logs/screenshots to substantiate this interval.');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    const directories = args.filter(arg => arg !== '--panel');
    check(directories.length > 0 && directories.every(arg => !arg.startsWith('--')), 'Usage: node --experimental-strip-types validate_report.ts REPORT_DIR [REPORT_DIR ...] [--panel]');
    const reports = directories.map(validate);
    if (args.includes('--panel')) panel(reports);
  } catch (error) {
    console.error(`Invalid critic report: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
