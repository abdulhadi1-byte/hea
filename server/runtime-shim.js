// Client-side runtime shim injected into proxied HTML pages.
// ZERO Service Workers used anywhere — pure synchronous DOM/network interception.

export function buildRuntimeShimScript(config) {
  const safeJson = JSON.stringify(config).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

  return `(function(){
  if (window.__PX_INIT__) return;
  window.__PX_INIT__ = true;

  var CFG = ${safeJson};
  var XOR_KEY = 0x5a;
  var ENC = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  var DEC = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;

  var STATE = {
    url: CFG.url,
    origin: CFG.origin,
    host: CFG.host,
    codec: CFG.codec || 'xor',
    privateMode: !!CFG.privateMode,
    adblock: CFG.adblock !== false,
    ua: CFG.ua || 'chromeos',
    blockedCount: CFG.blockedCount || 0
  };

  function post(type, payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ __px: true, type: type, payload: payload || {} }, '*');
      }
    } catch (e) {}
  }

  function bytesToB64Url(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
  }

  function b64UrlToBytes(str) {
    var padded = str.replace(/-/g, '+').replace(/_/g, '/');
    while (padded.length % 4) padded += '=';
    var bin = atob(padded);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function encodeUrl(rawUrl) {
    var u = String(rawUrl || '');
    if (STATE.codec === 'plain') return 'p.' + encodeURIComponent(u);
    var bytes = ENC ? ENC.encode(u) : new Uint8Array(0);
    if (STATE.codec === 'b64') return 'b.' + bytesToB64Url(bytes);
    var out = new Uint8Array(bytes.length);
    for (var i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ ((XOR_KEY + i * 7) & 0xff);
    return 'x.' + bytesToB64Url(out);
  }

  function decodeUrl(encoded) {
    if (!encoded) return null;
    try {
      if (encoded.indexOf('p.') === 0) return decodeURIComponent(encoded.slice(2));
      if (encoded.indexOf('b.') === 0) return DEC.decode(b64UrlToBytes(encoded.slice(2)));
      if (encoded.indexOf('x.') === 0) {
        var bytes = b64UrlToBytes(encoded.slice(2));
        var out = new Uint8Array(bytes.length);
        for (var i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ ((XOR_KEY + i * 7) & 0xff);
        return DEC.decode(out);
      }
      if (/^https?:\\/\\//i.test(encoded)) return encoded;
      return null;
    } catch (e) {
      return null;
    }
  }

  function isProxiedUrl(u) {
    if (!u || typeof u !== 'string') return false;
    return u.indexOf('/api/proxy?') !== -1 || u.indexOf(location.origin + '/api/proxy?') === 0;
  }

  function extractRealUrl(u) {
    try {
      var parsed = new URL(u, location.href);
      if (parsed.pathname === '/api/proxy') {
        var enc = parsed.searchParams.get('u');
        return decodeUrl(enc) || u;
      }
    } catch (e) {}
    return u;
  }

  function shouldSkip(raw) {
    if (!raw || typeof raw !== 'string') return true;
    var t = raw.trim();
    if (!t || t.charAt(0) === '#') return true;
    if (/^(data|blob|javascript|mailto|tel|sms|about|chrome|file|vbscript):/i.test(t)) return true;
    if (t.indexOf('/api/proxy?') === 0 || t.indexOf('/api/reader?') === 0 || t.indexOf('/api/favicon?') === 0) return true;
    if (t.indexOf(location.origin + '/api/proxy?') === 0) return true;
    return false;
  }

  function resolveTarget(raw) {
    if (shouldSkip(raw)) return null;
    try {
      var r = new URL(raw.trim(), STATE.url);
      if (r.protocol !== 'http:' && r.protocol !== 'https:') return null;
      return r.href;
    } catch (e) {
      return null;
    }
  }

  function buildProxyUrl(targetUrl, extra) {
    var params = new URLSearchParams();
    params.set('u', encodeUrl(targetUrl));
    if (STATE.privateMode) params.set('p', '1');
    if (!STATE.adblock) params.set('ab', '0');
    if (STATE.ua && STATE.ua !== 'chromeos') params.set('ua', STATE.ua);
    if (extra && extra.raw) params.set('raw', '1');
    return location.origin + '/api/proxy?' + params.toString();
  }

  function rewriteUrl(raw, extra) {
    if (!raw || typeof raw !== 'string') return raw;
    if (shouldSkip(raw)) return raw;
    var resolved = resolveTarget(raw);
    if (!resolved) return raw;
    return buildProxyUrl(resolved, extra);
  }

  var CLIENT_BLOCK_RX = /(^|\\.)(doubleclick\\.net|googlesyndication\\.com|google-analytics\\.com|analytics\\.google\\.com|googletagmanager\\.com|googleadservices\\.com|connect\\.facebook\\.net|pixel\\.facebook\\.com|hotjar\\.com|clarity\\.ms|taboola\\.com|outbrain\\.com|criteo\\.com|adnxs\\.com|scorecardresearch\\.com|mixpanel\\.com|amplitude\\.com|fullstory\\.com|nr-data\\.net|sentry\\.io)$/i;

  function isBlockedTracker(resolvedUrl) {
    if (!STATE.adblock) return false;
    try {
      var u = new URL(resolvedUrl);
      if (CLIENT_BLOCK_RX.test(u.hostname)) return true;
      if (/\\/(gtag\\/js|fbevents\\.js|analytics\\.js|gtm\\.js|adsbygoogle\\.js|pagead\\/)/i.test(u.pathname)) return true;
    } catch (e) {}
    return false;
  }

  function rewriteSrcset(val) {
    if (!val || typeof val !== 'string') return val;
    return val.split(',').map(function(part) {
      var t = part.trim();
      if (!t) return part;
      var sp = t.search(/\\s/);
      if (sp === -1) return rewriteUrl(t);
      return rewriteUrl(t.slice(0, sp)) + t.slice(sp);
    }).join(', ');
  }

  function rewriteCssInline(css) {
    if (!css || css.indexOf('url(') === -1) return css;
    return css.replace(/url\\(\\s*(?:(['"])(.*?)\\1|([^)'"\\s][^)]*?))\\s*\\)/gi, function(m, q, qv, bv) {
      var raw = qv !== undefined ? qv : bv;
      var next = rewriteUrl(raw);
      if (next === raw) return m;
      return 'url(' + (q || '"') + next + (q || '"') + ')';
    });
  }

  function syncStateFromUrl(newRealUrl) {
    try {
      var u = new URL(newRealUrl, STATE.url);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        STATE.url = u.href;
        STATE.origin = u.origin;
        STATE.host = u.hostname;
      }
    } catch (e) {}
  }

  // --- Virtualized localStorage & sessionStorage scoped per target origin ---
  // Prevents proxied sites from colliding or reading Hea Browser shell settings.
  function createScopedStorage(nativeStore, nsPrefix) {
    function keyFor(k) { return nsPrefix + String(k); }
    function ownKeys() {
      var out = [];
      try {
        for (var i = 0; i < nativeStore.length; i++) {
          var k = nativeStore.key(i);
          if (k && k.indexOf(nsPrefix) === 0) out.push(k.slice(nsPrefix.length));
        }
      } catch (e) {}
      return out;
    }
    return {
      getItem: function(k) { try { return nativeStore.getItem(keyFor(k)); } catch (e) { return null; } },
      setItem: function(k, v) { try { nativeStore.setItem(keyFor(k), String(v)); } catch (e) {} },
      removeItem: function(k) { try { nativeStore.removeItem(keyFor(k)); } catch (e) {} },
      clear: function() {
        var keys = ownKeys();
        for (var i = 0; i < keys.length; i++) {
          try { nativeStore.removeItem(keyFor(keys[i])); } catch (e) {}
        }
      },
      key: function(i) { var keys = ownKeys(); return i >= 0 && i < keys.length ? keys[i] : null; },
      get length() { return ownKeys().length; }
    };
  }

  try {
    var modeNs = STATE.privateMode ? 'p' : 'n';
    var storePrefix = '__pxs_' + modeNs + '_' + STATE.host + '__';
    var virtLocal = createScopedStorage(window.localStorage, storePrefix);
    var virtSession = createScopedStorage(window.sessionStorage, storePrefix);
    Object.defineProperty(window, 'localStorage', { configurable: true, get: function() { return virtLocal; } });
    Object.defineProperty(window, 'sessionStorage', { configurable: true, get: function() { return virtSession; } });
  } catch (e) {}

  // --- Virtualized document.cookie scoped per host & namespace ---
  try {
    var nativeCookieDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie') ||
                           Object.getOwnPropertyDescriptor(HTMLDocument.prototype, 'cookie');
    if (nativeCookieDesc && nativeCookieDesc.get && nativeCookieDesc.set) {
      var cPrefix = STATE.privateMode ? '__pxp__' : '__pxn__';
      var hostMatches = function(reqHost, dom) {
        var d = String(dom || '').toLowerCase().replace(/^\\./, '');
        var h = String(reqHost || '').toLowerCase();
        return h === d || h.slice(-(d.length + 1)) === '.' + d;
      };
      var b64UrlDec = function(s) {
        var p = s.replace(/-/g, '+').replace(/_/g, '/');
        while (p.length % 4) p += '=';
        return atob(p);
      };
      var b64UrlEnc = function(s) {
        return btoa(unescape(encodeURIComponent(s))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
      };
      Object.defineProperty(document, 'cookie', {
        configurable: true,
        get: function() {
          var raw = nativeCookieDesc.get.call(document) || '';
          if (!raw) return '';
          var pairs = raw.split(';');
          var out = [];
          for (var i = 0; i < pairs.length; i++) {
            var part = pairs[i].trim();
            var eq = part.indexOf('=');
            if (eq === -1) continue;
            var k = part.slice(0, eq).trim();
            var v = part.slice(eq + 1).trim();
            if (k.indexOf(cPrefix) !== 0) continue;
            var rest = k.slice(cPrefix.length);
            var sep = rest.indexOf('__');
            if (sep === -1) continue;
            try {
              var dom = b64UrlDec(rest.slice(0, sep));
              if (!hostMatches(STATE.host, dom)) continue;
              if (v.indexOf('px1:') === 0) {
                var segs = v.slice(4).split(':');
                var origVal = b64UrlDec(segs[3] || '');
                var origName = segs[4] ? b64UrlDec(segs[4]) : rest.slice(sep + 2);
                out.push(origName + '=' + origVal);
              } else {
                out.push(rest.slice(sep + 2) + '=' + v);
              }
            } catch (e) {}
          }
          return out.join('; ');
        },
        set: function(str) {
          if (!str) return;
          var segs = String(str).split(';');
          var first = (segs[0] || '').trim();
          var eq = first.indexOf('=');
          if (eq === -1) return;
          var name = first.slice(0, eq).trim();
          var val = first.slice(eq + 1).trim();
          var safeName = name.replace(/[^A-Za-z0-9!#$%&'*+\\-.^'\`|~]/g, '_');
          var domEnc = b64UrlEnc(STATE.host);
          var proxyKey = cPrefix + domEnc + '__' + safeName;
          var wrappedVal = 'px1:' + domEnc + ':' + b64UrlEnc('/') + '::' + b64UrlEnc(val) + ':' + b64UrlEnc(name);
          var attrs = ['Path=/', 'SameSite=Lax'];
          for (var i = 1; i < segs.length; i++) {
            var a = segs[i].trim();
            if (/^(expires|max-age)=/i.test(a)) attrs.push(a);
          }
          nativeCookieDesc.set.call(document, proxyKey + '=' + wrappedVal + '; ' + attrs.join('; '));
        }
      });
    }
  } catch (e) {}

  // --- Patch fetch ---
  if (typeof window.fetch === 'function') {
    var origFetch = window.fetch;
    window.fetch = function(input, init) {
      try {
        if (typeof input === 'string' || (typeof URL !== 'undefined' && input instanceof URL)) {
          var rawUrl = String(input);
          var resolved = resolveTarget(rawUrl);
          if (resolved) {
            if (isBlockedTracker(resolved)) {
              STATE.blockedCount++;
              post('blocked', { url: resolved, count: STATE.blockedCount });
              return Promise.resolve(new Response('', { status: 204, statusText: 'Blocked by Hea' }));
            }
            input = buildProxyUrl(resolved);
          }
        } else if (typeof Request !== 'undefined' && input instanceof Request) {
          var reqResolved = resolveTarget(input.url);
          if (reqResolved) {
            if (isBlockedTracker(reqResolved)) {
              STATE.blockedCount++;
              post('blocked', { url: reqResolved, count: STATE.blockedCount });
              return Promise.resolve(new Response('', { status: 204 }));
            }
            input = new Request(buildProxyUrl(reqResolved), input);
          }
        }
      } catch (e) {}
      return origFetch.call(this, input, init);
    };
  }

  // --- Patch XMLHttpRequest ---
  if (typeof XMLHttpRequest !== 'undefined') {
    var origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url) {
      var args = Array.prototype.slice.call(arguments);
      if (typeof url === 'string' || (typeof URL !== 'undefined' && url instanceof URL)) {
        var resolved = resolveTarget(String(url));
        if (resolved) {
          if (isBlockedTracker(resolved)) {
            STATE.blockedCount++;
            post('blocked', { url: resolved, count: STATE.blockedCount });
            args[1] = 'data:text/plain;charset=utf-8,';
          } else {
            args[1] = buildProxyUrl(resolved);
          }
        }
      }
      return origOpen.apply(this, args);
    };
  }

  // --- Patch sendBeacon ---
  if (navigator && typeof navigator.sendBeacon === 'function') {
    var origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function(url, data) {
      var resolved = resolveTarget(String(url));
      if (resolved && isBlockedTracker(resolved)) {
        STATE.blockedCount++;
        post('blocked', { url: resolved, count: STATE.blockedCount });
        return true;
      }
      return origBeacon(resolved ? buildProxyUrl(resolved) : url, data);
    };
  }

  // --- Patch EventSource ---
  if (typeof window.EventSource === 'function') {
    var OrigES = window.EventSource;
    window.EventSource = function(url, cfg) {
      return new OrigES(rewriteUrl(String(url)), cfg);
    };
    window.EventSource.prototype = OrigES.prototype;
  }

  // --- Patch Worker / SharedWorker ---
  if (typeof window.Worker === 'function') {
    var OrigWorker = window.Worker;
    window.Worker = function(url, opts) {
      return new OrigWorker(rewriteUrl(String(url)), opts);
    };
    window.Worker.prototype = OrigWorker.prototype;
  }

  // --- Patch window.open to open tabs inside Hea Browser ---
  window.open = function(url) {
    if (!url) return null;
    var resolved = resolveTarget(String(url));
    if (resolved) {
      post('new-tab', { url: resolved });
    }
    return null;
  };

  // --- Patch History API so SPAs update the Hea address bar ---
  function wrapHistory(fnName) {
    var orig = history[fnName];
    if (typeof orig !== 'function') return;
    history[fnName] = function(state, title, url) {
      var displayUrl = STATE.url;
      if (url !== undefined && url !== null && String(url) !== '') {
        var resolved = resolveTarget(String(url));
        if (resolved) {
          displayUrl = resolved;
          syncStateFromUrl(resolved);
          var nextProxy = buildProxyUrl(resolved);
          post('history', { url: displayUrl, title: document.title || '' });
          return orig.call(this, state, title, nextProxy);
        }
      }
      return orig.call(this, state, title, url);
    };
  }
  wrapHistory('pushState');
  wrapHistory('replaceState');

  window.addEventListener('popstate', function() {
    var real = extractRealUrl(location.href);
    if (real && real !== STATE.url) {
      syncStateFromUrl(real);
      post('history', { url: STATE.url, title: document.title || '' });
    }
  });

  // --- Patch Element.setAttribute & key DOM property setters ---
  var URL_ATTRS = { href: 1, src: 1, action: 1, poster: 1, data: 1, formaction: 1, 'xlink:href': 1 };
  var origSetAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function(name, value) {
    var lower = String(name).toLowerCase();
    if (typeof value === 'string') {
      if (lower === 'srcset' || lower === 'imagesrcset') {
        value = rewriteSrcset(value);
      } else if (lower === 'style') {
        value = rewriteCssInline(value);
      } else if (lower === 'integrity' || lower === 'nonce') {
        return;
      } else if (lower === 'target' && (value === '_top' || value === '_parent')) {
        value = '_self';
      } else if (URL_ATTRS[lower]) {
        if (lower === 'href' && this.tagName === 'BASE') {
          syncStateFromUrl(value);
        }
        value = rewriteUrl(value);
      }
    }
    return origSetAttr.call(this, name, value);
  };

  function patchProp(proto, prop, isSrcset) {
    try {
      var desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (!desc || !desc.set) return;
      Object.defineProperty(proto, prop, {
        configurable: true,
        enumerable: desc.enumerable,
        get: desc.get,
        set: function(val) {
          if (typeof val === 'string') {
            val = isSrcset ? rewriteSrcset(val) : rewriteUrl(val);
          }
          return desc.set.call(this, val);
        }
      });
    } catch (e) {}
  }

  if (typeof HTMLImageElement !== 'undefined') {
    patchProp(HTMLImageElement.prototype, 'src', false);
    patchProp(HTMLImageElement.prototype, 'srcset', true);
  }
  if (typeof HTMLScriptElement !== 'undefined') patchProp(HTMLScriptElement.prototype, 'src', false);
  if (typeof HTMLLinkElement !== 'undefined') patchProp(HTMLLinkElement.prototype, 'href', false);
  if (typeof HTMLIFrameElement !== 'undefined') patchProp(HTMLIFrameElement.prototype, 'src', false);
  if (typeof HTMLSourceElement !== 'undefined') {
    patchProp(HTMLSourceElement.prototype, 'src', false);
    patchProp(HTMLSourceElement.prototype, 'srcset', true);
  }
  if (typeof HTMLMediaElement !== 'undefined') patchProp(HTMLMediaElement.prototype, 'src', false);
  if (typeof HTMLFormElement !== 'undefined') patchProp(HTMLFormElement.prototype, 'action', false);
  if (typeof HTMLAnchorElement !== 'undefined') patchProp(HTMLAnchorElement.prototype, 'href', false);

  // --- Intercept link clicks (handles target=_blank, Ctrl/middle click, unrewritten href) ---
  function handleAnchorClick(e) {
    var target = e.target;
    while (target && target.tagName !== 'A' && target.tagName !== 'AREA') {
      target = target.parentElement;
    }
    if (!target) return;
    var rawHref = target.getAttribute('href');
    if (!rawHref || rawHref.charAt(0) === '#' || /^javascript:/i.test(rawHref)) return;
    var realUrl = isProxiedUrl(rawHref) ? extractRealUrl(rawHref) : resolveTarget(rawHref);
    if (!realUrl) return;
    var targetAttr = (target.getAttribute('target') || '').toLowerCase();
    if (targetAttr === '_blank' || e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      post('new-tab', { url: realUrl });
      return;
    }
    if (!isProxiedUrl(rawHref)) {
      e.preventDefault();
      post('navigate-request', { url: realUrl });
      location.href = buildProxyUrl(realUrl);
    } else if (targetAttr === '_top' || targetAttr === '_parent') {
      e.preventDefault();
      location.href = rawHref;
    }
  }
  document.addEventListener('click', handleAnchorClick, true);
  document.addEventListener('auxclick', function(e) {
    if (e.button === 1) handleAnchorClick(e);
  }, true);

  // --- Intercept GET & POST forms cleanly (GET forms must NOT wipe ?u=...) ---
  function handleFormSubmit(form, submitter) {
    if (!form || form.tagName !== 'FORM') return false;
    var method = ((submitter && submitter.getAttribute('formmethod')) || form.getAttribute('method') || 'GET').toUpperCase();
    var rawAction = (submitter && submitter.getAttribute('formaction')) || form.getAttribute('action') || STATE.url;
    var realAction = isProxiedUrl(rawAction) ? extractRealUrl(rawAction) : (resolveTarget(rawAction) || STATE.url);

    if (method === 'GET') {
      try {
        var fd = new FormData(form);
        if (submitter && submitter.name) fd.append(submitter.name, submitter.value || '');
        var dest = new URL(realAction);
        dest.search = '';
        fd.forEach(function(v, k) {
          if (typeof v === 'string') dest.searchParams.append(k, v);
        });
        var finalTarget = dest.href;
        var tgt = ((submitter && submitter.getAttribute('formtarget')) || form.getAttribute('target') || '').toLowerCase();
        if (tgt === '_blank') {
          post('new-tab', { url: finalTarget });
        } else {
          post('navigate-request', { url: finalTarget });
          location.href = buildProxyUrl(finalTarget);
        }
        return true;
      } catch (e) {
        return false;
      }
    }

    // POST / other methods: ensure action points through proxy
    var proxyAction = buildProxyUrl(realAction);
    origSetAttr.call(form, 'action', proxyAction);
    var formTarget = (form.getAttribute('target') || '').toLowerCase();
    if (formTarget === '_top' || formTarget === '_parent') {
      origSetAttr.call(form, 'target', '_self');
    }
    return false;
  }

  document.addEventListener('submit', function(e) {
    if (e.defaultPrevented) return;
    if (handleFormSubmit(e.target, e.submitter || null)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  if (typeof HTMLFormElement !== 'undefined' && HTMLFormElement.prototype.submit) {
    var origFormSubmit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function() {
      if (handleFormSubmit(this, null)) return;
      return origFormSubmit.call(this);
    };
  }

  // --- Rewrite dynamically inserted elements via MutationObserver ---
  function sanitizeNode(node) {
    if (!node || node.nodeType !== 1) return;
    var attrs = ['href', 'src', 'action', 'poster', 'data', 'formaction'];
    for (var i = 0; i < attrs.length; i++) {
      var a = attrs[i];
      if (node.hasAttribute && node.hasAttribute(a)) {
        var v = node.getAttribute(a);
        if (v && !shouldSkip(v) && !isProxiedUrl(v)) {
          origSetAttr.call(node, a, rewriteUrl(v));
        }
      }
    }
    if (node.hasAttribute && node.hasAttribute('srcset')) {
      var ss = node.getAttribute('srcset');
      if (ss && !isProxiedUrl(ss)) origSetAttr.call(node, 'srcset', rewriteSrcset(ss));
    }
    if (node.hasAttribute && node.hasAttribute('style')) {
      var st = node.getAttribute('style');
      if (st && st.indexOf('url(') !== -1 && st.indexOf('/api/proxy?') === -1) {
        origSetAttr.call(node, 'style', rewriteCssInline(st));
      }
    }
    if (node.hasAttribute && node.hasAttribute('integrity')) {
      node.removeAttribute('integrity');
    }
    if (node.hasAttribute && node.hasAttribute('target')) {
      var t = node.getAttribute('target');
      if (t === '_top' || t === '_parent') origSetAttr.call(node, 'target', '_self');
    }
  }

  if (typeof MutationObserver === 'function') {
    var obs = new MutationObserver(function(muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n.nodeType === 1) {
              sanitizeNode(n);
              if (n.querySelectorAll) {
                var kids = n.querySelectorAll('[href],[src],[srcset],[action],[style],[integrity]');
                for (var k = 0; k < Math.min(kids.length, 200); k++) sanitizeNode(kids[k]);
              }
            }
          }
        } else if (m.type === 'attributes') {
          sanitizeNode(m.target);
        }
      }
    });
    obs.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'src', 'srcset', 'action', 'style', 'target']
    });
  }

  // --- Title sync & Favicon discovery ---
  var lastTitle = '';
  function emitPageInfo() {
    var t = (document.title || '').trim();
    var iconEl = document.querySelector('link[rel~="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]');
    var favicon = '';
    if (iconEl) {
      var rawIcon = iconEl.getAttribute('href') || '';
      favicon = isProxiedUrl(rawIcon) ? extractRealUrl(rawIcon) : (resolveTarget(rawIcon) || '');
    }
    if (!favicon) favicon = STATE.origin + '/favicon.ico';
    lastTitle = t;
    post('page-info', {
      url: STATE.url,
      title: t || STATE.host,
      favicon: favicon,
      blockedCount: STATE.blockedCount,
      contentType: CFG.contentType || 'text/html'
    });
  }

  // --- Commands from Hea Browser shell ---
  window.addEventListener('message', function(ev) {
    var d = ev.data;
    if (!d || !d.__pxShell) return;
    if (d.type === 'find') {
      var q = d.query || '';
      if (q && typeof window.find === 'function') {
        var found = window.find(q, false, !!d.backwards, true, false, false, false);
        post('find-result', { found: found, query: q });
      }
    } else if (d.type === 'scroll-top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (d.type === 'ping') {
      emitPageInfo();
    } else if (d.type === 'zoom') {
      try { document.documentElement.style.zoom = String(d.value || 1); } catch (e) {}
    }
  });

  // --- Forward Chromebook-safe shortcuts to the outer browser shell ---
  document.addEventListener('keydown', function(e) {
    var key = e.key ? e.key.toLowerCase() : '';
    var mod = e.ctrlKey || e.metaKey;
    if (
      (mod && (key === 'k' || key === 'f')) ||
      (mod && e.shiftKey && (key === 'b' || key === 't')) ||
      (e.altKey && (key === 'arrowleft' || key === 'arrowright' || key === 't' || key === 'w' || key === 'l')) ||
      key === 'escape'
    ) {
      if (key === 'escape' && !e.shiftKey) {
        post('keydown', { key: 'Escape', ctrl: mod, alt: e.altKey, shift: e.shiftKey });
        return;
      }
      if (mod && key === 'f') e.preventDefault();
      if (mod && key === 'k') e.preventDefault();
      if (e.altKey && (key === 't' || key === 'w' || key === 'l' || key === 'arrowleft' || key === 'arrowright')) {
        e.preventDefault();
      }
      post('keydown', { key: e.key, ctrl: mod, alt: e.altKey, shift: e.shiftKey });
    }
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', emitPageInfo);
  } else {
    emitPageInfo();
  }
  window.addEventListener('load', emitPageInfo);

  // Observe dynamic title changes (SPAs)
  var titleTimer = setInterval(function() {
    var t = (document.title || '').trim();
    if (t && t !== lastTitle) {
      lastTitle = t;
      post('title', { title: t, url: STATE.url });
    }
  }, 600);
  setTimeout(function() {
    clearInterval(titleTimer);
    if (typeof MutationObserver === 'function') {
      var titleEl = document.querySelector('title');
      if (titleEl) {
        new MutationObserver(function() {
          post('title', { title: (document.title || '').trim(), url: STATE.url });
        }).observe(titleEl, { childList: true, characterData: true, subtree: true });
      }
    }
  }, 15000);

  post('ready', { url: STATE.url, host: STATE.host, blockedCount: STATE.blockedCount });
})();`;
}
