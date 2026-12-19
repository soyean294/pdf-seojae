// 앱 화면 파일을 저장해 오프라인에서도 열리고, 첫 화면을 네트워크 없이 바로 띄운다(PDF는 IndexedDB에 따로 저장).
// 0.44: 판마다 캐시를 따로 둔다. VERSION·ASSETS는 빌드 때 vite.config.js(swManifest)가 채운다.
//   설치: 그 판의 화면(HTML)과 묶음 파일을 모두 받아 둔다 → 기다림 → 앱의 「새 판이 있습니다」 알림을 누르거나
//   앱을 완전히 닫았다 열면 바뀐다 → 지난 판 캐시를 지운다(글자 인식 캐시는 둠).
//   화면(HTML)은 저장본 우선: 와이파이가 약해도 첫 화면을 기다리지 않는다. 새 판은 sw.js가 바뀌는 것으로 안다.
const VERSION = "1.15.0-c7c0354d";
const ASSETS = ["./assets/annot-22iU9vUk.js","./assets/annset-awzco5Vg.js","./assets/annsync-C2A8SXz4.js","./assets/barorder-_Iv0xsr9.js","./assets/covers-BOe19Ian.js","./assets/design-review-sheets-THs_83bC.js","./assets/file-workspace-CSAp3eea.js","./assets/fileops-IJBQ4rlr.js","./assets/files-actions-q8UT3YGN.js","./assets/handwriting-BsTzw2oN.js","./assets/imgbook-7S9TOw_9.js","./assets/index-C4DYDEab.js","./assets/index-HAsJM732.css","./assets/mdreader-C_56Fj_F.js","./assets/notes-HI_4V9Ib.js","./assets/notes-sources-WmoyT_OQ.js","./assets/notesheets-Ca0swdzW.js","./assets/notesui-Bc3O3-b5.js","./assets/oldhangul-sans-BJjuKyTN.woff2","./assets/opfs-worker-BW-FCYB6.js","./assets/palette-DqJUdtpV.js","./assets/pdf.worker.min-CIqJB0yW.mjs","./assets/pdfconst-B9TX_4z5.js","./assets/reader-Bl5gryDc.js","./assets/remotejson-BUNGda3O.js","./assets/saryocat-C7-YQLny.js","./assets/saryodist-DLd8n2_y.js","./assets/saryokinds-CHHv_ry5.js","./assets/saryorec-C8baHDW0.js","./assets/saryotoc-DKgScNPM.js","./assets/searchui-DxqWIMra.js","./assets/settings-BWMq6v7T.js","./assets/splitview-CbHVM5br.js","./assets/storageui-BfM0guhu.js","./assets/sync-CgA-yFBw.js","./assets/taps-1ZhPG__d.js","./assets/viewer-BTcl0-O7.js","./icons/cat-book.svg","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png","./icons/logo.svg","./manifest.webmanifest","./pdfjs-wasm/jbig2.wasm","./pdfjs-wasm/openjpeg.wasm","./pdfjs-wasm/qcms_bg.wasm"];
const PREFIX = 'pdf-reader-app-';
const CACHE = PREFIX + VERSION;
const SHELL_KEY = new URL('./', self.registration.scope).href;
// 글자 인식(tesseract.js) 프로그램·언어 자료: 한 번 받으면 저장해 두고 오프라인에서도 쓴다.
// 0.80.29부터 앱과 같은 출처 ocr/(판 캐시와 따로 — 판이 바뀌어도 다시 받지 않음). v1(jsdelivr 시절)은 activate가 지움.
// 파일 이름에 판이 없으므로 tesseract.js를 올리면 이름을 v3으로 바꿔 옛것을 버린다.
const OCR_CACHE = 'pdf-reader-ocr-v2';
const OCR_BASE = new URL('./ocr/', self.registration.scope).href;
const isOcr = (url) => url.href.startsWith(OCR_BASE);
// 글꼴(Google Fonts): CSS는 저장본을 먼저 쓰고 뒤에서 새로 받음, 글꼴 파일(주소에 판이 박힘)은 저장본 우선
const FONT_CACHE = 'pdf-reader-fonts-v1';
const isFontCss = (url) => url.host === 'fonts.googleapis.com';
const isFontFile = (url) => url.host === 'fonts.gstatic.com';
const keepable = (r) => r.ok || r.type === 'opaque';
const abs = (u) => new URL(u, self.registration.scope).href;

self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(CACHE);
      // 화면은 HTTP 캐시를 거치지 않고 받아, 이 판의 첫 묶음을 가리키는지 확인한다
      // (배포 직후 옛 화면이 섞여 들어오면 설치를 실패시켜 다음에 다시 하게)
      const r = await fetch(SHELL_KEY, { cache: 'reload' });
      if (!r.ok) throw new Error(`화면을 받지 못함 ${r.status}`);
      const entry = ASSETS.find((a) => /\/index-[^/]+\.js$/.test(a));
      if (entry && !(await r.clone().text()).includes(entry.replace(/^\.\//, ''))) throw new Error('화면과 묶음 판이 다름');
      await c.put(SHELL_KEY, r);
      await c.addAll(ASSETS.map((a) => new Request(abs(a), { cache: 'reload' })));
    })(),
  ),
);

self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE && k !== OCR_CACHE && k !== FONT_CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);

self.addEventListener('message', (e) => {
  if (e.data?.type === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'GET' && isOcr(url)) {
    e.respondWith(
      caches.open(OCR_CACHE).then(async (c) => {
        const hit = await c.match(req.url);
        if (hit) return hit;
        const r = await fetch(req);
        if (r.ok) c.put(req.url, r.clone());
        return r;
      }),
    );
    return;
  }
  if (req.method === 'GET' && (isFontCss(url) || isFontFile(url))) {
    e.respondWith(
      caches.open(FONT_CACHE).then(async (c) => {
        const hit = await c.match(req.url);
        const net = () =>
          fetch(req).then((r) => {
            if (keepable(r)) c.put(req.url, r.clone());
            return r;
          });
        if (hit) {
          if (isFontCss(url)) e.waitUntil(net().catch(() => {}));
          return hit;
        }
        return net();
      }),
    );
    return;
  }
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // 화면(HTML): 이 판의 저장본을 바로 띄움. 없을 때만 네트워크
  if (req.mode === 'navigate') {
    e.respondWith(
      (async () => {
        const c = await caches.open(CACHE);
        const hit = await c.match(SHELL_KEY);
        if (hit) return hit;
        try {
          const r = await fetch(req);
          if (r.ok && url.pathname === new URL(SHELL_KEY).pathname) c.put(SHELL_KEY, r.clone());
          return r;
        } catch (err) {
          return (await caches.match(SHELL_KEY)) || Promise.reject(err);
        }
      })(),
    );
    return;
  }
  // 나머지(js·css·아이콘): 저장본 우선, 없으면 받아서 이 판 캐시에 넣음
  // ignoreVary(0.80.27): 서버가 `Vary: Origin`을 붙이면(vite preview 등 — GitHub Pages는 안 붙임) 설치 때 받은 것과
  // 모듈 스크립트 요청(Origin 머리 있음)이 달라 캐시를 지나쳐 오프라인에서 첫 묶음이 안 뜬다. 묶음 이름에 해시가 있어 무시해도 안전
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((r) => {
          if (r.ok) {
            const copy = r.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return r;
        }),
    ),
  );
});
