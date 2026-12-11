# DOMLens

Inspect a rendered element, edit a copy, and export HTML/CSS, JSX or TSX. DOMLens uses a Chrome Manifest V3 content agent, a service worker, a floating inspector, and a React/TypeScript side panel. It does not recover original application code or event handlers.

## Build and install

Use Node 24 and Chrome 116 or newer.

```sh
npm ci
npm run build
```

In Chrome, open **Extensions ? Developer mode ? Load unpacked** and choose the generated **dist** directory. Reload the extension after rebuilding. The release build bundles its own scripts; no CDN is needed.

## Inspect, edit and export

1. On an ordinary website, open the extension and choose **Enable Inspector**. Hover and click to capture; Escape cancels. Chrome internal pages cannot be inspected.
2. The floating inspector shows layout, colors, typography, assets, preview and code. To work beside the page, choose **Workspace** in the popup. Select a parent or child to change the capture.
3. In the workspace, **Edit** tries simple text and style edits locally. Other instructions send the component to the configured provider. Compare with the original, undo, redo or restore. **Export** copies or downloads the current revision.
4. **Settings** opens an extension-owned page for provider, model and key. Keys are stored locally in the browser profile, not encrypted by DOMLens. Legacy synced keys migrate when settings are initialized. Removing a key does not revoke it with the provider.

## Capture boundaries

DOMLens runs on demand in the selected tab. Form values are omitted. The scriptless preview allows HTTPS images but does not load page scripts or external stylesheets. DOMLens captures the current viewport, a subset of pseudo-element styles, and computed styles for up to 250 descendants. Cross-origin frames, closed shadow roots, external fonts, hidden states and source breakpoints cannot be reconstructed reliably. External assets may expire. Generated utilities are approximations; scoped CSS preserves additional visual details.

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The browser test loads the packaged extension in an isolated profile and intercepts the fixture page locally. No provider credentials are required. Set `DOMLENS_CHROMIUM` to test an already installed compatible Chromium executable.

## 📄 License & Team

Developed by **Chirag Vasava** and team at **Maharaja Sayajirao University of Baroda (Department of Computer Science & Engineering)** under the guidance of **Jhal Shah**.

Licensed under the MIT License.
