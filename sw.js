const CACHE_NAME = 'rhythm-pwa-v20261204-6';
const APP_SHELL = [
    './',
    './index.html',
    './style.css?v=20261204-6',
    './theme.js?v=20261204-6',
    './copy.js?v=20261204-6',
    './study_notes_data.js?v=20261204-6',
    './ai_service.js?v=20261204-6',
    './subscription_service.js?v=20261204-6',
    './app.js?v=20261204-6',
    './manifest.webmanifest',
    './icon-192.png',
    './icon-512.png',
    './icon.svg',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : Promise.resolve()))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    const isFontAsset = url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com';
    if (url.origin !== self.location.origin && !isFontAsset) return;

    if (isFontAsset) {
        event.respondWith(
            caches.match(event.request).then((cached) => {
                if (cached) return cached;
                return fetch(event.request)
                    .then((res) => {
                        if (res && res.status === 200) {
                            const copy = res.clone();
                            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                        }
                        return res;
                    })
                    .catch(() => new Response('', { status: 504, statusText: 'Font Offline' }));
            })
        );
        return;
    }

    // هنگام آنلاین: دریافت تازه + به‌روزرسانی کش؛ هنگام آفلاین: بازگشت از کش برای مشاهده و چاپ آفلاین
    event.respondWith(
        fetch(event.request)
            .then((networkRes) => {
                if (networkRes && networkRes.status === 200) {
                    const copy = networkRes.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                }
                return networkRes;
            })
            .catch(() =>
                caches.match(event.request).then((cached) => {
                    if (cached) return cached;
                    if (event.request.mode === 'navigate') {
                        return caches.match('./index.html');
                    }
                    return new Response('', { status: 503, statusText: 'Offline' });
                })
            )
    );
});
