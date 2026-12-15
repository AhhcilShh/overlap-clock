import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const context = await browser.newContext({permissions:['clipboard-read','clipboard-write']});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.goto(process.env.TEST_URL || 'http://127.0.0.1:4173/');
  await page.locator('.city').first().waitFor();
  assert.equal(await page.locator('.city').count(),3);
  await page.locator('#day').fill('2026-01-15');
  await page.locator('#start').selectOption('64');
  assert.equal(await page.locator('.when strong').last().textContent(),'09:00');
  await page.locator('.strip').first().press('ArrowRight');
  assert.equal(await page.locator('#start').inputValue(),'65');
  await page.locator('.strip').first().locator('[data-slot="68"]').click();
  await page.locator('#duration').selectOption('60');
  await page.locator('#title').fill('Global planning');
  await page.locator('#copy').click();
  await page.locator('#notice').waitFor();
  assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/London/);
  const pending = page.waitForEvent('download');
  await page.locator('#download').click();
  const file = await pending;
  assert.match(file.suggestedFilename(),/\.ics$/);
  const data = await readFile(await file.path(),'utf8');
  assert.match(data,/DTSTART:20260115T100000Z/);
  assert.match(data,/DTEND:20260115T110000Z/);
  assert.match(data,/SUMMARY:Global planning/);
  await page.locator('#add').click();
  await page.locator('#search').fill('New York');
  await page.locator('[data-zone="America/New_York"]').click();
  await page.getByRole('button',{name:'Edit New York'}).click();
  await page.locator('#first').click();
  await page.locator('#day').fill('2026-11-01');
  assert.equal(await page.locator('#start option').count(),100);
  await page.getByRole('button',{name:'Edit New York'}).click();
  await page.locator('#remove').click();
  await page.reload();
  await page.locator('.city').first().waitFor();
  assert.equal(await page.locator('.city').count(),3);
  for (const width of [1280,768,390,320]) {
    await page.setViewportSize({width,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Overflow at ' + width);
  }
  assert.deepEqual(errors,[]);
  console.log('Passed time comparison, keyboard, clipboard, calendar file, cities, DST, persistence and mobile checks.');
} finally {
  await browser.close();
}
