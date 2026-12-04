import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildGamePackage,loadGameProject,readGenerationGuidelines} from '../src/project.js';
import {verificationFingerprint} from '../src/verification.js';
import {createLocalGenerationService} from '../src/local-generation.js';

test('reserved guidelines are recursive, deterministic, automatic and refreshed without duplication',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-guidelines-'));try{
  await writeFile(join(root,'gameplay.md'),'Legal gameplay content. '.repeat(10));
  const def={id:'sample',rulesVersion:1,skill:'HOST RULES'};
  loadGameProject(def,{projectDir:root});assert.equal(def.skill,'HOST RULES');
  await mkdir(join(root,'generation-guideline/level'),{recursive:true});
  await writeFile(join(root,'generation-guideline/zombie.md'),'ZOMBIE ENTITY RULES');
  await writeFile(join(root,'generation-guideline/UI.md'),'UI RULES');
  await writeFile(join(root,'generation-guideline/level/background.MD'),'BACKGROUND RULES');
  await writeFile(join(root,'generation-guideline/ignore.json'),'not a guideline');
  loadGameProject(def,{projectDir:root});assert.deepEqual(def.generationGuidelines.map(f=>f.path),['generation-guideline/UI.md','generation-guideline/level/background.MD','generation-guideline/zombie.md']);
  assert.ok(def.skill.includes('BACKGROUND RULES'));assert.ok(def.skill.includes('Project guideline: generation-guideline/zombie.md'));
  Object.assign(def,{contentContract:'sample/v1',adapter:{initial:()=>({regions:[{id:'home',name:'Home'}],entities:[]}),localGenerationWorld:()=>({regions:[{id:'home',name:'Home'}],entities:[]}),validate(){},publish(world,content){world.state.regions.push({id:content.id,name:'Prepared'});}}});
  let captured='';const generate=createLocalGenerationService({definition:def,harness:{capabilities:['content'],async generate({skill,context}){captured=skill;return {id:context.target,name:'Prepared'};}}});
  await generate({version:1,game:'sample',rulesVersion:1,contentContract:'sample/v1',target:'next-room',seed:'A bounded generation context',style:'original',context:{}});
  assert.ok(captured.includes('BACKGROUND RULES'));assert.ok(captured.includes('UI RULES'));assert.ok(captured.includes('ZOMBIE ENTITY RULES'));
  loadGameProject(def,{projectDir:root});assert.equal(def.skill.split('ZOMBIE ENTITY RULES').length,2);
  await writeFile(join(root,'generation-guideline/zombie.md'),'UPDATED ZOMBIES');loadGameProject(def,{projectDir:root});assert.ok(!def.skill.includes('ZOMBIE ENTITY RULES'));assert.ok(def.skill.includes('UPDATED ZOMBIES'));
  await writeFile(join(root,'generation-guideline/large.md'),'x'.repeat(64001));assert.throws(()=>readGenerationGuidelines(root),/64000/);await rm(join(root,'generation-guideline/large.md'));
  for(let i=0;i<5;i++)await writeFile(join(root,`generation-guideline/limit-${i}.md`),'x'.repeat(64000));assert.throws(()=>readGenerationGuidelines(root),/256000/);for(let i=0;i<5;i++)await rm(join(root,`generation-guideline/limit-${i}.md`));
  await symlink(root,join(root,'generation-guideline/escape'),'junction');assert.throws(()=>readGenerationGuidelines(root),/symbolic links/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('runtime loader includes configured skill references in order without duplicating them',async()=>{const root=await mkdtemp(join(tmpdir(),'ig-skills-'));try{await mkdir(join(root,'skills'),{recursive:true});await writeFile(join(root,'gameplay.md'),'Game design and legal runtime content. '.repeat(10));await writeFile(join(root,'skills/SKILL.md'),'MAIN GENERATION RULES');await writeFile(join(root,'skills/recipe.md'),'MAP RECIPE AND SCHEMA');await writeFile(join(root,'engine.project.json'),JSON.stringify({gameSkills:['skills/SKILL.md','skills/recipe.md']}));const def={id:'sample',rulesVersion:1,skill:'HOST RULES'};loadGameProject(def,{projectDir:root});assert.equal(def.skill,'MAIN GENERATION RULES\n\nMAP RECIPE AND SCHEMA\n\nHOST RULES');loadGameProject(def,{projectDir:root});assert.equal(def.skill.split('MAP RECIPE').length,2);await writeFile(join(root,'engine.project.json'),JSON.stringify({gameSkills:['../escape.md']}));assert.throws(()=>loadGameProject(def,{projectDir:root}),/inside its project/);}finally{await rm(root,{recursive:true,force:true});}});
test('bootstrap pins project design and entrypoints, loader rejects stale design',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-bootstrap-'));try{for(const p of ['app','game','skills/sample-game'])await mkdir(join(root,p),{recursive:true});
 await writeFile(join(root,'package.json'),JSON.stringify({name:'sample-game',dependencies:{'@infinite-games/engine':'file:../engine'}}));await writeFile(join(root,'gameplay.md'),'# Core gameplay\n'+ 'Explore, act through legal rules, and preserve progress. '.repeat(5));for(const p of ['app/main.tsx','game/definition.js','server.js'])await writeFile(join(root,p),'// project owned');await writeFile(join(root,'skills/sample-game/SKILL.md'),'bounded generation');
 await mkdir(join(root,'generation-guideline'));await writeFile(join(root,'generation-guideline/entity.md'),'ENTITY GUIDELINE');
 const manifest=buildGamePackage(root);assert.equal(manifest.gameId,'sample-game');assert.equal(manifest.rendering.backend,'babylonjs');assert.equal(manifest.sourceHashes['gameplay.md'],manifest.gameplayHash);const def={id:'sample-game',rulesVersion:1,skill:'rules'};loadGameProject(def,{projectDir:root});assert.ok(def.gameplay.text.includes('Core gameplay'));
 assert.equal(manifest.generationGuidelines[0].path,'generation-guideline/entity.md');assert.equal(manifest.sourceHashes['generation-guideline/entity.md'],undefined);
 await writeFile(join(root,'generation-guideline/entity.md'),'REVISED ENTITY GUIDELINE');loadGameProject(def,{projectDir:root});assert.ok(def.skill.includes('REVISED ENTITY GUIDELINE'));
 await writeFile(join(root,'game/definition.js'),'// changed rules');assert.throws(()=>loadGameProject(def,{projectDir:root}),/rebuild/);buildGamePackage(root);loadGameProject(def,{projectDir:root});
 await writeFile(join(root,'gameplay.md'),'Changed design. '.repeat(20));assert.throws(()=>loadGameProject(def,{projectDir:root}),/rebuild/);
 await writeFile(join(root,'engine.project.json'),JSON.stringify({e2e:{suite:'platformer',required:true}}));const pending=buildGamePackage(root,{verifyOnly:true});assert.throws(()=>buildGamePackage(root),/End-to-end/);
 await writeFile(join(root,'.bootstrap/e2e.json'),JSON.stringify({format:'infinite-games-e2e',version:1,suite:'platformer',passed:true,fingerprint:verificationFingerprint(root,pending.sourceHashes)}));buildGamePackage(root);
 await mkdir(join(root,'dist'));await writeFile(join(root,'dist/index.html'),'changed compiled client');assert.throws(()=>buildGamePackage(root),/stale/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('a guideline-only project builds without a legacy skill or gameSkills configuration',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ig-guideline-only-'));try{
  await mkdir(join(root,'app'));await mkdir(join(root,'game'));await mkdir(join(root,'generation-guideline'));
  await writeFile(join(root,'package.json'),JSON.stringify({name:'guideline-only'}));await writeFile(join(root,'gameplay.md'),'Designer-owned legal gameplay. '.repeat(10));
  for(const p of ['app/main.tsx','game/definition.js','server.js'])await writeFile(join(root,p),'// project owned');await writeFile(join(root,'generation-guideline/zombie.md'),'ENTITY GENERATION RULES');
  const manifest=buildGamePackage(root);assert.equal(manifest.generationGuidelines.length,1);
  const definition=loadGameProject({id:'guideline-only',rulesVersion:1},{projectDir:root});assert.ok(definition.skill.includes('ENTITY GENERATION RULES'));
 }finally{await rm(root,{recursive:true,force:true});}
});
