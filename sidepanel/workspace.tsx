import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { sanitizeComponent } from '../utils/sanitize.js';
import { generateComponentCode, CODE_FORMATS } from '../utils/component_generator.js';
import { detectSimpleTextEdit, detectSimpleStyleEdit } from '../utils/text_editor.js';
import { buildLivePreviewDoc } from '../utils/preview_renderer.js';
import { requestAi } from '../utils/ai_client.js';

interface Snapshot {
  version: 1; revision:number; position:number; historyLength:number; current:Revision;
  id: string;
  data: {tag: string; selector: string; componentHtml: string; componentCss: string;
    diagnostics: {styleLimitReached:boolean; viewportWidth:number; viewportHeight:number; frame:boolean; hasParent:boolean; hasChild:boolean}; widthPx: number; heightPx: number; effectiveBg: string; effectiveColor: string; colorScheme: string};
  assets: {name: string; url: string}[];
}
type Revision = {html: string; css: string};

function Workspace() {
  const [snapshot, select] = useState<Snapshot | null>(null);
  const selectedTab = useRef<number|undefined>(undefined);
  const drafts = useRef(new Map<string,string>());
  const [instruction, draft] = useState('');
  const [status, notify] = useState('');
  const [view, show] = useState('Inspect');
  const [original, compare] = useState(false);
  const [format, setFormat] = useState(CODE_FORMATS.HTML_CSS);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const current = snapshot?.current;

  useEffect(() => {
    let generation = 0;
    let identity = '';
    let revision = -1;
    let alive = true;
    async function refresh() {
      const request = ++generation;
      const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
      const result: Snapshot | null = tab?.id ? await chrome.tabs.sendMessage(tab.id,{action:'READ_SELECTION'},{frameId:0}).catch(() => null) : null;
      if (!alive || request !== generation) return;
      const next = String(tab?.id) + ':' + (result?.id || '');
      if (identity === next && revision === result?.revision) return;
      const changed = identity !== next;
      selectedTab.current = tab?.id;
      revision = result?.revision ?? -1;
      identity = next;
      pending.current?.abort();
      pending.current = null;
      setBusy(false);
      select(result);
      if (changed) { draft(drafts.current.get(next) || ''); compare(false); notify(''); }
    }
    function message(msg: {action:string}) { if (msg.action === 'SELECTION_CHANGED') void refresh(); }
    function updated(_id:number, change:chrome.tabs.OnUpdatedInfo) { if (change.status === 'loading' || change.status === 'complete') void refresh(); }
    chrome.runtime.onMessage.addListener(message);
    chrome.tabs.onActivated.addListener(refresh);
    chrome.tabs.onUpdated.addListener(updated);
    void refresh();
    return () => {
      alive = false; pending.current?.abort();
      chrome.runtime.onMessage.removeListener(message);
      chrome.tabs.onActivated.removeListener(refresh);
      chrome.tabs.onUpdated.removeListener(updated);
    };
  }, []);

  async function change(next?: Revision, position?: number) {
    if (!snapshot || !selectedTab.current) return false;
    const reply = await chrome.tabs.sendMessage(selectedTab.current,{action:'CHANGE_REVISION',id:snapshot.id,base:snapshot.revision,next,position},{frameId:0}).catch(()=>null);
    if (!reply?.ok) notify(reply?.error || 'Selection is unavailable.');
    compare(false);
    return Boolean(reply?.ok);
  }
  async function apply() {
    if (!snapshot || !current || !instruction.trim() || pending.current) return;
    const local = detectSimpleTextEdit(instruction,current.html) || detectSimpleStyleEdit(instruction,current.html,current.css);
    if (local) {
      if (await change({html:local.html,css:'css' in local ? String(local.css) : current.css})) notify('Edited locally.');
      return;
    }
    const controller = new AbortController();
    pending.current = controller; setBusy(true);
    try {
      const result = await requestAi('edit',{instruction,currentHtml:current.html,currentCss:current.css,elementData:{tag:snapshot.data.tag},signal:controller.signal});
      if (!controller.signal.aborted) {
        if (await change({html:sanitizeComponent(result.html),css:result.css})) notify('AI edit applied. Undo to revert.');
      }
    } catch(error) { if (pending.current === controller) notify(controller.signal.aborted ? 'Canceled.' : String(error)); }
    finally { if (pending.current === controller) { pending.current = null; setBusy(false); } }
  }
  const revision = original && snapshot ? {html:snapshot.data.componentHtml,css:snapshot.data.componentCss} : current;
  const preview = revision && snapshot && buildLivePreviewDoc(sanitizeComponent(revision.html),revision.css,{...snapshot.data,width:snapshot.data.widthPx});
  const code = snapshot && current && view === 'Export' ? generateComponentCode(snapshot.data,format,current.html,current.css) : '';
  return <>
    <header><h1>DOMLens</h1><button onClick={() => chrome.runtime.openOptionsPage()}>Settings</button></header>
    <button onClick={async () => {
      const reply = await chrome.runtime.sendMessage({action:'TOGGLE_INSPECT'});
      notify(reply?.error || (reply?.active ? 'Click an element. Escape cancels.' : 'Picking stopped.'));
    }}>Pick an element</button>
    <output aria-live="polite">{status}</output>
    {!snapshot || !current ? <p>Select an element to inspect its layout, edit a copy, or export code. Basic edits stay in your browser.</p> : <>
      <h2>{snapshot.data.tag.toLowerCase()}</h2><small>{snapshot.data.selector} · {snapshot.data.widthPx} × {snapshot.data.heightPx} px</small>
      <div className="actions">{(['parent','child'] as const).map(direction =>
        <button key={direction} disabled={direction==='parent' ? !snapshot.data.diagnostics.hasParent : !snapshot.data.diagnostics.hasChild} onClick={async()=>{
          const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
          if (!tab?.id) return;
          const reply=await chrome.tabs.sendMessage(tab.id,{action:'MOVE_SELECTION',direction},{frameId:0}).catch(()=>null);
          if (!reply?.moved) notify(reply?.error || 'Element unavailable. Pick again.');
        }}>{direction==='parent'?'Select parent':'Select first child'}</button>)}</div>
      <small>Captured at {snapshot.data.diagnostics.viewportWidth} x {snapshot.data.diagnostics.viewportHeight}. {snapshot.data.diagnostics.styleLimitReached && 'Only the first 250 descendants have computed styles.'} {snapshot.data.diagnostics.frame && 'Frame contents are not included.'}</small>
      <nav>{['Inspect','Edit','Export'].map(name => <button key={name} aria-pressed={view === name} onClick={() => show(name)}>{name}</button>)}</nav>
      <hr/>
      {view !== 'Export' && <><iframe title="Component preview" sandbox="" referrerPolicy="no-referrer" srcDoc={preview || ''}/>
        {snapshot.historyLength > 1 && <button onClick={() => compare(!original)}>{original ? 'Show current' : 'Compare original'}</button>}</>}
      {view === 'Inspect' && <><details><summary>Computed CSS</summary><pre>{current.css}</pre></details>
        <details><summary>Assets ({snapshot.assets.length})</summary>{snapshot.assets.map((asset,i) => <p key={i}>{asset.name}<small>{asset.url.startsWith('data:') ? 'Embedded' : 'External resource'}</small></p>)}</details></>}
      {view === 'Edit' && <><label>Edit instruction<textarea value={instruction} onChange={e=>{
          draft(e.target.value);
          drafts.current.set(String(selectedTab.current)+':'+snapshot.id,e.target.value);
          if (drafts.current.size > 20) drafts.current.delete(drafts.current.keys().next().value!);
        }}/></label>
        <small>Simple changes run locally. Other instructions send this component to your configured AI provider.</small>
        <div className="actions"><button disabled={busy || !instruction.trim()} onClick={apply}>Apply edit</button>
        {busy && <button onClick={()=>pending.current?.abort()}>Cancel</button>}
        <button disabled={busy || snapshot.position === 0} onClick={()=>change(undefined,snapshot.position-1)}>Undo</button>
        <button disabled={busy || snapshot.position+1 >= snapshot.historyLength} onClick={()=>change(undefined,snapshot.position+1)}>Redo</button>
        <button disabled={busy || snapshot.position === 0} onClick={()=>change(undefined,0)}>Restore original</button></div></>}
      {view === 'Export' && <><label>Format<select value={format} onChange={e=>setFormat(e.target.value)}>
        <option value={CODE_FORMATS.HTML_CSS}>HTML + CSS</option><option value={CODE_FORMATS.REACT}>React + Tailwind</option><option value={CODE_FORMATS.TSX}>TypeScript React</option></select></label>
        <button onClick={async()=>{try {await navigator.clipboard.writeText(code);notify('Copied.');} catch {notify('Copy failed. Select the code below instead.');}}}>Copy code</button>
        <button onClick={()=>{const url=URL.createObjectURL(new Blob([code],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download='component.'+(format===CODE_FORMATS.TSX?'tsx':format===CODE_FORMATS.REACT?'jsx':'html');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Download</button>
        <pre>{code}</pre></>}
    </>}
  </>;
}
createRoot(document.getElementById('root')!).render(<Workspace/>);
