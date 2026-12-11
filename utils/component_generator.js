import { mapStylesToTailwind } from './tailwind_mapper.js';

export const CODE_FORMATS = {
  HTML_CSS: 'html+css',
  REACT:    'react',
  TSX:      'tsx'
};

// ─────────────────────────────────────────────────────────────────
// Custom Web Component → Standard Semantic HTML element map
// ─────────────────────────────────────────────────────────────────
const CUSTOM_ELEMENT_MAP = {
  // ── YouTube layout / sectioning ──
  'ytd-app':                                'div',
  'ytd-page-manager':                       'main',
  'ytd-masthead':                           'header',
  'ytd-searchbox':                          'div',
  'ytd-guide-renderer':                     'nav',
  'ytd-guide-section-renderer':             'section',
  'ytd-guide-collapsible-section-entry-renderer': 'div',
  'ytd-guide-collapsible-entry-renderer':   'div',
  'ytd-guide-entry-renderer':               'div',
  'ytd-mini-guide-renderer':                'nav',
  'ytd-mini-guide-entry-renderer':          'div',

  // ── YouTube content cards ──
  'ytd-rich-grid-renderer':                 'div',
  'ytd-rich-grid-row':                      'div',
  'ytd-rich-item-renderer':                 'article',
  'ytd-rich-section-renderer':              'section',
  'ytd-video-renderer':                     'article',
  'ytd-compact-video-renderer':             'article',
  'ytd-grid-video-renderer':                'article',
  'ytd-reel-item-renderer':                 'article',
  'ytd-shelf-renderer':                     'section',
  'ytd-reel-shelf-renderer':                'section',
  'ytd-horizontal-card-list-renderer':      'div',
  'ytd-playlist-renderer':                  'div',
  'ytd-channel-renderer':                   'div',
  'ytd-comment-renderer':                   'div',
  'ytd-comment-thread-renderer':            'div',
  'ytd-thumbnail':                          'div',
  'ytd-thumbnail-overlay-toggle-button-renderer': 'div', // wrappers around buttons
  'ytd-thumbnail-overlay-time-status-renderer':   'span',
  'ytd-badge-supported-renderer':           'span',
  'ytd-button-renderer':                    'div',
  'ytd-toggle-button-renderer':             'div',
  'ytd-menu-renderer':                      'div',
  'ytd-menu-navigation-item-renderer':      'div',
  'ytd-metadata-row-renderer':              'div',
  'ytd-video-meta-block':                   'div',
  'ytd-channel-name':                       'span',
  'ytd-video-owner-renderer':               'div',
  'ytd-watch-metadata':                     'div',
  'ytd-two-column-watch-next-results':      'div',
  'ytd-item-section-renderer':              'section',
  'ytd-continuation-item-renderer':         'div',
  'ytd-section-list-renderer':              'div',
  'ytd-browse':                             'div',
  'ytd-search':                             'div',
  'ytd-watch-flexy':                        'div',
  'ytd-player':                             'div',

  // ── yt-* utility components ──
  'yt-formatted-string':                    'span',
  'yt-attributed-string':                   'span',
  'yt-icon':                                'span',
  'yt-img-shadow':                          'div',
  'yt-icon-button':                         'div', // User Rule 1: Always map wrapper to div to avoid nested <button>
  'yt-chip-cloud-renderer':                 'div',
  'yt-chip-cloud-chip-renderer':            'div',
  'yt-spec-button-shape':                   'div',
  'yt-touch-feedback-shape':                null,  // visual ripple — strip
  'yt-interaction':                         null,  // visual ripple — strip

  // ── Polymer / Paper (tp-yt-*) ──
  'tp-yt-paper-item':                       'div',
  'tp-yt-paper-button':                     'div', // wrappers around native button
  'tp-yt-paper-dialog':                     'dialog',
  'tp-yt-paper-listbox':                    'ul',
  'tp-yt-paper-tooltip':                    'div',
  'tp-yt-iron-list':                        'div',
  'tp-yt-app-toast':                        'div',
  'tp-yt-paper-spinner':                    'div',
  'tp-yt-paper-progress':                   'div',
  'tp-yt-paper-tabs':                       'div',
  'tp-yt-paper-tab':                        'div',
};

