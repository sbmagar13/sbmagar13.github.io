import { GAMES } from '@/app/play/games';
import { LEARN } from '@/app/learn/pages';

// The service worker behind offline support, written out at export time as
// /sw.js. The precache list comes from the same registries the pages render
// from, so a new game or field guide page is kept offline without anyone
// remembering to add it here. The version stamp is taken once per build,
// which makes every deploy a byte-different worker; the browser sees the
// change on its next check and installs the new one.
export const dynamic = 'force-static';

const VERSION = `sb-${Date.now()}`;

// The app shell: every page the pitch promises will work on a plane, the
// offline page itself, the manifest and the palette index.
const SHELL = [
  '/',
  '/play/',
  ...GAMES.map((g) => `/play/${g.slug}/`),
  '/tools/',
  '/learn/',
  ...LEARN.map((p) => `/learn/${p.slug}/`),
  '/cheatsheet/',
  '/map/',
  '/me/',
  '/drill/',
  '/ask/',
  '/status/',
  '/trace/',
  '/run/',
  '/runbook/',
  '/machines/',
  '/system/',
  '/verify/',
  '/reports/',
  '/accessibility/',
  '/offline/',
  '/manifest.webmanifest',
  '/search.json',
];

// Plain JavaScript, no library. `decide` is the one routing decision and is
// a pure function so it can be run from node; the handlers around it only
// move bytes between the network and one cache named after the version.
function worker(): string {
  return `'use strict';
// Service worker for sagarbudhathoki.com. Generated at build time.

var VERSION = ${JSON.stringify(VERSION)};
var OFFLINE = '/offline/';
var PRECACHE = ${JSON.stringify(SHELL)};

// Build output is content hashed, so a cached copy is never stale. Share
// images, icons and fonts change rarely enough to be treated the same way.
var STATIC_PREFIXES = ['/_next/static/', '/og/'];
var STATIC_FILE = /\\.(png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf)$/i;

// What to do with a request: 'cache-first', 'network-first' or 'bypass',
// the cache key to use, and for navigations the page to fall back on.
// Challenge links (?c=) and the manifest start_url (?source=) render the
// same page as the bare path, so they share its cached copy. Other queries
// are looked up as written. Cross-origin and non-GET are never touched.
function decide(url, method, mode, origin) {
  var home = origin || self.location.origin;
  var none = { strategy: 'bypass', key: null, fallback: null };
  if (method !== 'GET') return none;
  var u;
  try {
    u = new URL(url, home);
  } catch (e) {
    return none;
  }
  if (u.origin !== home) return none;
  var path = u.pathname;
  var isStatic = STATIC_FILE.test(path);
  for (var i = 0; i < STATIC_PREFIXES.length && !isStatic; i++) {
    if (path.indexOf(STATIC_PREFIXES[i]) === 0) isStatic = true;
  }
  if (isStatic) return { strategy: 'cache-first', key: u.origin + path + u.search, fallback: null };
  var search = u.search;
  var keys = Array.from(new URLSearchParams(search).keys());
  if (keys.length) {
    var shared = keys.every(function (k) {
      return k === 'c' || k === 'source';
    });
    if (shared) search = '';
  }
  return {
    strategy: 'network-first',
    key: u.origin + path + search,
    fallback: mode === 'navigate' ? u.origin + OFFLINE : null,
  };
}

// Install: fetch the shell past the HTTP cache, keep it, then read each page
// for the scripts, styles and fonts it loads and keep those too. The shell
// has to land in full; the assets are best effort, since anything missed is
// fetched cache-first the first time a page asks for it.
function precache() {
  return caches.open(VERSION).then(function (cache) {
    var assets = {};
    var pattern = /\\/_next\\/static\\/[^"'\\s<>)\\\\]+/g;
    return Promise.all(
      PRECACHE.map(function (path) {
        return fetch(new Request(path, { cache: 'reload' })).then(function (res) {
          if (!res.ok) throw new Error('precache ' + path + ' ' + res.status);
          var type = res.headers.get('content-type') || '';
          var read = type.indexOf('text/html') !== -1 ? res.clone().text() : Promise.resolve('');
          return read.then(function (html) {
            var m;
            while ((m = pattern.exec(html))) {
              if (/\\.(js|css|woff2?|ttf|otf|png|svg|webp)$/i.test(m[0])) assets[m[0]] = true;
            }
            return cache.put(path, res);
          });
        });
      }),
    ).then(function () {
      return Promise.all(
        Object.keys(assets).map(function (path) {
          return cache
            .match(path)
            .then(function (hit) {
              if (hit) return;
              return fetch(path).then(function (res) {
                if (res.ok) return cache.put(path, res);
              });
            })
            .catch(function () {});
        }),
      );
    });
  });
}

function cacheFirst(req, plan) {
  return caches.open(VERSION).then(function (cache) {
    return cache.match(plan.key).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res.ok) cache.put(plan.key, res.clone()).catch(function () {});
        return res;
      });
    });
  });
}

function networkFirst(req, plan) {
  return caches.open(VERSION).then(function (cache) {
    return fetch(req)
      .then(function (res) {
        if (res.ok) cache.put(plan.key, res.clone()).catch(function () {});
        return res;
      })
      .catch(function (err) {
        return cache.match(plan.key).then(function (hit) {
          if (hit) return hit;
          if (!plan.fallback) throw err;
          return cache.match(plan.fallback).then(function (page) {
            if (page) return page;
            throw err;
          });
        });
      });
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    precache().then(function () {
      return self.skipWaiting();
    }),
  );
});

// Activate: drop every cache from an earlier build and take over open tabs.
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (names) {
        return Promise.all(
          names
            .filter(function (n) {
              return n !== VERSION;
            })
            .map(function (n) {
              return caches.delete(n);
            }),
        );
      })
      .then(function () {
        return self.clients.claim();
      }),
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  var plan = decide(req.url, req.method, req.mode);
  if (plan.strategy === 'bypass') return;
  event.respondWith(plan.strategy === 'cache-first' ? cacheFirst(req, plan) : networkFirst(req, plan));
});
`;
}

export async function GET() {
  return new Response(worker(), {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-cache',
    },
  });
}
