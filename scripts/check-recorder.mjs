import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const browser = await chromium.launch(process.env.CHROME_CHANNEL ? {channel:process.env.CHROME_CHANNEL} : {});
try {
  const page = await browser.newPage();
  const source = await readFile(new URL('../client/recorder.js',import.meta.url),'utf8');
  await page.route('http://localhost/**', route => route.fulfill(route.request().url().endsWith('.js')
    ? {body:source, contentType:'text/javascript'}
    : {body:'<canvas width="160" height="90"></canvas>',contentType:'text/html'}));
  await page.goto('http://localhost/');
  const result = await page.evaluate(async () => {
    const {recordLive,createMovieRecorder}=await import('/recorder.js');
    const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
    const rates=[];
    for(const fps of [24,30,60]){
      const rec=await createMovieRecorder(canvas,fps===30?{}:{fps});
      for(let i=0;i<fps;i++){
        ctx.fillStyle='black';ctx.fillRect(0,0,160,90);
        ctx.fillStyle='red';ctx.fillRect(i*2,12,16,16);
        await rec.capture();
      }
      const data=new DataView(await (await rec.stop()).arrayBuffer());
      let offset=32;
      for(let i=0;i<fps;i++){
        if(data.getBigUint64(offset+4,true)!==BigInt(i))throw Error('Invalid timestamp');
        offset+=12+data.getUint32(offset,true);
      }
      if(offset!==data.byteLength||data.getUint32(24,true)!==fps||rec.duration!==1)throw Error('Invalid length');
      rates.push(data.getUint32(16,true));
    }
    const burst=await createMovieRecorder(canvas);
    const pending=Array.from({length:20},()=>burst.capture());
    await Promise.all([...pending,burst.stop()]);
    const live=await recordLive({canvas,fps:24});
    for(let i=0;i<8;i++){ctx.fillRect(i,0,5,5);await new Promise(r=>setTimeout(r,45))}
    const movie=await live.stop();
    const invalid=await createMovieRecorder(canvas,{fps:0}).then(()=>false,e=>e instanceof RangeError);
    return {rates,invalid,live:movie.size>0&&movie.type.startsWith('video/')};
  });
  assert.deepEqual(result,{rates:[24,30,60],invalid:true,live:true});
  console.log(result);
} finally {await browser.close()}
