/* 아티스트 명함 (/kn-sound/cards/) — 최소 서비스워커
   · PWA 설치 조건(등록된 서비스워커 + fetch 핸들러) 충족이 주 목적
   · 전략: 네트워크 우선(network-first) — 온라인이면 항상 최신 파일, 오프라인일 때만 캐시 사용
   · 같은 출처(same-origin)의 GET 요청 중 /kn-sound/cards/ 범위만 처리한다.
     Firebase(Auth·Firestore)·Google Fonts·jsDelivr 등 외부 요청과 다른 경로(홈·/card/·/member/)는 건드리지 않는다.
   버전: 배포 시점 기준 — 내용을 바꿔 배포할 때 날짜/문자를 올린다. */
const CACHE_NAME = "artistcard-pwa-20261225a";
const CACHE_PREFIX = "artistcard-pwa-";
const SCOPE = new URL("./", self.location.href).pathname; // /kn-sound/cards/
const OFFLINE_FALLBACK_KEY = SCOPE + "index.html";

self.addEventListener("install", () => {
  // 새 서비스워커를 대기 없이 바로 활성화
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map(k => caches.delete(k))
      );
      await self.clients.claim();
    } catch (err) {
      /* 캐시 정리 실패는 설치를 막지 않는다 */
    }
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }

  // 외부(Firebase·CDN·폰트 등) 요청은 절대 가로채지 않는다
  if (url.origin !== self.location.origin) return;
  // /kn-sound/cards/ 범위 밖은 그대로 네트워크에 맡긴다
  if (!url.pathname.startsWith(SCOPE)) return;
  // range 요청(미디어 등)은 캐시하지 않는다
  if (req.headers.has("range")) return;

  const isNavigate = req.mode === "navigate" || req.destination === "document";
  event.respondWith(networkFirst(req, isNavigate));
});

async function networkFirst(req, isNavigate) {
  const cache = await caches.open(CACHE_NAME);
  // 화면 이동(?id=… 등 쿼리 포함)은 index.html 한 키로만 저장해 캐시가 무한히 늘지 않게 한다
  const cacheKey = isNavigate ? new Request(new URL(OFFLINE_FALLBACK_KEY, self.location.origin).href) : req;

  try {
    const res = await fetch(req, { cache: "no-cache" });
    if (res && res.ok && res.type === "basic") {
      try { await cache.put(cacheKey, res.clone()); } catch (err) { /* 용량 초과 등은 무시 */ }
    }
    return res;
  } catch (err) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
    if (isNavigate) {
      const fallback = await cache.match(new Request(new URL(OFFLINE_FALLBACK_KEY, self.location.origin).href));
      if (fallback) return fallback;
    }
    throw err;
  }
}
