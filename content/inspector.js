/**
 * DOMLens - Main Content Script Orchestrator
 * 
 * Coordinates mouse hover events, capture-phase element selection,
 * keyboard shortcut handlers, overlay highlights, and floating panel display.
 */

import { ACTIONS } from '../utils/constants.js';
import { extractElementData } from './extractor.js';
import { InspectorOverlay } from './overlay.js';
import { InspectorPanel } from './panel.js';

class DOMLensEngine {
  constructor() {
    this.isActive = false;
    this.overlay = null;
    this.panel = null;
    this.lastHoverElement = null;

    // Bound event handlers (for clean removeEventListener)
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleClick = this.handleClick.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleMessage = this.handleMessage.bind(this);

    this.init();
  }

  /**
   * Initializes overlay, panel, and chrome runtime message listeners
   */
  init() {
    try {
      this.overlay = new InspectorOverlay();
      // The panel lives inside the SAME shadow root as the overlay boxes
      this.panel = null;

      // Listen to background service worker state change messages
      chrome.runtime.onMessage.addListener(this.handleMessage);

      console.log('[DOMLens] Engine initialized successfully.');
    } catch (err) {
      console.error('[DOMLens] Engine initialization failed:', err);
    }
  }

  /**
   * Enables element inspect mode (shows crosshair cursor, registers mouse/click handlers)
   */
  enable() {
    if (this.isActive) return;
    this.isActive = true;

    document.addEventListener('mousemove', this.handleMouseMove, true);
    document.addEventListener('click', this.handleClick, true);
    document.addEventListener('keydown', this.handleKeyDown, true);

    this.previousCursor = document.body.style.cursor;
    document.body.style.cursor = 'crosshair';
    console.log('[DOMLens] Inspect mode ENABLED');
  }

  /**
   * Disables element inspect mode
   * @param {boolean} [hideSelected=true] - If true, also hides selected element box and panel
   */
  disable(hideSelected = true) {
    if (!this.isActive) return;
    this.isActive = false;

    document.removeEventListener('mousemove', this.handleMouseMove, true);
    document.removeEventListener('click', this.handleClick, true);
    document.removeEventListener('keydown', this.handleKeyDown, true);

    document.body.style.cursor = this.previousCursor;
    this.lastHoverElement = null;

    if (hideSelected) {
      this.overlay.hideAll();
      this.panel?.hide();
    } else {
      // Keep selected highlight + panel visible — just stop hovering
      this.overlay.hideHover();
    }
    console.log('[DOMLens] Inspect mode DISABLED (hideSelected=' + hideSelected + ')');
  }

  /**
   * Mouse movement handler — updates the hover highlight box
   * @param {MouseEvent} e 
   */
  handleMouseMove(e) {
    if (!this.isActive) return;

    const target = document.elementFromPoint(e.clientX, e.clientY);

    // Ignore internal inspector host container
    if (!target || target.closest('#website-inspector-root')) {
      this.overlay.hideHover();
      return;
    }

    if (target !== this.lastHoverElement) {
      this.lastHoverElement = target;
      this.overlay.updateHover(target);
    }
  }

  /**
   * Capture phase element click handler — selects an element, shows panel
   * @param {MouseEvent} e 
   */
  handleClick(e) {
    if (!this.isActive) return;

    // Ignore clicks inside the floating panel shadow root
    if (e.target.closest && e.target.closest('#website-inspector-root')) {
      return;
    }

    // Intercept default page click behavior (e.g. following links, submitting forms)
    e.preventDefault();
    e.stopPropagation();

    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!target || target.closest('#website-inspector-root')) return;

    this.capture(target);
    this.disable(false);
  }

  capture(target) {
    this.selected = target;
    // Highlight selected element & extract data
    this.overlay.updateSelected(target);
    const data = extractElementData(target);
    if (!this.panel) {
      this.panel = new InspectorPanel(this.overlay.shadowRoot);
      this.panel.state.subscribe((_,event) => {
        if (['current_updated','reset'].includes(event)) chrome.runtime.sendMessage({action:'SELECTION_CHANGED'}).catch(() => {});
      });
      this.panel.onClose = () => { this.disable(true); this.overlay.hideAll(); };
    }
    this.panel.updateData(data, target);
    this.snapshot = {version:1, id:crypto.randomUUID(), data, assets:this.panel.state.original.assets};
    chrome.runtime.sendMessage({action:'SELECTION_CHANGED'}).catch(() => {});



  }

  /**
   * ESC keyboard listener to cancel inspect mode entirely
   * @param {KeyboardEvent} e 
   */
  handleKeyDown(e) {
    if (e.key === 'Escape' || e.keyCode === 27) {
      this.disable(true);

    }
  }

  /**
   * Handles incoming extension messages from background / popup
   * @param {Object} message
   * @param {Object} sender
   * @param {Function} sendResponse
   */
  handleMessage(message, sender, sendResponse) {
    if (!message || !message.action) return;

    switch (message.action) {
      case 'CHANGE_REVISION': {
        const state = this.panel?.state;
        if (!this.snapshot || message.id !== this.snapshot.id || message.base !== state.revision) {
          sendResponse({error:'Selection changed. Your edit was not applied.'});
          break;
        }
        if (message.next && typeof message.next.html === 'string' && typeof message.next.css === 'string') {
          state.updateCurrent(message.next.html,message.next.css);
        } else state.restoreRevision(message.position);
        this.panel.renderTabContent();
        sendResponse({ok:true});
        break;
      }
      case 'MOVE_SELECTION': {
        if (!this.selected?.isConnected) { sendResponse({error:'Selection is no longer on the page.'}); break; }
        const node = message.direction === 'parent' ? this.selected.parentElement : this.selected.firstElementChild;
        if (node && node !== this.overlay.hostElement) this.capture(node);
        sendResponse({moved:Boolean(node)});
        break;
      }
      case 'READ_SELECTION':
        const state = this.panel?.state;
        sendResponse(this.snapshot ? {...this.snapshot,revision:state.revision,position:state.position,historyLength:state.history.length,current:state.current} : null);
        break;
      case ACTIONS.TOGGLE_INSPECT:
        if (this.isActive) this.disable(true); else this.enable();
        sendResponse({active: this.isActive});
        break;
      case ACTIONS.GET_INSPECT_STATE:
        sendResponse({active: this.isActive});
        break;
      case ACTIONS.INSPECT_STATE_CHANGED:
        if (message.active) {
          this.enable();
        } else {
          this.disable(true);
        }
        break;

      case ACTIONS.THEME_CHANGED:
        // Theme changed from popup — propagate to the panel's theme manager
        if (this.panel && this.panel.themeManager) {
          this.panel.themeManager.setTheme(message.theme, false);
          if (this.panel.state) {
            this.panel.state.setTheme(message.theme);
          }
          const headerBtn = this.panel.panelContainer
            ? this.panel.panelContainer.querySelector('#themeToggleBtn')
            : null;
          if (headerBtn) {
            const effective = this.panel.themeManager.getEffectiveTheme(message.theme);
            headerBtn.textContent = effective === 'dark' ? '☀️' : '🌙';
          }
          if (typeof this.panel.renderTabContent === 'function') {
            this.panel.renderTabContent();
          }
        }
        break;

      default:
        break;
    }
  }
}

// ─── Singleton Engine instantiation ───
// Guard against re-instantiation on hot-reload or double injection
if (!window.__domlensEngine && !window.__qursorEngine) {
  const engine = new DOMLensEngine();
  window.__domlensEngine = engine;
  window.__qursorEngine = engine;
} else {
  console.log('[DOMLens] Engine already active, skipping re-init.');
}
