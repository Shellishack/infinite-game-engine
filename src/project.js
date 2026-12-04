import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,lstatSync,realpathSync} from 'node:fs';
import {engineAttribution} from './engine-attribution.js';
import {resolve,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {requireRule as rule} from './core.js';
import {requireVerification} from './verification.js';
import {renderingProfile} from './rendering-policy.js';
export const sha256 = value => createHash('sha256').update(value).digest('hex');
// Reserved developer-owned content instructions, independent of gameSkills.
export function readGenerationGuidelines(projectDir) {
  const root=resolve(projectDir),folder=resolve(root,'generation-guideline');
  if(!existsSync(folder))return {files:[],text:''};
  const projectReal=realpathSync(root);let total=0;const files=[];
  function visit(path,depth){
    rule(depth<=16,'Generation guideline nesting exceeds 16 levels');
    rule(!lstatSync(path).isSymbolicLink(),'Generation guidelines cannot contain symbolic links');
    rule(realpathSync(path).startsWith(projectReal+sep),'Generation guidelines must stay inside their project');
    rule(lstatSync(path).isDirectory(),'generation-guideline must be a directory');
    for(const entry of readdirSync(path,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
      const file=resolve(path,entry.name);rule(!entry.isSymbolicLink(),'Generation guidelines cannot contain symbolic links');
      if(entry.isDirectory())visit(file,depth+1);
      else if(entry.isFile()&&/\.md$/i.test(entry.name)){
        rule(lstatSync(file).size<=64000,'Generation guideline file exceeds 64000 bytes');const bytes=readFileSync(file);
        total+=bytes.length;rule(total<=256000&&files.length<128,'Generation guidelines exceed 128 files or 256000 bytes');
        const text=bytes.toString('utf8');rule(!text.includes('\u0000'),'Generation guideline must be Markdown text');
        files.push({path:relative(root,file).split(sep).join('/'),hash:sha256(bytes),text});
      }
    }
  }
  visit(folder,0);
  return {files,text:files.map(file=>`### Project guideline: ${file.path}\n${file.text}`).join('\n\n')};
}
export function readGameplay(projectDir) {
  const text=readFileSync(resolve(projectDir,'gameplay.md'),'utf8');rule(text.trim().length>=100&&text.length<=65536,'gameplay.md must contain the game design (100–65536 characters)');
  return {text,hash:sha256(text)};
}
export function loadGameProject(definition,{projectDir=process.cwd()}={}) {
  const packageFile=resolve(projectDir,'package.json'),pkg=existsSync(packageFile)?JSON.parse(readFileSync(packageFile,'utf8')):{};
  const configPath=resolve(projectDir,'engine.project.json');const config=existsSync(configPath)?JSON.parse(readFileSync(configPath,'utf8')):{};definition.projectDir=resolve(projectDir);definition.verificationProfile=config.e2e||null;
  definition.gameplay=readGameplay(projectDir);
  definition.rendering=renderingProfile(config,pkg);
  const skillPath=resolve(projectDir,'skills',definition.id,'SKILL.md');
  const skillFiles=config.gameSkills??(existsSync(skillPath)?[relative(resolve(projectDir),skillPath)]:[]);
  rule(Array.isArray(skillFiles)&&skillFiles.length<=16,'Invalid game skill configuration');
  const instructions=skillFiles.map(file=>{rule(typeof file==='string'&&file.endsWith('.md'),'Game skill must be Markdown');const path=resolve(projectDir,file);rule(path.startsWith(resolve(projectDir)+sep)&&existsSync(path),'Game skill must stay inside its project');const text=readFileSync(path,'utf8');rule(text.length<=64000,'Game skill exceeds size limit');return text;});
  definition.generationInstructionBase??=definition.skill||'';const base=[...instructions,definition.generationInstructionBase].filter(Boolean).join('\n\n');rule(base.length<=128000,'Combined game skills exceed size limit');
  const guidelines=readGenerationGuidelines(projectDir);definition.generationGuidelines=guidelines.files;
  definition.skill=[base,guidelines.text].filter(Boolean).join('\n\n');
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
  const rendering=renderingProfile(config,pkg);
  const generationGuidelines=readGenerationGuidelines(root).files.map(({path,hash})=>({path,hash}));
  const entrypoints={client:choose(config.entrypoints?.client,['app/main.tsx','game/client/main.tsx','public/client.js','public/app.js']),rules:choose(config.entrypoints?.rules,['game/definition.js','adapter.js','game/engine/world.ts']),server:choose(config.entrypoints?.server,['server.js','server.mjs','game/server/index.ts'])};
  for(const [kind,path]of Object.entries(entrypoints)){rule(typeof path==='string',`Missing ${kind} entry point`);const absolute=resolve(root,path);rule(absolute.startsWith(root+sep)&&existsSync(absolute),`Invalid ${kind} entry point`);}
  const defaultSkill=`skills/${pkg.name}/SKILL.md`,skillDirs=config.gameSkills??(existsSync(resolve(root,defaultSkill))?[defaultSkill]:[]);rule(Array.isArray(skillDirs)&&skillDirs.length<=16,'Invalid game skill configuration');for(const path of skillDirs){rule(typeof path==='string'&&path.endsWith('.md'),'Game skill must be Markdown');const absolute=resolve(root,path);rule(absolute.startsWith(root+sep)&&existsSync(absolute),'Missing game-owned generation skill');}
  const sources=new Set([...Object.values(entrypoints),'gameplay.md',...skillDirs]);if(existsSync(configPath))sources.add('engine.project.json');if(config.logicSource)sources.add(config.logicSource);if(existsSync(resolve(root,'.bootstrap/logic.json')))sources.add('.bootstrap/logic.json');
  function collect(directory){const absolute=resolve(root,directory);if(!existsSync(absolute))return;for(const entry of readdirSync(absolute,{withFileTypes:true})){const path=directory+'/'+entry.name;if(entry.isDirectory()&&!['node_modules','.data','dist','assets'].includes(entry.name))collect(path);else if(entry.isFile()&&/\.(js|mjs|ts|tsx|css|json)$/.test(entry.name))sources.add(path);}}
  for(const directory of ['app','game','src'])collect(directory);
  for(const item of config.bootstrapChunks||[]){rule(item&&/^[a-z0-9-]{1,80}$/.test(item.target)&&typeof item.file==='string','Invalid bootstrap chunk entry');const absolute=resolve(root,item.file);rule(absolute.startsWith(root+sep)&&existsSync(absolute),'Invalid bootstrap chunk path');JSON.parse(readFileSync(absolute,'utf8'));sources.add(item.file);}
  const hashes=Object.fromEntries([...sources].map(path=>[path,sha256(readFileSync(resolve(root,path)))]));
  const compiledPath=resolve(root,'.bootstrap/logic.json');const compiled=existsSync(compiledPath)?JSON.parse(readFileSync(compiledPath,'utf8')):null;if(compiled)rule(compiled.gameplayHash===gameplay.hash,'Compiled logic belongs to a stale gameplay design');
  const manifest={logicModules:compiled?.modules||[],logicVerification:compiled?.verification,logicChecks:compiled?.checks||[],format:'infinite-games-bootstrap',version:1,rendering,gameId:config.gameId||pkg.name,gameplayHash:gameplay.hash,entrypoints,sourceHashes:hashes,engine:{package:'@infinite-games/engine',range:pkg.dependencies?.['@infinite-games/engine']||'independent-legacy-runtime'},contentContract:config.contentContract||`${pkg.name}/rules-${config.rulesVersion||1}`,rulesVersion:config.rulesVersion||1,runtimeGeneration:{assets:true,story:true,content:true,agentBehavior:'isolated-code-api-v1',coreExtensions:'explicit-versioned-code-api-v1'},bootstrapChunks:config.bootstrapChunks||[],createdAt:new Date().toISOString()};
  manifest.generationGuidelines=generationGuidelines;
  Object.assign(manifest.engine,engineAttribution);
  if(!verifyOnly){if(config.e2e)manifest.endToEnd=requireVerification(root,manifest,config.e2e);mkdirSync(resolve(root,'.bootstrap'),{recursive:true});writeFileSync(resolve(root,'.bootstrap/game-package.json'),JSON.stringify(manifest,null,2)+'\n');}
  return manifest;
}
