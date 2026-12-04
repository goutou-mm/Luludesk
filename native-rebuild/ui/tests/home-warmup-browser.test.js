import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createBrowserHarness} from './component-settings-browser.mjs';

test('manager starts with desktop modules and ignores the old wallpaper cover cache', {
  skip:process.env.LUME_UI_BROWSER_TESTS!=='1',timeout:45000,
}, async () => {
  const output=fileURLToPath(new URL('../../../build-artifacts/manager-home-browser',import.meta.url));
  const harness=await createBrowserHarness(output);
  try {
    const page=await harness.browser.newPage();
    const errors=[],wallpaperRequests=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>{
      if(request.url().includes('step2-retired-cover'))wallpaperRequests.push(request.url());
    });
    await page.addInitScript(()=>{
      const cover='https://static.lumedesktop.com/step2-retired-cover.jpg';
      localStorage.setItem('lume.home.hero',JSON.stringify({id:'old',title:'Old cover',source:cover,url:cover}));
      const listeners=new Set(),commands=[];
      window.managerFixture={commands,hide(){
        listeners.forEach(listener=>listener({data:{version:1,type:'visibility',visible:false,generation:1}}));
      }};
      window.chrome={webview:{
        addEventListener(name,listener){if(name==='message')listeners.add(listener);},
        removeEventListener(name,listener){if(name==='message')listeners.delete(listener);},
        postMessage(command){commands.push(command);},
      }};
    });
    await page.goto(harness.origin);
    await page.locator('[data-open="dock"]').waitFor();
    await page.waitForFunction(()=>window.managerFixture.commands.includes('v1|ready'));
    assert.equal(await page.locator('[data-view="wallpaperLocal"], [data-view="wallpaperOfficial"], .HomeHero').count(),0);

    await page.locator('.SearchInput').fill('Dock');
    await page.locator('.SearchInput').press('Enter');
    await page.locator('.SearchResultsLayout [data-open="dock"]').waitFor();
    await page.locator('.SearchResultsHead [data-action="back"]').click();
    await page.locator('[data-open="widgets"]').click();
    await page.locator('[data-open="clock"]').waitFor();
    assert.equal(await page.locator('.lume-titlebar__login').count(),0);
    await page.locator('[data-open="globalAppearance"]').click();
    await page.locator('[data-global-material="frosted-glass"]').click();
    await page.waitForFunction(()=>window.managerFixture.commands.includes('v1|clock|material|frosted-glass'));
    await page.locator('[data-titlebar-settings]').click();
    await page.locator('[data-settings-panel="general"]').waitFor();
    assert.equal(await page.locator('[data-settings-section="user"]').count(),0);
    assert.equal(await page.locator('[data-setting="balancedMode"],[data-settings-action="chooseWallpaperDirectory"]').count(),0);
    assert.equal(await page.locator('[data-settings-action="chooseDataDirectory"]').isVisible(),true);

    await page.evaluate(()=>window.managerFixture.hide());
    await page.waitForFunction(()=>window.managerFixture.commands.some(command=>
      command.scope==='lifecycle'&&command.action==='cleanup'&&command.generation===1));
    assert.deepEqual(wallpaperRequests,[]);
    assert.deepEqual(errors,[]);
  } finally {
    await harness.close();
  }
});
