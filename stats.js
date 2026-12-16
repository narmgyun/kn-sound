/* KN Sound — Visitor statistics (Firebase Firestore REST, Spark free tier)
   - Daily counters in Cloud Firestore: site_stats/{YYYY-MM-DD} (KST date)
   - unique : first visit of the day from this browser (localStorage) → +1 once a day
   - views  : page loads (one per load, per page)
   - per page: home_unique/home_views · card_unique/card_views · member_unique/member_views
   - Writes are additive-only (+1 / +0) and anonymous; reads are admin-only (rules).
   - Everything is wrapped in try/catch: any failure leaves the page untouched. */

(function () {
  'use strict';

  var PROJECT = 'kn-sound-web';
  var API_KEY = 'AIzaSyBoqzFbCsvOasLA8St7MYJMNlBFG9KIjMI';
  var ENDPOINT = 'https://firestore.googleapis.com/v1/projects/' + PROJECT +
    '/databases/(default)/documents:commit?key=' + API_KEY;
  var COLLECTION = 'site_stats';
  var KEY = 'kn_stats_v1:';

  /* 필드 이름은 Firestore 보안 규칙의 허용 목록과 같아야 한다 */
  var FIELDS = ['unique', 'views', 'home_unique', 'home_views', 'card_unique', 'card_views', 'member_unique', 'member_views'];

  function detectPage() {
    try {
      var override = document.documentElement && document.documentElement.getAttribute('data-kn-page');
      if (override === 'home' || override === 'card' || override === 'member') return override;
      var path = (window.location && window.location.pathname) || '';
      if (/\/card(\/|$)/.test(path)) return 'card';
      if (/\/member(\/|$)/.test(path)) return 'member';
    } catch (e) {}
    return 'home';
  }

  /* 한국 시간(Asia/Seoul) 기준 YYYY-MM-DD */
  function kstDateKey() {
    var now = new Date();
    try {
      var s = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(now);
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    } catch (e) {}
    var kst = new Date(now.getTime() + 9 * 3600 * 1000);
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return kst.getUTCFullYear() + '-' + pad(kst.getUTCMonth() + 1) + '-' + pad(kst.getUTCDate());
  }

  function seen(key) {
    try { return window.localStorage.getItem(key) === '1'; } catch (e) { return false; }
  }
  function mark(key) {
    try { window.localStorage.setItem(key, '1'); } catch (e) {}
  }

  function documentName(dateKey) {
    return 'projects/' + PROJECT + '/databases/(default)/documents/' + COLLECTION + '/' + dateKey;
  }

  function postCommit(write) {
    return window.fetch(ENDPOINT, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [write] })
    }).then(function (res) { return res.status; }).catch(function () { return 0; });
  }

  function send(dateKey, delta) {
    var name = documentName(dateKey);

    /* 1) 서버 increment 변환: 기존 문서에는 +1, 아직 없는 필드에는 1을 넣는다 */
    var transforms = [];
    FIELDS.forEach(function (f) {
      if (delta[f] > 0) transforms.push({ fieldPath: f, increment: { integerValue: String(delta[f]) } });
    });
    var incrementWrite = { transform: { document: name, fieldTransforms: transforms } };

    /* 2) 그날 첫 문서 생성: 허용된 8개 카운터를 0/1로 모두 채워 만든다 */
    var fields = {};
    FIELDS.forEach(function (f) { fields[f] = { integerValue: String(delta[f]) }; });
    var createWrite = {
      update: { name: name, fields: fields },
      updateMask: { fieldPaths: FIELDS.slice() },
      currentDocument: { exists: false }
    };

    return postCommit(incrementWrite).then(function (status) {
      if (status >= 200 && status < 300) return status;
      /* 날이 바뀐 뒤 첫 방문: 문서가 없으면 increment 변환이 실패할 수 있어 생성을 시도한다 */
      return postCommit(createWrite).then(function (createStatus) {
        if (createStatus >= 200 && createStatus < 300) return createStatus;
        /* 동시에 다른 방문자가 먼저 만들었으면 다시 increment */
        return postCommit(incrementWrite);
      });
    });
  }

  function track() {
    try {
      var loc = window.location || {};
      var proto = loc.protocol;
      if (proto !== 'https:' && proto !== 'http:') return;
      /* 로컬에서 여는 개발용 사본은 실제 방문 통계에 넣지 않는다 */
      var host = loc.hostname || '';
      if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') return;

      var page = detectPage();
      var date = kstDateKey();
      var uniqueKey = KEY + 'unique:' + date;
      var pageKey = KEY + 'page:' + page + ':' + date;

      var firstToday = !seen(uniqueKey);
      var firstPageToday = !seen(pageKey);
      if (firstToday) mark(uniqueKey);
      if (firstPageToday) mark(pageKey);

      var delta = {};
      FIELDS.forEach(function (f) { delta[f] = 0; });
      delta.unique = firstToday ? 1 : 0;
      delta.views = 1;
      delta[page + '_unique'] = firstPageToday ? 1 : 0;
      delta[page + '_views'] = 1;

      send(date, delta);
    } catch (e) {}
  }

  function schedule() {
    try {
      window.setTimeout(track, 400);
    } catch (e) {}
  }

  try {
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
  } catch (e) {}

  /* 진단·테스트용 (페이지 동작에는 쓰이지 않음) */
  try {
    window.__knStats = { track: track, detectPage: detectPage, kstDateKey: kstDateKey };
  } catch (e) {}
})();
