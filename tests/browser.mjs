import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { transform } from 'esbuild';

const fixture = '<main id="card" style="padding:24px"><h2>Example</h2><input type="password" value="private-fixture"><textarea>private-fixture</textarea><button>Continue</button></main>';
const extension = resolve('dist');
let browser;
try {
  browser = await chromium.launchPersistentContext('',{
    channel:'chromium', headless:true, executablePath:process.env.DOMLENS_CHROMIUM,
    args:['--disable-extensions-except='+extension,'--load-extension='+extension]
  });
  const worker = browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker');
  const origin = await worker.evaluate(()=>chrome.runtime.getURL('').slice(0,-1));
  const tab = await browser.newPage();
  await browser.route('https://api.groq.com/domlens-fixture', route => route.fulfill({contentType:'text/html',body:fixture}));
  await tab.goto('https://api.groq.com/domlens-fixture');
  const second = await browser.newPage();
  await second.goto(tab.url());
  const [a,b] = await worker.evaluate(async () => (await chrome.tabs.query({})).filter(t=>t.url === 'https://api.groq.com/domlens-fixture').map(t=>t.id));
  assert.ok(a && b,'two fixture tabs');
  // Direct injection tests the packed agent independently from browser-action permission prompts.
  await worker.evaluate(async ids => {
    for (const tabId of ids) await chrome.scripting.executeScript({target:{tabId},files:['content/agent.js']});
  },[a,b]);
  const command = (tabId,action) => worker.evaluate(({tabId,action})=>chrome.tabs.sendMessage(tabId,{action}),{tabId,action});
  assert.equal((await command(a,'TOGGLE_INSPECT')).active,true);
  assert.equal((await command(b,'GET_INSPECT_STATE')).active,false);
  await tab.locator('main').click({position:{x:1,y:1}});
  assert.equal((await command(a,'GET_INSPECT_STATE')).active,false);
  const selection = await command(a,'READ_SELECTION');
  assert.equal(selection.data.tag,'MAIN');
  assert.ok(!JSON.stringify(selection).includes('private-fixture'));
  const pages = await browser.newPage();
  await pages.goto(origin+'/options/index.html');
  await pages.getByLabel('API key').fill('local-fixture-key');
  await pages.getByRole('button',{name:'Save configuration'}).click();
  await pages.getByText('Configuration saved.').waitFor();
  assert.ok(!JSON.stringify(await worker.evaluate(()=>chrome.storage.sync.get())).includes('local-fixture-key'));
  await pages.getByRole('button',{name:'Remove key'}).click();
  await pages.getByText('Key removed.').waitFor();
  const code = await pages.evaluate(async data => {
    const {generateComponentCode} = await import('../utils/component_generator.js');
    return generateComponentCode(data,'react',data.componentHtml,data.componentCss);
  },selection.data);
  await transform(code,{loader:'jsx'});
  await pages.goto(origin+'/sidepanel/index.html');
  await pages.getByRole('button',{name:'Pick an element'}).waitFor();
  await tab.bringToFront();
  await pages.getByRole('heading',{name:'main',exact:true}).waitFor();
  await pages.getByRole('button',{name:'Edit',exact:true}).click();
  await pages.getByLabel('Edit instruction').fill('make background blue');
  await pages.getByRole('button',{name:'Apply edit'}).click();
  await pages.getByText('Edited locally.').waitFor();
  assert.equal((await command(a,'READ_SELECTION')).position,1);
  await pages.getByRole('button',{name:'Undo'}).click();
  await pages.getByRole('button',{name:'Redo'}).click();
  await pages.getByRole('button',{name:'Compare original'}).click();
  const frame = pages.frameLocator('iframe');
  assert.equal(await frame.locator('#card').count(),1);
  await second.bringToFront();
  await pages.getByText(/Select an element to inspect/).waitFor();
  await tab.bringToFront();
  await pages.getByLabel('Edit instruction').waitFor();
  assert.equal(await pages.getByLabel('Edit instruction').inputValue(),'make background blue');
  await pages.getByRole('button',{name:'Export',exact:true}).click();
  await pages.getByLabel('Format').selectOption('tsx');
  await transform(await pages.locator('pre').innerText(),{loader:'tsx'});
  await pages.getByRole('button',{name:'Select first child'}).click();
  await pages.getByRole('heading',{name:'h2',exact:true}).waitFor();
  console.log('Passed: tab isolation, capture privacy, credentials, shared edits, undo/redo, draft restoration, hierarchy, preview, JSX and TSX export.');
} finally {
  await browser?.close();

}
