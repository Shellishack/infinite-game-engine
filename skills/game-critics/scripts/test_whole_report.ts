import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validate, panel } from './validate_report.ts';
function fixture(): any {
  return {format:'infinite-games-critique',version:1,game:'Schema fixture',buildIdentity:'fixture',method:'evidence-only',environment:{fixture:true},coverage:{},unassessed:['All actual play'],evidencePaths:[],dimensions:['aesthetics','interaction','terrain','ui-feedback','mechanics','storytelling','player-experience'].map(dimension => ({dimension,judgment:'unassessed',rationale:'Schema fixture, not played',evidence:[]})),strengths:[],findings:[],verdict:{provisional:true,summary:'Schema fixture only'},reviewScope:'whole-game',mechanicsNumbers:[{name:'Observed throughput',value:null,unit:'items/sec',method:'unassessed',evidence:[],window:'no fixture play',assumptions:[],reason:'Validation fixture only'}],templateFeedback:{useful:[],friction:[],nextRevision:'No-change validation fixture'}};
}
function runCase(data: any) {
  const root = mkdtempSync(join(tmpdir(), 'critic-schema-'));
  try {
    writeFileSync(join(root,'critic.md'), 'This is a schema validation fixture, not a real playtest report. '.repeat(4));
    writeFileSync(join(root,'findings.json'), '\uFEFF' + JSON.stringify(data));
    return validate(root);
  } finally { rmSync(root, {recursive:true,force:true}); }
}
test('honest unassessed quantities and BOM JSON are allowed', () => runCase(fixture()));
test('source calculation needs formula', () => {
  const data = fixture(); Object.assign(data.mechanicsNumbers[0], {value:.25,method:'source-calculated',evidence:['source catalog'],window:'catalog period'});
  assert.throws(() => runCase(data), /needs formula/);
});
test('measured values need evidence and cannot be booleans or nonfinite', () => {
  for (const value of [true,NaN,.25]) {
    const data = fixture(); Object.assign(data.mechanicsNumbers[0], {value,method:'measured'});
    assert.throws(() => runCase(data));
  }
});
test('whole-game scope cannot omit storytelling', () => {
  const data = fixture(); data.dimensions = data.dimensions.filter((entry: any) => entry.dimension !== 'storytelling');
  assert.throws(() => runCase(data), /core lens/);
});
test('preplay blocker cannot claim play', () => {
  const data = fixture(); Object.assign(data,{setupStatus:'blocked-before-play',method:'direct',playStartedAt:'2026-10-06T12:00:00Z'});
  assert.throws(() => runCase(data), /cannot claim gameplay/);
});
function reports(): any[] {
  return [0,1,2].map(criticId => ({...fixture(),criticId:String(criticId),panelId:'fixture-panel',lens:'fixture',method:'direct',playStartedAt:'2026-10-06T12:00:00Z',playFinishedAt:'2026-10-06T12:10:00Z'}));
}
test('panel accepts timezone-aware overlap and sorted build identities', () => {
  const data = reports(); data[0].buildIdentity={a:1,b:2}; data[1].buildIdentity={b:2,a:1}; data[2].buildIdentity={a:1,b:2}; panel(data);
});
test('panel rejects duplicate critics, missing timezone and interrupted nonoverlap', () => {
  let data=reports(); data[1].criticId=data[0].criticId; assert.throws(() => panel(data), /unique critics/);
  data=reports(); data[0].playStartedAt='2026-10-06T12:00:00'; assert.throws(() => panel(data), /timezone/);
  data=reports(); data[0].playSegments=[{startedAt:'2026-10-06T12:00:00Z',finishedAt:'2026-10-06T12:01:00Z'}]; data[1].playSegments=[{startedAt:'2026-10-06T12:02:00Z',finishedAt:'2026-10-06T12:03:00Z'}]; assert.throws(() => panel(data), /do not overlap/);
});
