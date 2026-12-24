/* Chinese Rocket service worker — PWA offline support
   Strategy: precache the app shell, stale-while-revalidate for everything
   else cacheable (audio clips, whisper model, CDN libs, fonts). */
const CACHE = "cr-v204";

const CORE = [
  "./",
  "./index.html",
  "./style.css",
  "./js/01-state.js",
  "./js/02-audio.js",
  "./js/03-helpers.js",
  "./js/04-quiz.js",
  "./js/05-meteor.js",
  "./js/06-zombie.js",
  "./js/07-menu.js",
  "./js/08-dict.js",
  "./js/09-speak.js",
  "./js/10-listen.js",
  "./js/11-copy.js",
  "./js/12-trace.js",
  "./js/13-podcast.js",
  "./js/14-reader.js",
  "./js/15-vocaboverview.js",
  "./js/16-missions.js",
  "./manifest.json",
  "./icons/modes/dict.webp",
  "./icons/modes/meteor.webp",
  "./icons/modes/zombie.webp",
  "./icons/modes/vocab.webp",
  "./icons/modes/vocaboverview.webp",
  "./icons/modes/sentence.webp",
  "./icons/modes/sentencequiz.webp",
  "./icons/modes/speak.webp",
  "./icons/modes/fillblank.webp",
  "./icons/modes/bomb.webp",
  "./icons/modes/matching.webp",
  "./icons/modes/listen.webp",
  "./icons/modes/podcast.webp",
  "./icons/modes/reader.webp",
  "./icons/modes/copy.webp",
  "./icons/modes/trace.webp",
  "./sprites/bomb/bg0.webp",
  "./sprites/bomb/bg1.webp",
  "./sprites/bomb/bg2.webp",
  "./sprites/bomb/bg3.webp",
  "./sprites/bomb/bg4.webp",
  "./sprites/bomb/plane.webp",
  "./sprites/bomb/cloud-a.webp",
  "./sprites/bomb/cloud-b.webp",
  "./sprites/bomb/bomb.webp",
  "./sprites/bomb/bomb-panic.webp",
  "./sprites/bomb/bomb-safe.webp",
  "./sprites/bomb/bomb-sad.webp",
  "./sprites/bomb/fire-a.webp",
  "./sprites/bomb/fire-b.webp",
  "./sprites/bomb/smoke.webp",
  "./icons/people/young_woman-1.webp",
  "./icons/people/young_woman-2.webp",
  "./icons/people/young_woman-3.webp",
  "./icons/people/young_man-1.webp",
  "./icons/people/young_man-2.webp",
  "./icons/people/young_man-3.webp",
  "./icons/people/boss-1.webp",
  "./icons/people/boss-2.webp",
  "./icons/people/boss-3.webp",
  "./icons/people/woman-1.webp",
  "./icons/people/woman-2.webp",
  "./icons/people/woman-3.webp",
  "./icons/people/uncle-1.webp",
  "./icons/people/uncle-2.webp",
  "./icons/people/aunt-1.webp",
  "./icons/people/aunt-2.webp",
  "./icons/people/child-1.webp",
  "./icons/people/child-2.webp",
  "./icons/ui/heart.webp",
  "./icons/ui/heart-off.webp",
  "./icons/ui/bomb.webp",
  "./icons/ui/bomb-off.webp",
  "./icons/ui/star.webp",
  "./icons/ui/star-off.webp",
  "./icons/ui/zombie.webp",
  "./icons/ui/over.webp",
  "./icons/ui/clear.webp",
  "./icons/ui/record.webp",
  "./icons/ui/weapon-bow.webp",
  "./icons/ui/weapon-pistol.webp",
  "./icons/ui/weapon-smg.webp",
  "./icons/ui/weapon-hmg.webp",
  "./icons/ui/weapon-sniper.webp",
  "./icons/ui/weapon-grenade.webp",
  "./icons/ui/weapon-bazooka.webp",
  "./icons/ui/weapon-airgun.webp",
  "./icons/ui/weapon-revolver.webp",
  "./icons/ui/weapon-tommy.webp",
  "./icons/ui/weapon-shotgun.webp",
  "./icons/ui/weapon-rifle.webp",
  "./icons/ui/weapon-flamer.webp",
  "./icons/ui/weapon-laser.webp",
  "./icons/ui/weapon-tesla.webp",
  "./icons/ui/weapon-launcher.webp",
  "./icons/ui/weapon-cannon.webp",
  "./fonts/kanit-thai-700-normal.woff2",
  "./fonts/kanit-latin-700-normal.woff2",
  "./fonts/kanit-thai-800-italic.woff2",
  "./fonts/kanit-latin-800-italic.woff2",
  "./fonts/kanit-thai-900-italic.woff2",
  "./fonts/kanit-latin-900-italic.woff2",
  "./data/vocab.js",
  "./data/vocab_added.js",
  "./data/th_alt.js",
  "./data/vocab_extra.js",
  "./data/sentences.js",
  "./data/sentences_extra.js",
  "./data/sentences_hsk69.js",
  "./data/vocab_it.js",
  "./data/sentences_it.js",
  "./data/vocab_hotel.js",
  "./data/sentences_hotel.js",
  "./data/vocab_factory.js",
  "./data/sentences_factory.js",
  "./data/vocab_trade.js",
  "./data/sentences_trade.js",
  "./data/vocab_office.js",
  "./data/sentences_office.js",
  "./data/vocab_food.js",
  "./data/sentences_food.js",
  "./data/vocab_media.js",
  "./data/sentences_media.js",
  "./data/vocab_business.js",
  "./data/sentences_business.js",
  "./data/vocab_phone.js",
  "./data/sentences_phone.js",
  "./data/vocab_gym.js",
  "./data/sentences_gym.js",
  "./data/vocab_car.js",
  "./data/sentences_car.js",
  "./data/vocab_reading.js",
  "./data/zh_words.js",
  "./data/flashcards.js",
  "./data/zombie_sprites.js",
  "./data/meteor_sprites.js",
  "./js/17-flashcards.js",
  "./js/18-flashview.js",
  "./js/19-stats.js",
  "./js/20-dialogue.js",
  "./js/21-race3d.js",
  "./js/22-race.js",
  "./js/23-gamewrite.js",
  "./icons/modes/race.webp",
  "./icons/race/sedan.webp",
  "./icons/race/pickup.webp",
  "./icons/race/moto.webp",
  "./data/dialogues.js",
  "./data/dlg_timing.js",
  "./icons/modes/dialogue.webp",
  "./icons/modes/flashcards.webp",
  "./icons/modes/flashview.webp",
  "./icons/modes/aichat.webp",
  "./icons/modes/stats.webp",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/app-logo.webp",
  "./icons/apple-touch-icon.png",
];

// CDN hosts the game depends on (fonts, hanzi-writer, hanzilookup, transformers.js)
const CDN_HOSTS = new Set([
  "cdn.jsdelivr.net",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
]);

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin && !CDN_HOSTS.has(url.hostname)) return;

  e.respondWith(
    caches.match(req).then((hit) => {
      const fetched = fetch(req)
        .then((res) => {
          // res.ok for CORS responses, status 0 for opaque cross-origin
          if (res.ok || res.status === 0) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit); // offline: serve cache if we have it
      return hit || fetched;
    })
  );
});
