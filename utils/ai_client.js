export function requestAi(kind, {signal, ...payload}) {
  return new Promise((resolve, reject) => {
    const port = chrome.runtime.connect({name:'component-ai'});
    function abort() { port.disconnect(); reject(new DOMException('Request canceled','AbortError')); }
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort',abort,{once:true});
    port.onMessage.addListener(reply => {
      signal?.removeEventListener('abort',abort);
      port.disconnect();
      if (reply.error) reject(new Error(reply.error)); else resolve(reply.result);
    });
    port.onDisconnect.addListener(() => {
      signal?.removeEventListener('abort',abort);
      reject(new Error(chrome.runtime.lastError?.message || 'AI connection closed.'));
    });
    const data = {...payload, elementData:{tag:payload.elementData?.tag}};
    port.postMessage({kind,payload:data});
  });
}