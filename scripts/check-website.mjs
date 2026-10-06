import { chromium } from '@playwright/test';
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  const page = await browser.newPage({viewport:{width:1280,height:900}}); await page.goto('http://127.0.0.1:8796');
  await page.getByRole('heading',{name:'Infinite Zombie Survival',exact:true}).waitFor();
  if (await page.locator('.game-card').count() !== 9) throw new Error('Catalog should contain nine gameplay types');
  await page.getByRole('button',{name:'Playable',exact:true}).click(); if (await page.locator('.game-card').count() !== 6) throw new Error('Playable filter should show six prototypes');
  await page.getByRole('button',{name:'In development',exact:true}).click(); if (await page.locator('.game-card').count() !== 3) throw new Error('Planned filter should show three types');
  await page.setViewportSize({width:390,height:844}); if (await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw new Error('Mobile catalog overflow');
  console.log('Website catalog: names, status filters, desktop and mobile passed');
} finally { await browser.close(); }
