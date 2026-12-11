import { useEffect, useState } from 'react';
import { buildLivePreviewDoc } from '../utils/preview_renderer.js';
import { generateComponentCode, CODE_FORMATS } from '../utils/component_generator.js';
import { sanitizeComponent } from '../utils/sanitize.js';

interface Capture {
  name: string;
  html: string;
  css: string;
  width: number;
  viewport: number;
}
interface Saved extends Capture {id:string; savedAt:string}
const key = 'savedComponentsV1';

export function Library({capture}:{capture:Capture|null}) {
  const [items,setItems] = useState<Saved[]>([]);
  const [chosen,choose] = useState('');
  const [status,report] = useState('');
  const item = items.find(entry => entry.id === chosen);
  useEffect(() => {
    const changed = (updates:Record<string,chrome.storage.StorageChange>) => {
      if (updates[key]) setItems(updates[key].newValue || []);
    };
    chrome.storage.local.onChanged.addListener(changed);
    chrome.storage.local.get(key).then(data => setItems(data[key] || [])).catch(err=>report(err.message));
    return () => chrome.storage.local.onChanged.removeListener(changed);
  },[]);
  async function update(add:boolean) {
    try {
      await navigator.locks.request(key,async () => {
        const saved:Saved[] = (await chrome.storage.local.get(key))[key] || [];
        if (add && capture) {
          const entry = {...capture,html:sanitizeComponent(capture.html),id:crypto.randomUUID(),savedAt:new Date().toISOString()};
          if (JSON.stringify(entry).length > 250000 || saved.length >= 16) throw new Error('Library limit reached. Save a smaller capture or delete an entry.');
          await chrome.storage.local.set({[key]:[entry,...saved]});
          choose(entry.id); report('Saved in this browser.');
        } else {
          await chrome.storage.local.set({[key]:saved.filter(entry => entry.id !== chosen)});
          choose(''); report('Saved copy deleted.');
        }
      });
    } catch(error) { report(String(error)); }
  }
  return <details><summary>Saved components ({items.length})</summary>
    <p>Only components you save here are kept after navigation.</p>
    <button disabled={!capture} onClick={()=>update(true)}>Save current revision</button>
    <label>Saved copy<select value={chosen} onChange={e=>choose(e.target.value)}>
      <option value="">Select a saved component</option>
      {items.map(entry=><option key={entry.id} value={entry.id}>{entry.name} · {new Date(entry.savedAt).toLocaleString()}</option>)}
    </select></label>
    {item && <><small>Captured at viewport width {item.viewport}px; component width {item.width}px.</small>
      <iframe title="Saved component preview" sandbox="" referrerPolicy="no-referrer" srcDoc={buildLivePreviewDoc(sanitizeComponent(item.html),item.css,{width:item.width})}/>
      <button onClick={async()=>{try {await navigator.clipboard.writeText(generateComponentCode({},CODE_FORMATS.HTML_CSS,item.html,item.css));report('Copied saved HTML and CSS.');} catch {report('Clipboard unavailable.');}}}>Copy saved HTML + CSS</button>
      <button onClick={()=>update(false)}>Delete saved copy</button></>}
    <output>{status}</output>
  </details>;
}
