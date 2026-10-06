import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {requireRule as rule} from './core.js';
import {requireVerification} from './verification.js';
export const sha256 = value => createHash('sha256').update(value).digest('hex');
export function readGameplay(projectDir) {
  const text=readFileSync(resolve(projectDir,'gameplay.md'),'utf8');rule(text.trim().length>=100&&text.length<=64000,'gameplay.md must contain the game design (100–64000 characters)');
  return {text,hash:sha256(text)};
}
export function loadGameProject(definition,{projectDir=process.cwd()}={}) {
  const configPath=resolve(projectDir,'engine.project.json');const config=existsSync(configPath)?JSON.parse(readFileSync(configPath,'utf8')):{};definition.projectDir=resolve(projectDir);definition.verificationProfile=config.e2e||null;
  definition.gameplay=readGameplay(projectDir);
  const skillPath=resolve(projectDir,'skills',definition.id,'SKILL.md');
  if(existsSync(skillPath))definition.skill=readFileSync(skillPath,'utf8')+'\n'+definition.skill;
  const art=resolve(projectDir,'public/assets/manifest.json');if(existsSync(art))definition.assets=JSON.parse(readFileSync(art,'utf8'));
  const packagePath=resolve(projectDir,'.bootstrap/game-package.json');if(existsSync(packagePath)){const manifest=JSON.parse(readFileSync(packagePath,'utf8'));rule(manifest.gameplayHash===definition.gameplay.hash,'gameplay.md changed; rebuild the bootstrap package');for(const [file,expected]of Object.entries(manifest.sourceHashes||{})){const path=resolve(projectDir,file);rule(path.startsWith(resolve(projectDir)+sep),'Bootstrap source must stay inside project');rule(sha256(readFileSync(path))===expected,`${file} changed; rebuild the bootstrap package`);}definition.bootstrap=manifest;definition.logicModules=manifest.logicModules||[];definition.logicChecks=manifest.logicChecks||[];definition.bootstrapCandidates={};for(const item of manifest.bootstrapChunks||[]){const path=resolve(projectDir,item.file);rule(path.startsWith(resolve(projectDir)+sep),'Bootstrap chunk must stay inside game project');definition.bootstrapCandidates[item.target]=JSON.parse(readFileSync(path,'utf8'));}}
  definition.contentContract??=`${definition.id}/rules-${definition.rulesVersion}`;
  if(config.e2e&&definition.bootstrap)requireVerification(projectDir,definition.bootstrap,config.e2e);
  return definition;
}
export function buildGamePackage(projectDir,{verifyOnly=false}={}) {
  const root=resolve(projectDir),pkg=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')),gameplay=readGameplay(root);
  const configPath=resolve(root,'engine.project.json');const config=existsSync(configPath)?JSON.parse(readFileSync(configPath,'utf8')):{};
  const choose=(configured,candidates)=>configured||candidates.find(p=>existsSync(resolve(root,p)));
  const entrypoints={client:choose(config.entrypoints?.client,['app/main.tsx','game/client/main.tsx','public/client.js','public/app.js']),rules:choose(config.entrypoints?.rules,['game/definition.js','adapter.js','game/engine/world.ts']),server:choose(config.entrypoints?.server,['server.js','server.mjs','game/server/index.ts'])};
  for(const [kind,path]of Object.entries(entrypoints)){rule(typeof path==='string',`Missing ${kind} entry point`);const absolute=resolve(root,path);rule(absolute.startsWith(root+sep)&&existsSync(absolute),`Invalid ${kind} entry point`);}
  const skillDirs=config.gameSkills||[`skills/${pkg.name}/SKILL.md`];for(const path of skillDirs){const absolute=resolve(root,path);rule(absolute.startsWith(root+sep)&&existsSync(absolute),'Missing game-owned generation skill');}
  const sources=new Set([...Object.values(entrypoints),'gameplay.md',...skillDirs]);if(existsSync(configPath))sources.add('engine.project.json');if(config.logicSource)sources.add(config.logicSource);if(existsSync(resolve(root,'.bootstrap/logic.json')))sources.add('.bootstrap/logic.json');
  function collect(directory){const absolute=resolve(root,directory);if(!existsSync(absolute))return;for(const entry of readdirSync(absolute,{withFileTypes:true})){const path=directory+'/'+entry.name;if(entry.isDirectory()&&!['node_modules','.data','dist','assets'].includes(entry.name))collect(path);else if(entry.isFile()&&/\.(js|mjs|ts|tsx|css|json)$/.test(entry.name))sources.add(path);}}
  for(const directory of ['app','game','src'])collect(directory);
  for(const item of config.bootstrapChunks||[]){rule(item&&/^[a-z0-9-]{1,80}$/.test(item.target)&&typeof item.file==='string','Invalid bootstrap chunk entry');const absolute=resolve(root,item.file);rule(absolute.startsWith(root+sep)&&existsSync(absolute),'Invalid bootstrap chunk path');JSON.parse(readFileSync(absolute,'utf8'));sources.add(item.file);}
  const hashes=Object.fromEntries([...sources].map(path=>[path,sha256(readFileSync(resolve(root,path)))]));
  const compiledPath=resolve(root,'.bootstrap/logic.json');const compiled=existsSync(compiledPath)?JSON.parse(readFileSync(compiledPath,'utf8')):null;if(compiled)rule(compiled.gameplayHash===gameplay.hash,'Compiled logic belongs to a stale gameplay design');
  const manifest={logicModules:compiled?.modules||[],logicVerification:compiled?.verification,logicChecks:compiled?.checks||[],format:'infinite-games-bootstrap',version:1,gameId:config.gameId||pkg.name,gameplayHash:gameplay.hash,entrypoints,sourceHashes:hashes,engine:{package:'@infinite-games/engine',range:pkg.dependencies?.['@infinite-games/engine']||'independent-legacy-runtime'},contentContract:config.contentContract||`${pkg.name}/rules-${config.rulesVersion||1}`,rulesVersion:config.rulesVersion||1,runtimeGeneration:{assets:true,story:true,content:true,agentBehavior:'isolated-code-api-v1',coreExtensions:'explicit-versioned-code-api-v1'},bootstrapChunks:config.bootstrapChunks||[],createdAt:new Date().toISOString()};
  if(!verifyOnly){if(config.e2e)manifest.endToEnd=requireVerification(root,manifest,config.e2e);mkdirSync(resolve(root,'.bootstrap'),{recursive:true});writeFileSync(resolve(root,'.bootstrap/game-package.json'),JSON.stringify(manifest,null,2)+'\n');}
  return manifest;
}
