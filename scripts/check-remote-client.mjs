import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {resolve,join,extname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from '@playwright/test';
import {createCoopServer} from '../src/co-op-server.js';
import {loadGameProject} from '../src/project.js';
import assert from 'node:assert/strict';
const project=resolve(import.meta.dirname,'../../infinite-automation'),{definition}=await import('../../infinite-automation/game/definition.js');loadGameProject(definition,{projectDir:project});
const root=await mkdtemp(join(tmpdir(),'ig-remote-client-')),publicDir=join(project,'dist'),key='fixture-engine-access-key-123456';let engine,browser;
const website=createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),path=resolve(publicDir,'.'+(url.pathname==='/'?'/index.html':url.pathname));assert.ok(path.startsWith(publicDir+sep));const file=await readFile(path);res.setHeader('Content-Type',{'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png'}[extname(path)]||'application/octet-stream');res.end(file);}catch{res.writeHead(404);res.end();}});
try{await new Promise(r=>website.listen(0,'127.0.0.1',r));const clientOrigin=`http://127.0.0.1:${website.address().port}`;
 engine=createCoopServer({definition,root:join(root,'world'),publicDir,libraryRoot:join(root,'library'),communityUrl:'',host:'127.0.0.1',port:0,accessKey:key,allowedOrigins:[clientOrigin],harness:{capabilities:[]}});const address=await engine.start(),engineUrl=`http://127.0.0.1:${address.port}`;
 browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1280,height:800}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(({url,key})=>{window.INFINITE_ENGINE_CONFIG={url,accessKey:key};},{url:engineUrl,key});await page.goto(clientOrigin+'/?server='+encodeURIComponent(engineUrl));await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.renderedPlayerX!==undefined);
 const session=await page.evaluate(base=>JSON.parse(localStorage.getItem('Infinite Automation@'+base)),engineUrl);assert.ok(session);assert.equal(await fetch(clientOrigin+'/api/info').then(r=>r.status),404,'Website should have no engine API');
 const player=()=>engine.runtime.store.load(session.worldId).players[session.playerId];const before=player().x;await page.keyboard.down('d');await page.waitForTimeout(400);await page.keyboard.press(' ');await page.waitForTimeout(150);assert.ok(player().x>before);assert.ok(player().z<9);await page.keyboard.up('d');
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'Community library',exact:true}).click();await page.getByRole('heading',{name:'Community chunk library',exact:true}).waitFor();assert.deepEqual(errors,[]);console.log('Remote client: independent website origin, authenticated HTTP/WS, engine assets, walking jump and community API passed');
}finally{await browser?.close();await engine?.close();await new Promise(r=>website.close(r));await rm(root,{recursive:true,force:true});}
