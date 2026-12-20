// Lightweight ad & tracker blocker tuned for fast browsing on Chromebooks.

const BLOCKED_DOMAINS = [
  // Ads
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.com',
  'pagead2.googlesyndication.com',
  'securepubads.g.doubleclick.net',
  'tpc.googlesyndication.com',
  'ads.pubmatic.com',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'casalemedia.com',
  'criteo.com',
  'criteo.net',
  'adnxs.com',
  'amazon-adsystem.com',
  'advertising.com',
  'adroll.com',
  'adsrvr.org',
  'media.net',
  'outbrain.com',
  'taboola.com',
  'mgid.com',
  'revcontent.com',
  'zergnet.com',
  'propellerads.com',
  'popads.net',
  'popcash.net',
  'exoclick.com',
  'trafficjunky.net',
  'ads-twitter.com',
  'static.ads-twitter.com',
  'ads.linkedin.com',
  'ads.yahoo.com',
  'moatads.com',
  'yieldmo.com',
  'sharethrough.com',
  'indexww.com',
  'bidswitch.net',
  'smartadserver.com',
  'quantserve.com',
  'quantcount.com',
  '2mdn.net',
  'adform.net',
  'buysellads.com',
  'carbonads.com',
  'srv.carbonads.net',
  // Analytics & Trackers
  'google-analytics.com',
  'analytics.google.com',
  'googletagmanager.com',
  'googletagservices.com',
  'ssl.google-analytics.com',
  'connect.facebook.net',
  'pixel.facebook.com',
  'tr.snapchat.com',
  'analytics.tiktok.com',
  'analytics.twitter.com',
  'bat.bing.com',
  'clarity.ms',
  'hotjar.com',
  'static.hotjar.com',
  'mixpanel.com',
  'api.mixpanel.com',
  'amplitude.com',
  'api.amplitude.com',
  'segment.io',
  'cdn.segment.com',
  'api.segment.io',
  'fullstory.com',
  'mouseflow.com',
  'crazyegg.com',
  'luckyorange.com',
  'heapanalytics.com',
  'scorecardresearch.com',
  'sb.scorecardresearch.com',
  'newrelic.com',
  'js-agent.newrelic.com',
  'nr-data.net',
  'browser-intake-datadoghq.com',
  'sentry.io',
  'bugsnag.com',
  'matomo.cloud',
  'omtrdc.net',
  'demdex.net',
  'bluekai.com',
  'krxd.net',
  'rlcdn.com',
  'mathtag.com',
  'tapad.com',
  'chartbeat.com',
  'chartbeat.net',
  'parsely.com',
  'branch.io',
  'app.link',
  'onesignal.com',
  'intercom.io',
  'widget.intercom.io',
];

const AD_DOMAIN_SET = new Set(BLOCKED_DOMAINS);

const BLOCKED_PATH_PATTERNS = [
  { pattern: /\/pagead\//i, category: 'ad', reason: 'Google PageAd path' },
  { pattern: /\/gtag\/js\b/i, category: 'tracker', reason: 'Google Tag script' },
  { pattern: /\/fbevents\.js\b/i, category: 'tracker', reason: 'Facebook Pixel' },
  { pattern: /\/analytics\.js\b/i, category: 'tracker', reason: 'Analytics script' },
  { pattern: /\/gtm\.js\b/i, category: 'tracker', reason: 'Tag Manager script' },
  { pattern: /\/prebid(\.min)?\.js\b/i, category: 'ad', reason: 'Header bidding script' },
  { pattern: /\/adsbygoogle\.js\b/i, category: 'ad', reason: 'AdSense script' },
  { pattern: /\/popunder/i, category: 'ad', reason: 'Popunder script' },
  { pattern: /\/telemetry\/(collect|beacon|events)/i, category: 'telemetry', reason: 'Telemetry beacon' },
];

const TRACKER_CATEGORIES = new Map([
  ['google-analytics.com', 'tracker'],
  ['analytics.google.com', 'tracker'],
  ['googletagmanager.com', 'tracker'],
  ['connect.facebook.net', 'tracker'],
  ['pixel.facebook.com', 'tracker'],
  ['hotjar.com', 'tracker'],
  ['mixpanel.com', 'tracker'],
  ['amplitude.com', 'tracker'],
  ['segment.io', 'tracker'],
  ['cdn.segment.com', 'tracker'],
  ['fullstory.com', 'tracker'],
  ['scorecardresearch.com', 'tracker'],
  ['clarity.ms', 'tracker'],
  ['newrelic.com', 'telemetry'],
  ['nr-data.net', 'telemetry'],
  ['sentry.io', 'telemetry'],
  ['bugsnag.com', 'telemetry'],
]);

function matchesDomain(host) {
  let current = host;
  while (current.includes('.')) {
    if (AD_DOMAIN_SET.has(current)) return current;
    const dot = current.indexOf('.');
    current = current.slice(dot + 1);
  }
  return null;
}

export function checkAdblock(rawUrl, opts = {}) {
  if (opts.enabled === false) return { blocked: false };
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { blocked: false };
  }
  const host = parsed.hostname.toLowerCase();
  const matched = matchesDomain(host);
  if (matched) {
    return {
      blocked: true,
      category: TRACKER_CATEGORIES.get(matched) || 'ad',
      reason: `Matched ${matched}`,
      domain: matched,
    };
  }
  // Subdomain heuristics for dedicated ad/analytics subdomains
  if (/^(ads|adserver|pagead|tracker|telemetry|metrics|pixel|beacon|events-ingest)\./i.test(host)) {
    return {
      blocked: true,
      category: host.startsWith('ad') || host.startsWith('pagead') ? 'ad' : 'tracker',
      reason: `Matched subdomain heuristic (${host})`,
      domain: host,
    };
  }
  const pathWithQuery = parsed.pathname + parsed.search;
  for (const rule of BLOCKED_PATH_PATTERNS) {
    if (rule.pattern.test(pathWithQuery)) {
      return {
        blocked: true,
        category: rule.category,
        reason: rule.reason,
        domain: host,
      };
    }
  }
  return { blocked: false };
}

export function getBlocklistStats() {
  return {
    domains: BLOCKED_DOMAINS.length,
    pathRules: BLOCKED_PATH_PATTERNS.length,
  };
}
