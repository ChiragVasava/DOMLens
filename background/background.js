import { callLlmEditComponent, callLlmGenerateReact, getLlmConfig } from '../utils/llm_service.js';
import { ACTIONS } from '../utils/constants.js';

async function dispatch(action) {
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  if (!tab?.id) throw new Error('No active tab.');
  const target = {tabId: tab.id};
  if (action === ACTIONS.TOGGLE_INSPECT) {
    await chrome.scripting.executeScript({target,files:['content/agent.js']});
  }
  try {
    return await chrome.tabs.sendMessage(tab.id, {action}, {frameId: 0});
  } catch (error) {
    if (action === ACTIONS.GET_INSPECT_STATE) return {active: false};
    throw error;
  }
}

chrome.commands.onCommand.addListener(command => {
  if (command === 'toggle-inspect-mode') dispatch(ACTIONS.TOGGLE_INSPECT).catch(console.warn);
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!sender.url?.startsWith(chrome.runtime.getURL('')) || ![ACTIONS.TOGGLE_INSPECT, ACTIONS.GET_INSPECT_STATE].includes(message.action)) return;
  dispatch(message.action).then(respond, () => respond({error: 'Inspection is unavailable on this page.'}));
  return true;
});

chrome.runtime.onInstalled.addListener(() => { getLlmConfig().catch(console.error); });
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.action !== 'OPEN_OPTIONS') return;
  chrome.runtime.openOptionsPage().then(() => respond(true), () => respond(false));
  return true;
});
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'component-ai' || port.sender?.id !== chrome.runtime.id) return;
  const controller = new AbortController();
  port.onDisconnect.addListener(() => controller.abort());
  let started = false;
  port.onMessage.addListener(async ({kind,payload}) => {
    if (started) return;
    started = true;
    const timeout = setTimeout(() => {
      if (!controller.signal.aborted) port.postMessage({error:'The AI request timed out. Your component was not changed.'});
      controller.abort();
    }, 90000);
    try {
      if (!['edit','react'].includes(kind) || !payload || JSON.stringify(payload).length > 512000) throw new Error('Select a smaller component for AI editing.');
      const run = kind === 'edit' ? callLlmEditComponent : callLlmGenerateReact;
      const result = await run({...payload,signal:controller.signal});
      if (!controller.signal.aborted) port.postMessage({result});
    } catch(error) {
      if (!controller.signal.aborted) port.postMessage({error:error.message});
    } finally { clearTimeout(timeout); }
  });
});
