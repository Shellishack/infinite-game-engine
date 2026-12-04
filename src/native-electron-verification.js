import {_electron} from '@playwright/test';
import {join} from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {engineAttribution} from './engine-attribution.js';

export async function verifyElectronFixture({executablePath,args=[]}) {
  let saved;const data=await mkdtemp(join(tmpdir(),'ig-native-electron-'));
  try {
    for(let attempt=0;attempt<2;attempt++) {
      const env={...process.env,INFINITE_ELECTRON_TEST_DATA:data};delete env.ELECTRON_RUN_AS_NODE;
      if(process.platform==='win32')env.PATH=join(process.env.SystemRoot||'C:/Windows','System32');
      const application=await _electron.launch({executablePath,args,env});
      try {
        const page=await application.firstWindow();const errors=[];page.on('pageerror',error=>errors.push(error.message));
        const credit=page.getByRole('link',{name:engineAttribution.watermark,exact:true});
        await credit.waitFor({state:'visible'});
        if(await credit.getAttribute('href')!==engineAttribution.githubUrl)throw Error('Packaged home screen GitHub attribution is wrong');
        await page.getByRole('button',{name:'Play',exact:true}).click();
        await page.waitForFunction(()=>window.fixture&&document.querySelector('canvas')?.dataset.rendered==='true');
        if(attempt===0) {
          await page.evaluate(()=>window.fixture.start('Native desktop acceptance world','Player'));
          await page.waitForFunction(()=>window.fixture.connected&&window.fixture.player&&window.fixture.info&&window.fixture.diagnostics?.rulesVersion);
          await page.evaluate(()=>window.fixture.act({kind:'take'}));await page.waitForFunction(()=>window.fixture.player.inventory.ore===1);
          saved=await page.evaluate(()=>window.fixture.session.worldId);
        } else {
          await page.waitForFunction(()=>window.fixture.connected);
          const actual=await page.evaluate(()=>({id:window.fixture.session.worldId,ore:window.fixture.player.inventory.ore}));
          if(actual.id!==saved||actual.ore!==1)throw Error('Desktop save/session did not survive restart');
        }
        const prefs=await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences());
        if(!prefs.sandbox||prefs.nodeIntegration||!prefs.contextIsolation)throw Error('Renderer isolation changed');
        if(await page.evaluate(()=>!!window.INFINITE_ENGINE_CONFIG?.accessKey))throw Error('Loopback key leaked into renderer configuration');
        if(errors.length)throw Error(errors.join('\n'));
      }catch(error){const page=application.windows()[0];const state=await page?.evaluate(()=>({url:location.href,loaded:!!window.fixture,connected:window.fixture?.connected,error:window.fixture?.error,world:!!window.fixture?.world,ore:window.fixture?.player?.inventory?.ore})).catch(()=>null);throw Error(error.message+'; native fixture state: '+JSON.stringify(state));}
      finally{await application.close();}
    }
    return {passed:true,checks:['React home screen and engine credit','bundled utility-process engine','native Babylon rendering','authoritative action','restart save/session recovery','renderer isolation','main-process access key',...(process.platform==='win32'?['launch with no Node on PATH']:[])],completedAt:new Date().toISOString()};
  }finally{await rm(data,{recursive:true,force:true});}
}
