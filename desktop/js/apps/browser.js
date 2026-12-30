import { icon, mountIcons } from '../icons.js';
import { escapeHtml, toast } from '../ui.js';

const GOOGLE_HOME = 'https://www.google.com/';
const QUICK_LINKS = [
  { id: 'google', label: 'Google', badge: 'G', url: GOOGLE_HOME },
  { id: 'youtube', label: 'YouTube', badge: 'Y', url: 'https://www.youtube.com/' },
  { id: 'github', label: 'GitHub', badge: 'GH', url: 'https://github.com/' },
  { id: 'wikipedia', label: 'Wikipedia', badge: 'W', url: 'https://en.wikipedia.org/' },
  { id: 'jynza', label: 'jynza.cc', badge: 'J', url: 'https://jynza.cc/' }
];

function searchUrl(query) {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function pageLabel(url) {
  const host = hostOf(url);
  if (host === 'google.com') return 'Google';
  return host || 'Browser';
}

function normalizeTarget(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      if (!url.hostname) return null;
      return url.toString();
    } catch {
      return null;
    }
  }
  // Any other scheme is treated as a search. This keeps javascript: and file: out of the browser.
  const looksLikeDomain = /^[^\s]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(text) || /^localhost(:\d+)?([/?#].*)?$/i.test(text);
  if (looksLikeDomain && !text.includes(' ')) {
    try {
      return new URL(`https://${text}`).toString();
    } catch {
      return searchUrl(text);
    }
  }
  return searchUrl(text);
}

export function mount(root, ctx, host) {
  const electron = Boolean(window.threadOS?.isElectron);
  root.innerHTML = `
    <div class="app browser-app">
      <div class="browser-toolbar">
        <div class="browser-nav">
          <button class="browser-btn" id="browserBack" type="button" aria-label="Back" title="Back" disabled>${icon('chevron-left')}</button>
          <button class="browser-btn" id="browserForward" type="button" aria-label="Forward" title="Forward" disabled>${icon('chevron-right')}</button>
          <button class="browser-btn" id="browserReload" type="button" aria-label="Reload page" title="Reload" disabled>${icon('refresh')}</button>
        </div>
        <form class="browser-address" id="browserForm" autocomplete="off" novalidate>
          ${icon('search')}
          <input id="browserInput" type="text" inputmode="url" placeholder="Search Google or enter an address" aria-label="Address or Google search" spellcheck="false" autocapitalize="off">
          <span class="browser-mode" id="browserMode" title="${electron ? 'Pages load inside this window' : 'Pages open in a new browser tab in this preview'}">${electron ? 'IN APP' : 'NEW TAB'}</span>
        </form>
        <button class="browser-btn" id="browserHome" type="button" aria-label="Start page" title="Start page">${icon('home')}</button>
        <button class="browser-btn" id="browserExternal" type="button" aria-label="${electron ? 'Open page in system browser' : 'Open page in a new tab'}" title="${electron ? 'Open in system browser' : 'Open in a new tab'}">${icon('external-link')}</button>
      </div>
      <div class="browser-stage">
        <div class="browser-start" id="browserStart">
          <div class="browser-hero">
            <span class="browser-orbit"><img src="/assets/logo.svg" width="38" height="38" alt=""></span>
            <p class="eyebrow">THREAD BROWSER</p>
            <h1>Where to?</h1>
            <p class="browser-hero-sub">Search with Google or open a website. Your pages stay one click away from the desktop.</p>
          </div>
          <form class="browser-search" id="browserSearchForm" autocomplete="off" novalidate>
            ${icon('search')}
            <input id="browserSearchInput" type="text" placeholder="Search with Google" aria-label="Search with Google" spellcheck="false" autocapitalize="off">
            <button class="browser-go" type="submit">Search ${icon('arrow-right')}</button>
          </form>
          <div class="browser-quick" aria-label="Quick links">
            ${QUICK_LINKS.map((link) => `<button class="browser-link" type="button" data-site="${link.id}" data-url="${link.url}"><span class="browser-link-badge">${link.badge}</span>${link.label}</button>`).join('')}
          </div>
          <p class="browser-note${electron ? '' : ' is-link'}" id="browserNote">
            ${icon(electron ? 'info' : 'external-link')}
            <span>${electron
              ? 'Pages load inside this window. Use the address bar to search Google or enter a site address.'
              : 'This preview runs inside your browser, so websites open in a new tab. In the Thread OS desktop session, websites load right here in the app window.'}</span>
          </p>
        </div>
        <div class="browser-frame-wrap" id="browserFrameWrap" hidden>
          <div class="browser-loading" id="browserLoading" hidden></div>
          <div class="browser-error" id="browserError" hidden>
            <span class="tile tile-amber">${icon('wifi-off')}</span>
            <strong id="browserErrorTitle">This page could not load</strong>
            <p id="browserErrorText">Check your connection and the address, then try again.</p>
            <button class="btn btn-primary btn-small" type="button" id="browserRetry" style="margin-top:8px">${icon('refresh')}Try again</button>
          </div>
        </div>
      </div>
    </div>`;
  mountIcons(root);

  const addressEl = root.querySelector('#browserInput');
  const startEl = root.querySelector('#browserStart');
  const wrapEl = root.querySelector('#browserFrameWrap');
  const loadingEl = root.querySelector('#browserLoading');
  const errorEl = root.querySelector('#browserError');
  const errorTitle = root.querySelector('#browserErrorTitle');
  const errorText = root.querySelector('#browserErrorText');
  const backBtn = root.querySelector('#browserBack');
  const forwardBtn = root.querySelector('#browserForward');
  const reloadBtn = root.querySelector('#browserReload');

  let webview = null;
  let currentUrl = null;
  let loading = false;
  let lastFailedUrl = null;
  let lastRecordedUrl = null;

  function syncTransport() {
    backBtn.disabled = !currentUrl || !webview;
    forwardBtn.disabled = !currentUrl || !webview;
    reloadBtn.disabled = !currentUrl || !webview;
    loadingEl.hidden = !loading;
  }

  function syncHistory() {
    if (!webview || !electron) return;
    try {
      backBtn.disabled = !webview.canGoBack();
      forwardBtn.disabled = !webview.canGoForward();
    } catch {
      backBtn.disabled = true;
      forwardBtn.disabled = true;
    }
  }

  function syncElectronNav() {
    if (!electron) { syncTransport(); return; }
    syncTransport();
    syncHistory();
    if (webview) {
      let pageUrl = '';
      try { pageUrl = webview.getURL(); } catch { /* guest is not attached yet */ }
      reloadBtn.disabled = !pageUrl || pageUrl === 'about:blank';
    }
  }

  function recordVisit(url, title) {
    if (!url || url === 'about:blank' || url === lastRecordedUrl) return;
    lastRecordedUrl = url;
    ctx.recordRecent({
      app: 'browser',
      type: 'web',
      title: title || pageLabel(url),
      subtitle: url.length > 90 ? `${url.slice(0, 87)}…` : url,
      path: url
    });
  }

  function setTitleFromPage(title, url) {
    const label = (title || '').trim();
    if (!label || /^https?:\/\//i.test(label)) {
      host.setTitle(pageLabel(url || currentUrl || ''));
      return;
    }
    host.setTitle(`${label.slice(0, 48)} — Browser`);
  }

  function hideError() {
    errorEl.hidden = true;
    lastFailedUrl = null;
  }

  function showError(url, title, text) {
    lastFailedUrl = url || currentUrl;
    errorTitle.textContent = title;
    errorText.textContent = text;
    errorEl.hidden = false;
    loading = false;
    syncTransport();
  }

  function ensureWebview() {
    if (webview || !electron) return webview;
    webview = document.createElement('webview');
    webview.id = 'browserView';
    webview.setAttribute('partition', 'persist:threados-browser');
    // Popups are allowed to reach the main process, which cancels them and routes the link
    // back into this in-app browser instead of creating a stray OS window.
    webview.setAttribute('allowpopups', '');
    webview.setAttribute('webpreferences', 'contextIsolation=yes, nodeIntegration=no, sandbox=yes');
    webview.setAttribute('aria-label', 'Web page');
    wrapEl.prepend(webview);

    webview.addEventListener('did-start-loading', () => {
      loading = true;
      loadingEl.hidden = false;
    });
    webview.addEventListener('did-stop-loading', () => {
      loading = false;
      loadingEl.hidden = true;
      syncElectronNav();
      let pageUrl = '';
      let title = '';
      try { pageUrl = webview.getURL(); title = webview.getTitle(); } catch { /* guest is not ready yet */ }
      if (pageUrl && pageUrl !== 'about:blank' && errorEl.hidden) {
        currentUrl = pageUrl;
        addressEl.value = pageUrl;
        recordVisit(pageUrl, title || pageLabel(pageUrl));
        setTitleFromPage(title, pageUrl);
      }
    });
    webview.addEventListener('did-navigate', (event) => {
      if (!event.url || event.url === 'about:blank') return;
      currentUrl = event.url;
      addressEl.value = event.url;
      hideError();
      syncElectronNav();
      setTitleFromPage('', event.url);
    });
    webview.addEventListener('did-navigate-in-page', (event) => {
      if (!event.isMainFrame || !event.url) return;
      currentUrl = event.url;
      addressEl.value = event.url;
      syncElectronNav();
    });
    webview.addEventListener('page-title-updated', (event) => {
      setTitleFromPage(event.title, currentUrl);
    });
    webview.addEventListener('did-fail-load', (event) => {
      if (event.errorCode === -3 || event.isMainFrame === false) return;
      const failedUrl = event.validatedURL || currentUrl;
      loading = false;
      loadingEl.hidden = true;
      showError(failedUrl, 'This page could not load', `${event.errorDescription || 'The page did not respond.'} Check the address and your connection, then try again.`);
    });
    webview.addEventListener('dom-ready', syncElectronNav);
    return webview;
  }

  function go(raw) {
    const target = normalizeTarget(raw);
    if (!target) {
      if (addressEl.value.trim()) toast('Enter a web address or search words.', { type: 'warn' });
      return;
    }
    hideError();
    if (electron) {
      ensureWebview();
      currentUrl = target;
      addressEl.value = target;
      startEl.hidden = true;
      wrapEl.hidden = false;
      loading = true;
      loadingEl.hidden = false;
      host.setTitle(pageLabel(target));
      lastFailedUrl = target;
      try {
        if (webview.getURL() === target) webview.reload();
        else webview.src = target;
      } catch {
        webview.src = target;
      }
      syncElectronNav();
      return;
    }
    // Plain browser preview: hand the page to the real browser in a new tab.
    const opened = window.open(target, '_blank');
    if (opened) {
      try { opened.opener = null; } catch { /* cross-origin window handles can reject this */ }
      addressEl.value = target;
      recordVisit(target, pageLabel(target));
      toast(`Opened ${hostOf(target)} in a new tab.`);
    } else {
      toast('The browser blocked the new tab. Allow pop-ups for this preview and try again.', { type: 'error' });
    }
  }

  function goHome() {
    currentUrl = null;
    loading = false;
    hideError();
    addressEl.value = '';
    startEl.hidden = false;
    wrapEl.hidden = true;
    loadingEl.hidden = true;
    if (webview) {
      try { webview.src = 'about:blank'; } catch { /* guest already gone */ }
    }
    host.setTitle('Browser');
    syncTransport();
  }

  function openExternal() {
    const target = currentUrl || GOOGLE_HOME;
    if (electron && window.threadOS?.openExternal) {
      Promise.resolve(window.threadOS.openExternal(target)).then((result) => {
        if (result && result.ok === false) toast(result.error || 'Could not open the system browser.', { type: 'error' });
      }).catch(() => {
        toast('Could not open the system browser. Pages open inside this window instead.', { type: 'error' });
      });
      return;
    }
    const opened = window.open(target, '_blank');
    if (opened) {
      try { opened.opener = null; } catch { /* ignore */ }
    } else {
      toast('The browser blocked the new tab. Allow pop-ups for this preview and try again.', { type: 'error' });
    }
  }

  root.querySelector('#browserForm').addEventListener('submit', (event) => {
    event.preventDefault();
    go(addressEl.value);
  });
  root.querySelector('#browserSearchForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = root.querySelector('#browserSearchInput');
    const query = input.value.trim();
    if (!query) { input.focus(); return; }
    go(query);
  });
  root.querySelector('.browser-quick').addEventListener('click', (event) => {
    const button = event.target.closest('[data-url]');
    if (button) go(button.dataset.url);
  });
  backBtn.addEventListener('click', () => { if (webview) { try { webview.goBack(); } catch { /* ignore */ } } });
  forwardBtn.addEventListener('click', () => { if (webview) { try { webview.goForward(); } catch { /* ignore */ } } });
  reloadBtn.addEventListener('click', () => {
    if (webview && currentUrl) {
      hideError();
      try { webview.reload(); } catch { /* ignore */ }
    }
  });
  root.querySelector('#browserHome').addEventListener('click', goHome);
  root.querySelector('#browserExternal').addEventListener('click', openExternal);
  root.querySelector('#browserRetry').addEventListener('click', () => {
    if (lastFailedUrl) go(lastFailedUrl);
  });

  const onOpen = (event) => {
    const url = event.detail?.url;
    if (url) go(url);
  };
  host.window.addEventListener('app:open', onOpen);

  let removeUrlListener = null;
  if (electron && typeof window.threadOS?.onOpenUrl === 'function') {
    removeUrlListener = window.threadOS.onOpenUrl((url) => {
      if (/^https?:\/\//i.test(url)) go(url);
    });
  }

  return () => {
    host.window.removeEventListener('app:open', onOpen);
    if (typeof removeUrlListener === 'function') removeUrlListener();
    if (webview) {
      try { webview.src = 'about:blank'; } catch { /* ignore */ }
    }
  };
}