// Polymer / Web-Component framework implementation attributes to strip
const FRAMEWORK_ATTRS = [
  'toggleable', 'button-renderer', 'button-next', 'is-red-logo', 'hide-lottie',
  'use-keyboard-focused', 'masthead-container', 'style-target', 'guide-persistent-and-visible',
  'is-header', 'is-primary', 'is-empty', 'is-focused', 'disable-upgrade', 'link-inherit-color',
  'can-show-more', 'loaded', 'focused', 'animated', 'elevation', 'line-end-style',
  'no-transition', 'css-build', 'apply-shim-no-shimming', 'fit', 'layout', 'darker-dark-theme',
  'modern-typography', 'ambient', 'keyboard-focus', 'typography-spacing', 'iron-icon',
  'allow-interaction', 'resolve-url', 'notify-dom-change', 'strip-whitespace',
  'slot'
];

// ─────────────────────────────────────────────────────────────────
// Main Dispatcher
// ─────────────────────────────────────────────────────────────────
/** @param {object} data @param {string} format @param {string|null} currentHtml @param {string|null} currentCss */
export function generateComponentCode(data, format = CODE_FORMATS.HTML_CSS, currentHtml = null, currentCss = null) {
  if (!data && !currentHtml) return '';

  const rawHtml   = currentHtml || (data?.general ? data.general.fullOuterHTML : (data?.outerHTML || ''));
  const rawCss    = currentCss !== null ? currentCss : (data?.rawCss || '');
  const tag       = (data?.tag || 'DIV').toLowerCase();
  const styles    = data?.styles || {};
  const componentName = sanitizeComponentName(
    data?.general ? data.general.id : null,
    data?.classes,
    tag
  );
  const tailwindClasses = mapStylesToTailwind(styles, tag);

  const fmt = (format || '').toLowerCase();
  if (fmt === CODE_FORMATS.REACT || fmt === CODE_FORMATS.TSX) {
    return generateReactTailwind(rawHtml, rawCss, componentName, tailwindClasses, fmt === CODE_FORMATS.TSX);
  }

  // HTML + CSS format
  return generateHtmlWithCss(rawHtml, rawCss);
}

function generateHtmlWithCss(html, css) {
  if (!html) return '';
  const cleanHtml = html.trim();
  const cleanCss = (css || '').trim();
  if (!cleanCss) return cleanHtml;
  return `${cleanHtml}\n\n<style>\n${cleanCss.replace(/</g, '\\3c ')}\n</style>`;
}

// ─────────────────────────────────────────────────────────────────
// React + Tailwind CSS Generator
// ─────────────────────────────────────────────────────────────────

function sanitizeComponentName(id, classes, tag) {
  let name = 'SelectedComponent';
  if (id && id !== 'N/A') name = toPascalCase(id);
  else if (classes && classes.length > 0) name = toPascalCase(classes[0]);
  else if (tag) name = toPascalCase(tag) + 'Component';
  const identifier = name.replace(/[^a-zA-Z0-9]/g, '') || 'Component';
  return /^[A-Z]/.test(identifier) ? identifier : 'Component' + identifier;
}

function toPascalCase(str) {
  if (!str) return 'Component';
  return str
    .replace(/[-_]/g, ' ')
    .replace(/(?:^|\s)\w/g, m => m.toUpperCase())
    .replace(/\s+/g, '');
}

const reactNames = {
  class:'className', for:'htmlFor', tabindex:'tabIndex', readonly:'readOnly', maxlength:'maxLength',
  colspan:'colSpan', rowspan:'rowSpan', autocomplete:'autoComplete', srcset:'srcSet',
  crossorigin:'crossOrigin', 'xlink:href':'xlinkHref', 'xml:space':'xmlSpace',
  'xmlns:xlink':'xmlnsXlink', spellcheck:'spellCheck', contenteditable:'contentEditable',
  autofocus:'autoFocus', playsinline:'playsInline', allowfullscreen:'allowFullScreen'
};
const booleans = new Set(['disabled','required','multiple','readOnly','hidden','autoFocus','controls','loop','muted','open','allowFullScreen','playsInline']);
const omit = new Set([...FRAMEWORK_ATTRS,'is','srcdoc','key','ref','children','dangerouslysetinnerhtml']);
const blocked = new Set(['script','iframe','object','embed','base','link','meta','template']);

