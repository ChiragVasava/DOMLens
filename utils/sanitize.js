import DOMPurify from 'dompurify';

// Preserve visual custom elements while removing active documents and navigational metadata.
export function sanitizeComponent(html) {
  return DOMPurify.sanitize(html,{
    USE_PROFILES:{html:true,svg:true,svgFilters:true},
    FORBID_TAGS:['iframe','object','embed','template','base','meta','link','foreignObject','animate','set','script'],
    FORBID_ATTR:['srcdoc','formaction','action','nonce','autofocus'],
    CUSTOM_ELEMENT_HANDLING:{tagNameCheck:/^[a-z][a-z0-9]*-[a-z0-9-]+$/}
  });
}
