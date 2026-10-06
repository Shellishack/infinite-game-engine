import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildGamePackage,loadGameProject} from '../src/project.js';
import {verificationFingerprint} from '../src/verification.js';
test('bootstrap pins project design and entrypoints, loader rejects stale design',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-bootstrap-'));try{for(const p of ['app','game','skills/sample-game'])await mkdir(join(root,p),{recursive:true});
 await writeFile(join(root,'package.json'),JSON.stringify({name:'sample-game',dependencies:{'@infinite-games/engine':'file:../engine'}}));await writeFile(join(root,'gameplay.md'),'# Core gameplay\n'+ 'Explore, act through legal rules, and preserve progress. '.repeat(5));for(const p of ['app/main.tsx','game/definition.js','server.js'])await writeFile(join(root,p),'// project owned');await writeFile(join(root,'skills/sample-game/SKILL.md'),'bounded generation');
 const manifest=buildGamePackage(root);assert.equal(manifest.gameId,'sample-game');assert.equal(manifest.sourceHashes['gameplay.md'],manifest.gameplayHash);const def={id:'sample-game',rulesVersion:1,skill:'rules'};loadGameProject(def,{projectDir:root});assert.ok(def.gameplay.text.includes('Core gameplay'));
 await writeFile(join(root,'game/definition.js'),'// changed rules');assert.throws(()=>loadGameProject(def,{projectDir:root}),/rebuild/);buildGamePackage(root);loadGameProject(def,{projectDir:root});
 await writeFile(join(root,'gameplay.md'),'Changed design. '.repeat(20));assert.throws(()=>loadGameProject(def,{projectDir:root}),/rebuild/);
 await writeFile(join(root,'engine.project.json'),JSON.stringify({e2e:{suite:'platformer',required:true}}));const pending=buildGamePackage(root,{verifyOnly:true});assert.throws(()=>buildGamePackage(root),/End-to-end/);
 await writeFile(join(root,'.bootstrap/e2e.json'),JSON.stringify({format:'infinite-games-e2e',version:1,suite:'platformer',passed:true,fingerprint:verificationFingerprint(root,pending.sourceHashes)}));buildGamePackage(root);
 await mkdir(join(root,'dist'));await writeFile(join(root,'dist/index.html'),'changed compiled client');assert.throws(()=>buildGamePackage(root),/stale/);
 }finally{await rm(root,{recursive:true,force:true});}
});