function generateReactTailwind(html, css, name, utilities, typed) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content.firstElementChild;
  const avatar = Array.from(template.content.querySelectorAll('img[src]')).find(img =>
    /avatar|profile.photo/i.test([img.id,img.className,img.alt].join(' ')));
  const rootTag = mappedTag(root);
  const rootType = rootTag && /^[a-z]+$/.test(rootTag) && document.createElement(rootTag).constructor !== HTMLUnknownElement
    ? JSON.stringify(rootTag) : '"div"';
  const params = ["className = ''", 'children'];
  if (avatar) params.push('avatarUrl = ' + JSON.stringify(avatar.getAttribute('src')));
  const annotation = typed ? ': React.ComponentPropsWithoutRef<' + rootType + '> & { avatarUrl?: string; children?: React.ReactNode }' : '';
  const cssBlock = css ? '<style>{' + JSON.stringify(css) + '}</style>' : '';
  const markup = Array.from(template.content.childNodes, render).join('');
  return "import React from 'react';\n\nexport default function " + name + '({ ' + params.join(', ') +
    ', ...props }' + annotation + ') {\n  return (\n    <>\n      ' + cssBlock + '\n      ' + markup + '\n    </>\n  );\n}\n';

  function mappedTag(node) {
    if (!node) return null;
    const tag = node.localName;
    if (Object.hasOwn(CUSTOM_ELEMENT_MAP,tag)) return CUSTOM_ELEMENT_MAP[tag];
    if (blocked.has(tag)) return null;
    return /^[a-z][a-zA-Z0-9]*$/.test(tag) ? tag : 'div';
  }

  function render(node) {
    if (node.nodeType === Node.TEXT_NODE) return '{' + JSON.stringify(node.nodeValue) + '}';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = mappedTag(node);
    if (!tag) return '';
    const attrs = [];
    for (const {name:key,value} of node.attributes) {
      if (omit.has(key.toLowerCase()) || /^on/i.test(key) || !/^[a-zA-Z_][\w-]*$/.test(reactNames[key] || key)) continue;
      if (key === 'class' && node === root) continue;
      if (['src','href','xlink:href','action','formaction'].includes(key) && /^\s*(javascript|vbscript):/i.test(value)) continue;
      let prop = reactNames[key] || key;
      if (node.namespaceURI === 'http://www.w3.org/2000/svg' && !/^(aria|data)-/.test(prop)) prop = prop.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
      if (key === 'checked') prop = 'defaultChecked';
      if (key === 'value' && ['input','textarea','select'].includes(tag)) prop = 'defaultValue';
      if (key === 'style') {
        const styles = {};
        for (const property of node.style) {
          const normalized = property.startsWith('--') ? property : property.replace(/-([a-z])/g,(_,c)=>c.toUpperCase()).replace(/^Ms/,'ms');
          styles[normalized] = node.style.getPropertyValue(property);
        }
        attrs.push('style={' + JSON.stringify(styles) + (typed ? ' as React.CSSProperties' : '') + '}');
      } else if (booleans.has(prop) || key === 'checked') attrs.push(prop);
      else attrs.push(prop + '={' + (node === avatar && key === 'src' ? 'avatarUrl' : JSON.stringify(value)) + '}');
    }
    if (node === root) {
      const classes = [node.getAttribute('class'),utilities].filter(Boolean).join(' ');
      attrs.push('className={[' + JSON.stringify(classes) + ", className].filter(Boolean).join(' ')}",'{...props}');
    }
    const opening = '<' + [tag,...attrs].join(' ');
    if (['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'].includes(tag)) return opening + ' />';
    const content = Array.from(node.childNodes,render).join('');
    const body = node === root ? '{children ?? <>' + content + '</>}' : content;
    return opening + '>' + body + '</' + tag + '>';
  }
}

