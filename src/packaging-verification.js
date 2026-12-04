import {chromium} from '@playwright/test';
import {createCoopServer} from './co-op-server.js';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {engineAttribution} from './engine-attribution.js';

/** Dedicated fixture suite; production games retain their own acceptance profiles. */
export async function verifyPackagingFixture({projectDir,definition,publicDir=join(projectDir,'dist'),offline=false}) {
  if(definition.id!=='packaging-fixture')throw Error('Packaging fixture suite is restricted to the test fixture');
  const root=await mkdtemp(join(tmpdir(),'ig-native-verify-'));let service,browser,page;
  const errors=[];try{
    service=createCoopServer({definition,root,publicDir,host:'127.0.0.1',port:0,verifyPublications:false,libraryRoot:join(root,'community'),harness:{capabilities:[]}});
    const address=await service.start();browser=await chromium.launch({headless:true,...(process.env.INFINITE_TEST_CHROME_CHANNEL?{channel:process.env.INFINITE_TEST_CHROME_CHANNEL}:{})});
    page=await browser.newPage(offline?{hasTouch:true,isMobile:true,viewport:{width:412,height:915}}:{});page.on('pageerror',error=>errors.push(error.message));
    const play = page.getByRole('button',{name:'Play',exact:true});
    await page.goto(`http://127.0.0.1:${address.port}`);
    const credit = page.getByRole('link',{name:engineAttribution.watermark,exact:true});
    await credit.waitFor({state:'visible'});
    if(await credit.getAttribute('href')!==engineAttribution.githubUrl)throw Error('Home screen GitHub attribution is wrong');
    if(await page.locator('canvas').count())throw Error('Gameplay mounted before Play');
    if(offline)await play.tap();else await play.click();
    await page.waitForFunction(()=>window.fixture&&document.querySelector('canvas')?.dataset.rendered==='true');
    if(await credit.count())throw Error('Home screen credit remained visible during gameplay');
    if(offline)await page.context().setOffline(true);
    await page.evaluate(()=>window.fixture.start('Packaging acceptance world','Player'));
    await page.waitForFunction(()=>window.fixture.connected&&window.fixture.world);
    await page.evaluate(()=>window.fixture.act({kind:'take'}));
    await page.waitForFunction(()=>window.fixture.player.inventory.ore===1);
    const id=await page.evaluate(()=>window.fixture.session.worldId);
    if(offline){
      await page.context().setOffline(false);
      const hosted=service.runtime.create('Separate multiplayer fixture world');
      await page.evaluate(worldId=>window.fixture.start('', 'Guest',worldId),hosted.id);
      await page.waitForFunction(worldId=>window.fixture?.connected&&window.fixture.session?.worldId===worldId,hosted.id);
      await page.evaluate(()=>window.fixture.act({kind:'take'}));await page.waitForFunction(()=>window.fixture.player.inventory.ore===1);
      if(service.runtime.store.load(hosted.id).state.storage.ore!==1)throw Error('Multiplayer action did not commit on host');
      await page.evaluate(()=>window.fixture.resumeLocal());
      await page.waitForFunction(worldId=>window.fixture?.connected&&window.fixture.session?.worldId===worldId,id);
      if(await page.evaluate(()=>window.fixture.player.inventory.ore)!==1)throw Error('Multiplayer changed local inventory');
    }
    if(offline){await page.context().setOffline(false);await page.reload();await play.tap();await page.waitForFunction(()=>window.fixture?.connected);const resumed=await page.evaluate(()=>({id:window.fixture.session.worldId,ore:window.fixture.player.inventory.ore}));if(resumed.id!==id||resumed.ore!==1)throw Error('Offline save did not survive reload');}
    await page.goto(`http://127.0.0.1:${address.port}/?skip-home`);
    await page.waitForFunction(()=>window.fixture&&document.querySelector('canvas')?.dataset.rendered==='true');
    if(await credit.count())throw Error('Home screen credit is visible with the module disabled');
    if(errors.length)throw Error(errors.join('\n'));
    return {format:'infinite-games-e2e',version:1,passed:true,suite:'packaging-fixture',checks:['Optional React home screen and engine credit','Babylon rendering','authoritative action',...(offline?['touch activation of Play','airplane-mode actions','IndexedDB persistence across reload','multiplayer host authority','local save preserved after multiplayer']:[])],completedAt:new Date().toISOString()};
  }catch(error){const state=await page?.evaluate(()=>({loaded:!!window.fixture,mode:window.fixture?.mode,connected:window.fixture?.connected,error:window.fixture?.error,world:!!window.fixture?.world,ore:window.fixture?.player?.inventory?.ore})).catch(()=>null);throw new Error(error.message+'\nFixture state: '+JSON.stringify(state)+(errors.length?'\nBrowser errors: '+errors.join('\n'):''),{cause:error});}
  finally{await browser?.close();await service?.close();await rm(root,{recursive:true,force:true});}
}
