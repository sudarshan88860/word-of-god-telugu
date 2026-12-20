
const CACHE_NAME = "pentekostu-public-v3";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json"
];

// Install: Cache the main public app files.
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    await Promise.all(
      APP_SHELL.map(async file => {
        try {
          const response = await fetch(file, {
            cache: "reload"
          });

          if (response.ok) {
            await cache.put(file, response);
          }
        } catch (error) {
          // Continue if an optional app file is unavailable.
        }
      })
    );

    await self.skipWaiting();
  })());
});

// Activate: Remove older PENTEKOSTU public caches.
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key =>
          key.startsWith("pentekostu-public-") &&
          key !== CACHE_NAME
        )
        .map(key => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

// Never cache videos, admin pages or API requests.
function shouldSkip(request, url) {
  if (request.method !== "GET") return true;

  if (url.origin !== self.location.origin) return true;

  if (
    url.pathname.endsWith("/admin.html") ||
    url.pathname.includes("/admin/")
  ) return true;

  if (
    url.pathname.match(/\.(mp4|webm|mov|m3u8|mpd)$/i)
  ) return true;

  if (
    url.hostname.includes("youtube.com") ||
    url.hostname.includes("youtu.be")
  ) return true;

  return false;
}

// Identify static files that can be cached.
function isStaticAsset(request, url) {
  const destination = request.destination;

  if (
    ["style", "script", "image", "font"].includes(destination)
  ) {
    return true;
  }

  return /\.(css|js|png|jpg|jpeg|webp|svg|ico|woff2?|ttf)$/i
    .test(url.pathname);
}

// Fetch strategy.
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (shouldSkip(request, url)) return;

  // Public page navigation: Network first, cache fallback.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);

        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }

        return response;
      } catch (error) {
        const cachedPage = await caches.match(request);

        if (cachedPage) return cachedPage;

        const homePage = await caches.match("./index.html");

        if (homePage) return homePage;

        return new Response(
          "PENTEKOSTU is offline. Please connect to the internet once to load the website.",
          {
            status: 503,
            headers: {
              "Content-Type": "text/plain; charset=utf-8"
            }
          }
        );
      }
    })());

    return;
  }

  // Static files: Cache first, then network.
  if (isStaticAsset(request, url)) {
    event.respondWith((async () => {
      const cached = await caches.match(request);

      if (cached) return cached;

      try {
        const response = await fetch(request);

        if (response.ok && response.type === "basic") {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }

        return response;
      } catch (error) {
        return new Response("", { status: 503 });
      }
    })());
  }
});
