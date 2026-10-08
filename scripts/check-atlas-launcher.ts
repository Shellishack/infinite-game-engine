import {chromium} from '@playwright/test';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
const project=resolve(process.argv[2]||'test/fixtures/packaging'),native=join(project,'.infinite-native/electron');
const setup=join(native,'out/make/infinity-atlas/x64/games.infinite.packaging_fixture-0.1.0-Infinity-Atlas-Setup.exe');
const root=await mkdtemp(join(tmpdir(),'atlas-launcher-qa-'));
const server=createServer();await new Promise<void>(done=>server.listen(0,'127.0.0.1',done));const port=(server.address() as {port:number}).port;await new Promise<void>(done=>server.close(()=>done()));
const env={...process.env,INFINITE_INSTALLER_TEST_ROOT:root};delete (env as NodeJS.ProcessEnv).ELECTRON_RUN_AS_NODE;
const processHandle=spawn(setup,['--remote-debugging-port='+port],{env,stdio:'ignore',windowsHide:true});
let browser:Awaited<ReturnType<typeof chromium.connectOverCDP>>|undefined;
try{
  let error:unknown;
  for(let attempt=0;attempt<120;attempt++){
    if(processHandle.exitCode!==null)throw Error('NSIS launcher exited before showing setup');
    try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:500});break;}catch(issue){error=issue;await new Promise(done=>setTimeout(done,500));}
  }
  if(!browser)throw Error('Could not connect to the extracted setup UI: '+String(error));
  const context=browser.contexts()[0];let page=context.pages()[0];if(!page)page=await context.waitForEvent('page');
  await page.waitForFunction(()=>!!window.atlasReady);await page.evaluate(()=>window.atlasReady);
  await page.getByRole('button',{name:'Install',exact:true}).waitFor();
  if(!page.url().includes('app.asar/windows-ui/index.html'))throw Error('Launcher did not open the packaged Atlas UI');
  await page.screenshot({path:join(native,'atlas-launcher-native.png')});
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  if(processHandle.exitCode===null)await new Promise<void>((done,reject)=>{const timer=setTimeout(()=>reject(Error('Launcher did not exit after cancel')),20000);processHandle.once('exit',()=>{clearTimeout(timer);done();});});
  const report={passed:true,checks:['actual NSIS executable extracts and opens Atlas UI','manual Install controls present','Cancel closes setup and launcher'],completedAt:new Date().toISOString()};
  await writeFile(join(native,'atlas-launcher-checks.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{await browser?.close().catch(()=>{});if(processHandle.exitCode===null)processHandle.kill();if(!root.startsWith(join(tmpdir(),'atlas-launcher-qa-')))throw Error('Unsafe launcher test cleanup');await rm(root,{recursive:true,force:true});}
