import {buildGamePackage} from '../src/project.js';
import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {existsSync} from 'node:fs';
import {readFileSync} from 'node:fs';
import {compileProjectLogic} from '../src/bootstrap-compiler.js';
import {createProcessHarness} from '../src/jobs.js';
import {verifyProjectBuild} from '../src/verification.js';
const root=process.cwd();
const requestAt=process.argv.indexOf('--generate');
if(!process.argv.includes('--check'))await compileProjectLogic(root,requestAt<0?{}:{prompt:readFileSync(resolve(root,process.argv[requestAt+1]),'utf8'),harness:createProcessHarness({executable:process.env.INFINITE_HARNESS_EXECUTABLE,args:JSON.parse(process.env.INFINITE_HARNESS_ARGS||'[]'),capabilities:(process.env.INFINITE_HARNESS_CAPABILITIES||'logic').split(',')})});
buildGamePackage(root,{verifyOnly:true});
if(process.argv.includes('--verify')||process.env.npm_lifecycle_event==='bootstrap'){
  const npm=process.env.npm_execpath||resolve(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js');
  if(!existsSync(npm))throw new Error('Run verification through npm run bootstrap, or set npm_execpath to npm-cli.js.');
  for(const args of [['test'],['run','build']]){const result=spawnSync(process.execPath,[npm,...args],{cwd:root,stdio:'inherit',windowsHide:true});if(result.status!==0)process.exit(result.status||1);}
}
const configPath=resolve(root,'engine.project.json');const config=existsSync(configPath)?JSON.parse(readFileSync(configPath,'utf8')):{};
if(config.e2e&&!process.argv.includes('--check')){const candidate=buildGamePackage(root,{verifyOnly:true});const report=await verifyProjectBuild(root,candidate);console.log(`End-to-end: ${report.checks.join(', ')}`);}
const manifest=buildGamePackage(root,{verifyOnly:process.argv.includes('--check')});
console.log(`${manifest.gameId}: gameplay.md + game-owned rules/client/skills validated${process.argv.includes('--check')?'':' and bootstrap package written'}`);
