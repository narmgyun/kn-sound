/* KN Sound Cards — 웹 명함 · 1:1 메시지 (Firebase Auth + Cloud Firestore, Spark 무료)
   - 내 명함 만들기/관리 (public_cards/{uid}) · 고유 주소 ?id=<uid|slug>
   - 문자(sms:) · 메일(mailto:) · 공유(navigator.share) · vCard(.vcf) · QR
   - 명함 주인과 방문자의 1:1 실시간 메시지 (card_threads/{threadId}/messages)
   - 파일 전송: 이미지(캔버스 900px·150KB JPEG 압축) / 문서·PDF(500KB 이하 data URL) */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, updateProfile, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup,
  signInWithRedirect, getRedirectResult, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, collection,
  query, where, getDocs, limit, onSnapshot, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ---------------------------------------------------------------------------
   Config (Firebase 웹 앱 설정 — 클라이언트 공개용 값, /member/ 와 같은 프로젝트)
   --------------------------------------------------------------------------- */
const firebaseConfig = {
  apiKey: "AIzaSyBoqzFbCsvOasLA8St7MYJMNlBFG9KIjMI",
  authDomain: "kn-sound-web.firebaseapp.com",
  projectId: "kn-sound-web",
  storageBucket: "kn-sound-web.firebasestorage.app",
  messagingSenderId: "667422764351",
  appId: "1:667422764351:web:d3af99c9d930bac135378a"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

/* ---------------------------------------------------------------------------
   Constants
   --------------------------------------------------------------------------- */
const SAMPLE_ID = "sample";
const MAX_TEXT = 2000;
const PDF_MAX_BYTES = 500 * 1024;         // 명함 첨부 PDF: 500KB 이하 (규칙 520,000 B 이내)
const ATTACH_MAX_BYTES = 500 * 1024;      // 메시지 파일 첨부: 500KB 이하 (data URL ≤ 750,000자)
const ATTACH_MAX_CHARS = 750000;
const IMG_MAX_DIM = 900;                  // 이미지 긴 변 최대 900px
const IMG_MAX_CHARS = 204800;             // data URL ≈ 150KB (base64 204,800자)
const LINKS_MAX = 12;
const BASE_URL = location.origin + location.pathname.replace(/index\.html$/, "");

const THEMES = [
  { id: "burgundy", name: "버건디 & 금박", desc: "실물 명함의 버건디 바탕 · 금박 각인" },
  { id: "ink", name: "잉크 블랙 & 브라스", desc: "딥 블랙 바탕 · 황동의 빛" },
  { id: "ivory", name: "아이보리 & 잉크", desc: "미색 종이 · 잉크 글자와 황동 테두리" }
];

/* 김남균 단장님 샘플 명함 — 공개 정보만 담았다 (공개 자료 링크는 /card/ 의 공개 PDF) */
const SAMPLE_CARD = {
  sample: true,
  theme: "burgundy",
  bandTop: "SINCE 2007 · SEOUL JAZZ BIGBAND",
  name: "김남균",
  nameEn: "Narmgyun Kim",
  title: "Conductor & Artistic Director",
  roles: "작곡가 · 편곡가 · 지휘자 · 음악감독",
  org: "서울재즈빅밴드 단장 · KN Sound 대표",
  phone: "+82 10-8966-1820",
  email: "narmgyun@naver.com",
  tagline: "서울재즈빅밴드를 이끄는 작곡·편곡·지휘자. 음악으로 사람과 무대를 잇습니다.",
  cvSummary: [
    "2007년 서울재즈빅밴드 창단 · 단장 겸 음악감독",
    "2013년~ 서울청소년빅밴드 · 서울재즈오케스트라 음악감독",
    "버클리 음대 Performance 졸업 (Magna Cum Laude)",
    "중앙대 법학 · 백석대 실용음악학 석사 · 상명대 뉴미디어음악학 박사과정 수료",
    "대한민국 이주민 가요제 음악감독 · 기타 교재 《Step》(2015)",
    "작곡 · 편곡 · 지휘 · KN Sound 대표"
  ].join("\n"),
  links: [
    { label: "김남균 프로필 · 포트폴리오 (국문 PDF)", url: "https://narmgyun.github.io/kn-sound/card/kimnamgyun-cv-kr-2026.pdf" },
    { label: "Narmgyun Kim CV · Portfolio (영문 PDF)", url: "https://narmgyun.github.io/kn-sound/card/kimnamgyun-cv-en-2026.pdf" },
    { label: "서울재즈빅밴드 소개서 2026 (PDF)", url: "https://narmgyun.github.io/kn-sound/card/seoul-jazz-big-band-profile-2026.pdf" },
    { label: "YouTube · @seouljazzbigband", url: "https://www.youtube.com/@seouljazzbigband" },
    { label: "Instagram · @seoul_jazz_bigband", url: "https://www.instagram.com/seoul_jazz_bigband/" },
    { label: "네이버 블로그", url: "https://blog.naver.com/narmgyun" },
    { label: "KN Sound 홈페이지", url: "https://narmgyun.github.io/kn-sound/" }
  ],
  pdf: null
};

const ICONS = {
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h2.2l1.5 3.6-1.8 1.3a11 11 0 0 0 5.1 5.1l1.3-1.8 3.6 1.5v2.2a2.5 2.5 0 0 1-2.8 2.5C10.4 17.2 6.8 13.6 4.1 6.3A2.5 2.5 0 0 1 6.6 3.5Z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="1.6"/><path d="m3.8 7 8.2 6 8.2-6"/></svg>',
  contact: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.4" r="3.6"/><path d="M4.9 20.2c.6-3.4 3.6-5.4 7.1-5.4s6.5 2 7.1 5.4"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13.6a3.4 3.4 0 0 0 5 .3l2.6-2.6a3.5 3.5 0 0 0-5-5L11.2 7.7"/><path d="M14 10.4a3.4 3.4 0 0 0-5-.3l-2.6 2.6a3.5 3.5 0 0 0 5 5l1.4-1.4"/></svg>',
  qr: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 20.5h2"/></svg>'
};

/* ---------------------------------------------------------------------------
   Tiny DOM helpers
   --------------------------------------------------------------------------- */
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "value") el.value = v;
      else if (k === "hidden") el.hidden = !!v;
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? "" : String(v));
    }
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
function $(id) { return document.getElementById(id); }
function icon(name) {
  const span = document.createElement("span");
  span.innerHTML = ICONS[name] || "";
  const svg = span.firstElementChild;
  return svg || document.createTextNode("");
}

/* ---------------------------------------------------------------------------
   Format / validate helpers
   --------------------------------------------------------------------------- */
function cardUrl(id) { return BASE_URL + "?id=" + encodeURIComponent(id); }
function publicIdOf(card) { return (card && card.slug && String(card.slug).trim()) ? String(card.slug).trim() : (card && card.id) || ""; }
function cardPublicUrl(card) { return cardUrl(publicIdOf(card)); }

function isEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || "").trim()); }
function isPhone(s) {
  const d = String(s || "").replace(/[^\d]/g, "");
  return d.length >= 9 && d.length <= 13;
}
function telHref(phone) {
  let d = String(phone || "").replace(/[^\d]/g, "");
  if (!d) return "";
  if (d.startsWith("82")) return "tel:+" + d;
  if (d.startsWith("0")) return "tel:+82" + d.slice(1);
  if (d.startsWith("10")) return "tel:+82" + d;
  return "tel:+" + d;
}
function smsNumber(phone) {
  let d = String(phone || "").replace(/[^\d]/g, "");
  if (d.startsWith("82")) return "0" + d.slice(2);
  return d;
}
function safeUrl(url) {
  try {
    const u = new URL(String(url || "").trim());
    return (u.protocol === "http:" || u.protocol === "https:") ? u.href : "";
  } catch { return ""; }
}
function hostOf(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "") + (u.pathname && u.pathname !== "/" ? u.pathname : "");
  } catch { return String(url || ""); }
}
function fmtBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0) + " KB";
  return (n / 1024 / 1024).toFixed(1) + " MB";
}
function initialOf(name) {
  const s = String(name || "").trim();
  return (s ? s.charAt(0) : "?").toUpperCase();
}
function baseName(name) {
  return String(name || "file").replace(/[\\/:*?"<>|]/g, "_").slice(0, 120);
}
function timeLabel(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const hm = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  if (d.toDateString() === now.toDateString()) return hm;
  const md = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric" }).format(d);
  return md + " " + hm;
}

/* URL을 자동 클릭 링크로 (텍스트 노드는 안전하게 DOM 으로만 만든다) */
function linkify(text) {
  const frag = document.createDocumentFragment();
  const re = /https?:\/\/[^\s<>"']+/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) frag.append(document.createTextNode(text.slice(last, m.index)));
    let raw = m[0], trail = "";
    while (/[.,;:!?)\]]$/.test(raw)) { trail = raw.slice(-1) + trail; raw = raw.slice(0, -1); }
    const safe = safeUrl(raw);
    if (safe) frag.append(h("a", { href: safe, target: "_blank", rel: "noopener noreferrer" }, raw));
    else frag.append(document.createTextNode(raw));
    if (trail) frag.append(document.createTextNode(trail));
    last = m.index + m[0].length;
  }
  if (last < text.length) frag.append(document.createTextNode(text.slice(last)));
  return frag;
}

function authErrorText(err) {
  const code = err && err.code ? err.code : "";
  const map = {
    "auth/email-already-in-use": "이미 가입된 이메일입니다. 로그인하시거나 비밀번호를 재설정해 주세요.",
    "auth/invalid-email": "이메일 형식이 올바르지 않습니다.",
    "auth/weak-password": "비밀번호는 6자 이상이어야 합니다.",
    "auth/missing-password": "비밀번호를 입력해 주세요.",
    "auth/invalid-credential": "이메일 또는 비밀번호가 올바르지 않습니다.",
    "auth/wrong-password": "이메일 또는 비밀번호가 올바르지 않습니다.",
    "auth/user-not-found": "등록되지 않은 이메일입니다.",
    "auth/too-many-requests": "시도가 많아 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요.",
    "auth/network-request-failed": "네트워크 연결을 확인해 주세요.",
    "auth/unauthorized-domain": "이 도메인은 승인되어 있지 않습니다.",
    "auth/operation-not-allowed": "이 로그인 방법이 사용 설정되어 있지 않습니다.",
    "auth/popup-blocked": "팝업이 차단되었습니다. 다시 시도해 주세요.",
    "auth/account-exists-with-different-credential": "같은 이메일의 다른 로그인 방법이 있습니다. 이메일·비밀번호로 로그인해 주세요."
  };
  return map[code] || ("문제가 생겼습니다. 잠시 후 다시 시도해 주세요. (" + (code || "unknown") + ")");
}

/* ---------------------------------------------------------------------------
   Toast · clipboard · download
   --------------------------------------------------------------------------- */
let toastTimer = null;
function say(message) {
  const t = $("toast");
  if (!t) return;
  t.textContent = message;
  t.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("is-on"), 2400);
}

function copyText(text, done) {
  function fallback() {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    document.body.removeChild(ta);
    done(ok);
  }
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => done(true), fallback);
  } else fallback();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function vcardText(card) {
  const v = s => String(s || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  const lines = ["BEGIN:VCARD", "VERSION:3.0"];
  lines.push("N;CHARSET=UTF-8:" + v(card.name) + ";;;;");
  lines.push("FN;CHARSET=UTF-8:" + v((card.name || "") + (card.nameEn ? " (" + card.nameEn + ")" : "")));
  if (card.org) lines.push("ORG;CHARSET=UTF-8:" + v(card.org));
  const ttl = [card.title, card.roles].filter(Boolean).join(" · ");
  if (ttl) lines.push("TITLE;CHARSET=UTF-8:" + v(ttl));
  const tel = telHref(card.phone);
  if (tel) lines.push("TEL;TYPE=CELL:" + tel.replace(/^tel:/, ""));
  if (card.email) lines.push("EMAIL;TYPE=INTERNET:" + v(card.email));
  lines.push("URL:" + cardPublicUrl(card));
  if (card.tagline) lines.push("NOTE;CHARSET=UTF-8:" + v(card.tagline));
  lines.push("END:VCARD");
  return lines.join("\r\n") + "\r\n";
}

function downloadVcf(card) {
  const blob = new Blob([vcardText(card)], { type: "text/vcard;charset=utf-8" });
  downloadBlob(blob, baseName(card.name || "명함") + "_명함.vcf");
}

/* ---------------------------------------------------------------------------
   QR modal · lightbox
   --------------------------------------------------------------------------- */
function openQr(card) {
  const url = cardPublicUrl(card);
  $("qrName").textContent = (card.name || "") + (card.nameEn ? " · " + card.nameEn : "");
  $("qrUrl").textContent = url.replace(/^https?:\/\//, "");
  const frame = $("qrFrame");
  clear(frame);
  try {
    if (typeof window.qrcode === "function") {
      const qr = window.qrcode(0, "M");
      qr.addData(url);
      qr.make();
      const holder = document.createElement("div");
      holder.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 24, scalable: true, alt: (card.name || "명함") + " 링크 QR 코드" });
      const svg = holder.firstElementChild;
      if (svg) { svg.setAttribute("role", "img"); svg.setAttribute("aria-label", (card.name || "명함") + " 링크 QR 코드"); frame.append(svg); }
      else frame.append(h("p", { class: "modal-url" }, "QR 코드를 만들지 못했습니다. 위 주소를 복사해 주세요."));
    } else {
      frame.append(h("p", { class: "modal-url" }, "QR 라이브러리를 불러오지 못했습니다. 위 주소를 복사해 주세요."));
    }
  } catch (err) {
    console.warn("qr failed", err);
    frame.append(h("p", { class: "modal-url" }, "QR 코드를 만들지 못했습니다. 위 주소를 복사해 주세요."));
  }
  $("qrModal").hidden = false;
  $("qrClose").focus();
}
function closeQr() { $("qrModal").hidden = true; }

function openLightbox(src, alt) {
  $("lightboxImg").src = src;
  $("lightboxImg").alt = alt || "이미지";
  $("lightbox").hidden = false;
  $("lightboxClose").focus();
}
function closeLightbox() {
  $("lightbox").hidden = true;
  $("lightboxImg").removeAttribute("src");
}

/* ---------------------------------------------------------------------------
   State
   --------------------------------------------------------------------------- */
const state = {
  user: null,
  authReady: false,
  view: null,               // null | landing | auth | dash | public | thread
  authFrom: "landing",
  publicId: null,
  publicStatus: "idle",     // idle | loading | ok | missing | error
  publicCard: null,
  publicCardId: null,
  myCard: null,
  myCardLoaded: false,
  editing: false,
  dashTab: "card",
  threads: [],
  threadsUnsub: null,
  thread: null,             // { id, ownerUid, visitorUid, cardId, ownerName, visitorName }
  threadFrom: "inbox",      // inbox | card
  threadUnsub: null,
  msgsUnsub: null,
  messages: [],
  threadReadAt: {},
  pendingAttachment: null,
  pendingIntent: null,      // { type:'message', card:{id,name} }
  pendingName: "",          // 가입 직후 displayName 반영 전까지 쓰는 이름
  sending: false,
  forceScroll: false
};
let editorPdf = null;
let publicLoadToken = 0;
let lastMark = 0;

/* ---------------------------------------------------------------------------
   Views
   --------------------------------------------------------------------------- */
const VIEW_IDS = { landing: "viewLanding", auth: "viewAuth", dash: "viewDash", public: "viewPublic", thread: "viewThread" };

function showView(name) {
  state.view = name;
  const boot = $("bootMsg");
  if (boot) boot.hidden = true;
  for (const [k, id] of Object.entries(VIEW_IDS)) {
    const el = $(id);
    if (el) el.hidden = k !== name;
  }
}

function updateHeader() {
  const host = $("headerActions");
  if (!host) return;
  clear(host);
  const u = state.user;
  if (u) {
    const name = (u.displayName || "").trim() || (u.email || "").split("@")[0] || "내 계정";
    const chip = h("button", { class: "who-chip", type: "button", title: "내 명함으로 가기", "aria-label": "내 명함으로 가기" },
      h("span", { class: "avatar", "aria-hidden": "true" }, initialOf(name)),
      h("span", { class: "who-chip-name" }, name.slice(0, 20)));
    chip.addEventListener("click", () => goHome());
    const out = h("button", { class: "btn btn--outline btn--sm", type: "button" }, "로그아웃");
    out.addEventListener("click", logout);
    host.append(chip, out);
  } else {
    const login = h("button", { class: "btn btn--outline btn--sm", type: "button" }, "로그인");
    login.addEventListener("click", () => showAuth({ lead: "명함을 만들고 관리하려면 로그인해 주세요." }));
    host.append(login);
  }
}

/* ---------------------------------------------------------------------------
   Routing
   --------------------------------------------------------------------------- */
function route() {
  if (state.publicId) { showView("public"); if (state.publicStatus !== "ok" || !state.publicCard) loadPublicCard(state.publicId); else renderPublicView(); return; }
  if (state.user) { showDash(); return; }
  showView("landing");
}

function goHome(opts) {
  opts = opts || {};
  state.publicId = null;
  state.publicStatus = "idle";
  state.publicCard = null;
  closeThreadStreams();
  state.thread = null;
  if (opts.tab) state.dashTab = opts.tab;
  if (opts.editing) { state.dashTab = "card"; state.editing = true; }
  try { history.pushState({}, "", BASE_URL); } catch { /* file: */ }
  route();
}

function goPublic(id) {
  state.publicId = id;
  state.publicStatus = "idle";
  state.publicCard = null;
  closeThreadStreams();
  state.thread = null;
  try { history.pushState({ id }, "", cardUrl(id)); } catch { /* file: */ }
  showView("public");
  loadPublicCard(id);
}

async function loadPublicCard(id) {
  const token = ++publicLoadToken;
  state.publicStatus = "loading";
  state.publicCard = null;
  state.publicCardId = null;
  renderPublicView();
  if (id === SAMPLE_ID) {
    state.publicCard = Object.assign({ id: SAMPLE_ID }, SAMPLE_CARD);
    state.publicStatus = "ok";
    if (token === publicLoadToken) renderPublicView();
    return;
  }
  try {
    let card = null, cardId = id;
    const snap = await getDoc(doc(db, "public_cards", id));
    if (snap.exists()) card = Object.assign({ id: snap.id }, snap.data());
    else {
      const q = await getDocs(query(collection(db, "public_cards"), where("slug", "==", id), limit(1)));
      if (!q.empty) { card = Object.assign({ id: q.docs[0].id }, q.docs[0].data()); cardId = q.docs[0].id; }
    }
    if (token !== publicLoadToken) return;
    if (card) { state.publicCard = card; state.publicCardId = cardId; state.publicStatus = "ok"; }
    else state.publicStatus = "missing";
    renderPublicView();
  } catch (err) {
    console.warn("load public card failed", err);
    if (token !== publicLoadToken) return;
    state.publicStatus = "error";
    renderPublicView();
  }
}

/* ---------------------------------------------------------------------------
   Public card view
   --------------------------------------------------------------------------- */
function renderPublicView() {
  if (state.view !== "public") return;
  const host = $("publicHost");
  const bar = $("publicBar");
  clear(host);
  clear(bar);

  bar.append(h("div", { class: "public-bar-left" },
    h("button", { class: "link-back", type: "button", onclick: () => goHome() }, "← KN Sound Cards")));

  if (state.publicStatus === "loading" || state.publicStatus === "idle") {
    host.append(h("p", { class: "boot-msg" }, "명함을 불러오는 중…"));
    return;
  }
  if (state.publicStatus === "missing" || state.publicStatus === "error") {
    host.append(h("div", { class: "missing-card" },
      h("h2", null, state.publicStatus === "missing" ? "명함을 찾을 수 없습니다" : "명함을 불러오지 못했습니다"),
      h("p", null, state.publicStatus === "missing"
        ? "주소가 바뀌었거나 삭제된 명함입니다. 주소를 다시 확인해 주세요."
        : "잠시 후 다시 시도해 주세요."),
      h("button", { class: "btn btn--brass", type: "button", onclick: () => goPublic(SAMPLE_ID) }, "샘플 명함 보기"),
      h("button", { class: "btn btn--ghost btn--wide", type: "button", style: "margin-top:10px", onclick: () => { if (state.user) goHome(); else showAuth({ lead: "내 명함을 만들려면 로그인해 주세요." }); } }, "내 명함 만들기")));
    return;
  }

  const card = state.publicCard;
  const isSample = card.sample === true;
  const isOwner = !isSample && !!state.user && card.id === state.user.uid;

  if (isOwner) {
    bar.append(h("button", { class: "btn btn--outline btn--sm", type: "button", onclick: () => goHome({ editing: true }) }, "명함 관리"));
  } else if (state.user) {
    bar.append(h("button", { class: "btn btn--outline btn--sm", type: "button", onclick: () => goHome({ tab: "inbox" }) }, "메시지함"));
  } else {
    bar.append(h("button", { class: "btn btn--outline btn--sm", type: "button", onclick: () => showAuth({ lead: "내 명함을 만들려면 로그인해 주세요." }) }, "내 명함 만들기"));
  }

  if (isSample) {
    host.append(h("p", { class: "stage-note" },
      h("strong", null, "김남균 단장님의 샘플 명함"), "입니다. 내 명함을 만들면 이 화면에서 방문자가 메시지와 파일을 보낼 수 있습니다."));
  } else if (isOwner) {
    host.append(h("p", { class: "stage-note stage-note--owner" },
      h("span", null, h("strong", null, "내 명함"), " · 이 주소를 문자·메일·공유로 보내면 방문자가 메시지와 파일을 보낼 수 있습니다."),
      h("button", { class: "btn btn--brass btn--sm", type: "button", onclick: () => goHome({ editing: true }) }, "명함 수정")));
  }

  const mode = isSample ? "sample" : (isOwner ? "owner" : "public");
  host.append(buildCard(card, mode, {
    onMessage: () => onMessageCta(card),
    onEdit: () => goHome({ editing: true }),
    onInbox: () => goHome({ tab: "inbox" }),
    onMake: () => { if (state.user) goHome(); else showAuth({ lead: "내 명함을 만들려면 로그인해 주세요." }); }
  }));
}

/* ---------------------------------------------------------------------------
   Business card renderer
   --------------------------------------------------------------------------- */
function buildCard(card, mode, opts) {
  opts = opts || {};
  const theme = THEMES.some(t => t.id === card.theme) ? card.theme : "burgundy";
  const root = h("article", { class: "bcard", "data-theme": theme, "aria-label": (card.name || "명함") + " 디지털 명함" });

  /* Name plate (band) */
  const bandTop = (card.bandTop || card.org || "KN Sound · Digital Card").trim();
  const bandMain = (card.nameEn || card.name || "").trim();
  const bandSub = (card.nameEn && card.name) ? card.name : "";
  root.append(h("header", { class: "bcard-band" },
    h("div", { class: "bcard-band-inner" },
      h("p", { class: "band-top" }, bandTop),
      h("span", { class: "band-rule", "aria-hidden": "true" }),
      h("p", { class: "band-main" }, h("span", { class: "foil" }, bandMain)),
      bandSub ? h("p", { class: "band-sub" }, bandSub) : null
    )
  ));

  const body = h("div", { class: "bcard-body" });
  body.append(h("p", { class: "bcard-eyebrow" }, "Digital Business Card"));
  body.append(h("h1", { class: "bcard-name" }, card.name || ""));
  if (card.nameEn) body.append(h("p", { class: "bcard-en" }, card.nameEn));
  if (card.title) body.append(h("p", { class: "bcard-title" }, card.title));
  if (card.roles) body.append(h("p", { class: "bcard-roles" }, card.roles));
  if (card.org) body.append(h("p", { class: "bcard-org" }, card.org));
  if (card.tagline) body.append(h("p", { class: "bcard-tagline" }, card.tagline));

  /* Actions */
  const actions = h("nav", { class: "bcard-actions", "aria-label": "연락하기" });
  const contacts = [];
  if (card.phone) {
    contacts.push(h("a", { class: "btn btn--brass", href: telHref(card.phone), "aria-label": "전화 걸기 " + card.phone }, icon("phone"), "전화"));
  }
  if (card.email) {
    contacts.push(h("a", { class: "btn btn--ghost", href: "mailto:" + card.email, "aria-label": "이메일 보내기 " + card.email }, icon("mail"), "이메일"));
  }
  if (contacts.length === 1) contacts[0].classList.add("btn--wide");
  contacts.forEach(c => actions.append(c));

  const saveBtn = h("button", { class: "btn btn--ghost btn--wide", type: "button" }, icon("contact"), "연락처에 저장");
  saveBtn.addEventListener("click", () => { downloadVcf(card); say("연락처 파일(.vcf)을 저장했습니다"); });
  const copyBtn = h("button", { class: "btn btn--ghost", type: "button" }, icon("link"), "링크 복사");
  copyBtn.addEventListener("click", () => copyText(cardPublicUrl(card), ok => say(ok ? "명함 링크를 복사했습니다" : "링크를 복사하지 못했습니다")));
  const qrBtn = h("button", { class: "btn btn--ghost", type: "button", "aria-haspopup": "dialog" }, icon("qr"), "QR 코드");
  qrBtn.addEventListener("click", () => openQr(card));
  actions.append(saveBtn, copyBtn, qrBtn);
  body.append(actions);

  /* Public materials: attached PDF + external links */
  const links = Array.isArray(card.links) ? card.links.filter(l => l && safeUrl(l.url)) : [];
  const pdf = (card.pdf && card.pdf.data) ? card.pdf : null;
  if (links.length || pdf) {
    const rows = h("div", { class: "brows" });
    if (pdf) {
      rows.append(h("a", { class: "brow", href: pdf.data, download: pdf.name || "attachment.pdf", title: "PDF 다운로드" },
        h("span", { class: "brow-main" },
          h("span", { class: "brow-title" }, "첨부 PDF · " + (pdf.name || "PDF")),
          h("span", { class: "brow-meta" }, "PDF · " + fmtBytes(pdf.size) + " · 다운로드")),
        h("span", { class: "brow-arrow", "aria-hidden": "true" }, "↓")));
    }
    links.forEach(l => {
      const url = safeUrl(l.url);
      rows.append(h("a", { class: "brow", href: url, target: "_blank", rel: "noopener noreferrer" },
        h("span", { class: "brow-main" },
          h("span", { class: "brow-title" }, l.label || hostOf(url)),
          h("span", { class: "brow-meta" }, hostOf(url))),
        h("span", { class: "brow-arrow", "aria-hidden": "true" }, "↗")));
    });
    body.append(h("section", { class: "bsec" },
      h("p", { class: "bsec-label" }, "공개 자료"),
      rows));
  }

  /* CV / portfolio summary */
  const cvLines = String(card.cvSummary || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (cvLines.length) {
    body.append(h("section", { class: "bsec" },
      h("p", { class: "bsec-label" }, "약력 · 포트폴리오"),
      h("ul", { class: "bbio" }, cvLines.map(line => h("li", null, line)))));
  }

  /* Message CTA / owner controls / sample note */
  if (mode === "owner") {
    body.append(h("div", { class: "bcard-msg bcard-msg--owner" },
      h("p", { class: "bmsg-title" }, "이 명함은 내 명함입니다"),
      h("p", null, "방문자는 이 화면에서 메시지와 파일을 보내실 수 있습니다. 내 명함 화면의 「보내기」로 주소를 전달해 보세요."),
      h("div", { class: "bcard-msg-actions" },
        h("button", { class: "btn btn--brass", type: "button", onclick: opts.onEdit || null }, "명함 수정"),
        h("button", { class: "btn btn--ghost", type: "button", onclick: opts.onInbox || null }, "메시지함"))));
  } else if (mode === "sample") {
    body.append(h("div", { class: "bcard-msg bcard-msg--sample" },
      h("p", { class: "bmsg-title" }, "예시 명함입니다"),
      h("p", null, "내 명함을 만들면 방문자가 이 화면에서 1:1 메시지와 파일을 보낼 수 있습니다."),
      h("button", { class: "btn btn--brass btn--wide", type: "button", onclick: opts.onMake || (() => showAuth()) }, "내 명함 만들기")));
  } else {
    body.append(h("div", { class: "bcard-msg" },
      h("p", { class: "bmsg-title" }, "메시지 · 파일 보내기"),
      h("p", null, "이 명함 주인에게 1:1 메시지와 사진·PDF(500KB 이하)를 바로 보낼 수 있습니다."),
      h("button", { class: "btn btn--brass btn--wide", type: "button", id: "cardMsgBtn", onclick: opts.onMessage || null }, "메시지 · 파일 보내기")));
  }

  body.append(h("footer", { class: "bcard-foot" },
    h("a", { href: BASE_URL }, BASE_URL.replace(/^https?:\/\//, "")),
    h("span", null, "© 2026 KN Sound")));

  root.append(body);
  return root;
}

/* ---------------------------------------------------------------------------
   Auth
   --------------------------------------------------------------------------- */
function setAuthTab(name) {
  document.querySelectorAll(".auth-tab").forEach(btn => {
    const active = btn.dataset.authtab === name;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  $("loginForm").hidden = name !== "login";
  $("signupForm").hidden = name !== "signup";
  showAuthMsg("");
}

function showAuthMsg(text, ok) {
  const el = $("authMsg");
  if (!el) return;
  el.hidden = !text;
  el.textContent = text || "";
  el.classList.toggle("is-ok", !!ok);
}

function showAuth(opts) {
  opts = opts || {};
  if (state.view && state.view !== "auth") state.authFrom = state.view;
  showView("auth");
  $("authLead").textContent = opts.lead || "명함을 만들고 관리하려면 로그인해 주세요.";
  setAuthTab(opts.tab || "login");
  window.scrollTo({ top: 0 });
}

function authBack() {
  state.pendingIntent = null;
  if (state.authFrom === "public" && state.publicId) { state.view = "public"; showView("public"); renderPublicView(); }
  else route();
}

async function handleLogin(e) {
  e.preventDefault();
  showAuthMsg("");
  const email = $("liEmail").value.trim();
  const password = $("liPassword").value;
  if (!email || !password) { showAuthMsg("이메일과 비밀번호를 입력해 주세요."); return; }
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    showAuthMsg(authErrorText(err));
  }
}

async function handleSignup(e) {
  e.preventDefault();
  showAuthMsg("");
  const name = $("suName").value.trim();
  const email = $("suEmail").value.trim();
  const password = $("suPassword").value;
  if (!name) { showAuthMsg("이름을 입력해 주세요."); return; }
  if (!isEmail(email)) { showAuthMsg("이메일 형식을 확인해 주세요."); return; }
  if (password.length < 6) { showAuthMsg("비밀번호는 6자 이상이어야 합니다."); return; }
  try {
    state.pendingName = name;
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    try { await updateProfile(cred.user, { displayName: name }); } catch { /* optional */ }
    state.pendingName = "";
    if (auth.currentUser) { state.user = auth.currentUser; updateHeader(); }
  } catch (err) {
    state.pendingName = "";
    showAuthMsg(authErrorText(err));
  }
}

async function handleGoogle() {
  showAuthMsg("");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  // GitHub Pages의 authDomain(firebaseapp.com)은 앱 도메인과 달라 redirect 는 최신 브라우저의
  // 3rd-party storage 차단 때문에 실패한다. popup 우선, 막힌 경우에만 redirect.
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = err && err.code;
    if (code === "auth/cancelled-popup-request" || code === "auth/popup-closed-by-user" || code === "auth/user-cancelled") return;
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      try { await signInWithRedirect(auth, provider); }
      catch (e2) { showAuthMsg(authErrorText(e2)); }
      return;
    }
    showAuthMsg(authErrorText(err));
  }
}

async function handleReset() {
  showAuthMsg("");
  const email = $("liEmail").value.trim();
  if (!email) { showAuthMsg("비밀번호를 재설정할 이메일을 위 칸에 먼저 입력해 주세요."); return; }
  try {
    await sendPasswordResetEmail(auth, email);
    showAuthMsg("비밀번호 재설정 메일을 " + email + " 로 보냈습니다. 메일함을 확인해 주세요.", true);
  } catch (err) {
    showAuthMsg(authErrorText(err));
  }
}

async function logout() {
  try { await signOut(auth); } catch { /* ignore */ }
  state.user = null;
  updateHeader();
  if (state.view === "public") { renderPublicView(); return; }
  if (state.view === "dash" || state.view === "thread" || state.view === "auth") route();
}

/* ---------------------------------------------------------------------------
   Auth state
   --------------------------------------------------------------------------- */
function myDisplayName() {
  const u = state.user;
  if (!u) return "방문자";
  const n = (u.displayName || state.pendingName || "").trim();
  if (n) return n.slice(0, 40);
  const e = String(u.email || "").split("@")[0];
  return (e || "사용자").slice(0, 40);
}

async function handleAuthUser(user) {
  const prev = state.user;
  state.user = user;
  state.authReady = true;
  updateHeader();

  if (!user) {
    state.myCard = null;
    state.myCardLoaded = false;
    state.editing = false;
    state.threads = [];
    state.thread = null;
    state.messages = [];
    state.pendingAttachment = null;
    stopThreadsListener();
    closeThreadStreams();
    if (state.view === "public") { renderPublicView(); return; }
    if (state.view === "dash" || state.view === "thread" || state.view === "auth") route();
    if (state.view === null && !state.publicId) route();
    return;
  }

  const isNew = !prev || prev.uid !== user.uid;
  if (isNew) {
    state.myCard = null;
    state.myCardLoaded = false;
    state.editing = false;
    state.dashTab = "card";
    startThreadsListener();
    loadMyCard(user.uid);
  }

  const intent = state.pendingIntent;
  state.pendingIntent = null;
  if (intent && intent.type === "message" && intent.card) {
    await openThreadWithOwner(intent.card.id, intent.card);
    return;
  }

  if (state.view === "public") { renderPublicView(); return; }
  if (state.view === "thread") { return; }
  if (state.view !== "dash") { route(); return; }
  updateDashWho();
}

async function loadMyCard(uid) {
  let card = null;
  try {
    const snap = await getDoc(doc(db, "public_cards", uid));
    if (snap.exists()) card = Object.assign({ id: snap.id }, snap.data());
  } catch (err) {
    console.warn("loadMyCard failed", err);
  }
  if (state.user && state.user.uid === uid) {
    state.myCard = card;
    state.myCardLoaded = true;
    if (state.view === "dash" && state.dashTab === "card") renderDashCard();
  }
}

/* ---------------------------------------------------------------------------
   Dashboard
   --------------------------------------------------------------------------- */
function showDash() {
  showView("dash");
  updateDashWho();
  setDashTab(state.dashTab || "card");
}

function updateDashWho() {
  const u = state.user;
  if (!u) return;
  const name = (u.displayName || "").trim() || myDisplayName();
  $("dashName").textContent = name;
  $("dashEmail").textContent = u.email || "";
  $("dashAvatar").textContent = initialOf(name);
  updateHeader();
}

function setDashTab(tab) {
  state.dashTab = tab;
  document.querySelectorAll(".dash-tab").forEach(btn => {
    const on = btn.dataset.dashtab === tab;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  $("dashCardPanel").hidden = tab !== "card";
  $("dashInboxPanel").hidden = tab !== "inbox";
  if (tab === "card") renderDashCard();
  else renderInbox();
}

function renderDashCard() {
  const host = $("dashCardPanel");
  if (!host) return;
  clear(host);
  if (!state.user) return;
  if (!state.myCardLoaded) { host.append(h("p", { class: "boot-msg" }, "명함을 불러오는 중…")); return; }
  if (!state.myCard || state.editing) { renderEditor(host); return; }

  const card = state.myCard;
  host.append(h("div", { class: "dp-head" },
    h("div", null,
      h("h2", { class: "dp-title" }, "내 명함"),
      h("p", { class: "dp-sub" }, "문자·메일·공유로 바로 보내거나, 아래 공개 주소를 전달하세요.")),
    h("div", { class: "dp-actions" },
      h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => goPublic(publicIdOf(card)) }, "공개 페이지 보기"),
      h("button", { class: "btn btn--brass btn--sm", type: "button", onclick: () => { state.editing = true; renderDashCard(); window.scrollTo({ top: 0, behavior: "smooth" }); } }, "명함 수정"))));

  const grid = h("div", { class: "dash-grid" });
  grid.append(buildSharePanel(card));
  grid.append(buildCard(card, "owner", {
    onEdit: () => { state.editing = true; renderDashCard(); window.scrollTo({ top: 0, behavior: "smooth" }); },
    onInbox: () => setDashTab("inbox")
  }));
  host.append(grid);
}

/* ---------- Share panel (문자 · 메일 · 공유 · vCard · QR) ---------- */
function buildSharePanel(card) {
  const url = cardPublicUrl(card);
  const panel = h("section", { class: "share-panel", "aria-label": "명함 바로 보내기" });
  panel.append(h("p", { class: "panel-label" }, "명함 바로 보내기"));

  const copyBtn = h("button", { class: "btn btn--outline btn--sm", type: "button" }, "복사");
  copyBtn.addEventListener("click", () => copyText(url, ok => say(ok ? "명함 링크를 복사했습니다" : "링크를 복사하지 못했습니다")));
  panel.append(h("div", { class: "share-url-row" }, h("code", { class: "share-url" }, url), copyBtn));

  const toInput = h("input", { type: "text", placeholder: "전화번호 또는 이메일", "aria-label": "받는 분 전화번호 또는 이메일", autocomplete: "off", inputmode: "email" });
  const nameInput = h("input", { type: "text", placeholder: "받는 분 성함 (선택)", "aria-label": "받는 분 성함 (선택)", maxlength: "30", autocomplete: "off" });
  panel.append(h("div", { class: "share-fields" }, toInput, nameInput));

  const smsA = h("a", { class: "btn btn--brass is-off", href: "#", role: "button" }, "문자");
  const mailA = h("a", { class: "btn btn--ghost is-off", href: "#", role: "button" }, "메일");
  const shareB = h("button", { class: "btn btn--ghost", type: "button" }, "공유");

  function kind() {
    const v = toInput.value.trim();
    if (!v) return { kind: "none" };
    if (v.includes("@")) return isEmail(v) ? { kind: "email", value: v } : { kind: "bad" };
    return isPhone(v) ? { kind: "phone", value: v } : { kind: "bad" };
  }
  function greeting(withUrl) {
    const n = nameInput.value.trim().replace(/님$/, "");
    const who = card.name || "KN Sound";
    const lines = [(n ? n + "님, 안녕하세요." : "안녕하세요."), who + "입니다. 디지털 명함을 보내드립니다."];
    if (withUrl) lines.push(url);
    return lines.join("\n");
  }
  function syncShare() {
    const k = kind();
    if (k.kind === "phone") {
      const body = greeting(true) + (card.org ? "\n" + card.org : "");
      smsA.setAttribute("href", "sms:" + smsNumber(k.value) + "?&body=" + encodeURIComponent(body));
      smsA.classList.remove("is-off");
    } else {
      smsA.setAttribute("href", "#");
      smsA.classList.add("is-off");
    }
    if (k.kind === "email") {
      const subject = (card.name || "") + " 디지털 명함" + (card.org ? " · " + card.org : "");
      let body = greeting(true) + "\n";
      if (card.phone) body += "\n전화: " + card.phone;
      if (card.email) body += "\n이메일: " + card.email;
      if (card.tagline) body += "\n" + card.tagline;
      mailA.setAttribute("href", "mailto:" + k.value + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body));
      mailA.classList.remove("is-off");
    } else {
      mailA.setAttribute("href", "#");
      mailA.classList.add("is-off");
    }
  }
  [toInput, nameInput].forEach(el => el.addEventListener("input", syncShare));
  smsA.addEventListener("click", e => { if (smsA.classList.contains("is-off")) { e.preventDefault(); say("전화번호를 입력해 주세요. (숫자 9~13자리)"); } });
  mailA.addEventListener("click", e => { if (mailA.classList.contains("is-off")) { e.preventDefault(); say("이메일 주소를 입력해 주세요."); } });
  shareB.addEventListener("click", async () => {
    const text = greeting(false) + (card.org ? "\n" + card.org : "");
    if (navigator.share) {
      try { await navigator.share({ title: (card.name || "") + " 디지털 명함", text, url }); return; }
      catch (err) { if (err && err.name === "AbortError") return; }
    }
    copyText(greeting(true), ok => say(ok ? "공유 문구와 링크를 복사했습니다" : "공유하지 못했습니다"));
  });
  syncShare();

  const vcfBtn = h("button", { class: "btn btn--ghost", type: "button" }, "연락처 저장 (.vcf)");
  vcfBtn.addEventListener("click", () => { downloadVcf(card); say("연락처 파일(.vcf)을 저장했습니다"); });
  const qrBtn = h("button", { class: "btn btn--ghost", type: "button" }, "QR 코드");
  qrBtn.addEventListener("click", () => openQr(card));

  panel.append(h("div", { class: "share-btns" }, smsA, mailA, shareB));
  panel.append(h("div", { class: "share-tools" }, vcfBtn, qrBtn));
  panel.append(h("p", { class: "share-foot" }, "입력한 전화번호·이메일은 저장되지 않습니다. 공유하기는 카카오톡·문자 등 기기의 앱으로 전달합니다."));
  return panel;
}

/* ---------------------------------------------------------------------------
   Card editor
   --------------------------------------------------------------------------- */
function edError(text) {
  const m = $("edMsg");
  if (!m) return;
  m.className = "ed-msg";
  m.textContent = text;
  m.hidden = false;
  try { m.scrollIntoView({ block: "center", behavior: "smooth" }); } catch { /* ignore */ }
}

function inputField(labelText, inputEl, hint, required) {
  return h("div", { class: "field" },
    h("label", { for: inputEl.id }, labelText, required ? " *" : ""),
    inputEl,
    hint ? h("p", { class: "field-hint" }, hint) : null);
}

function makeLinkRow(label, url) {
  const lab = h("input", { type: "text", class: "lr-label", maxlength: "60", placeholder: "표시 이름 (예: 유튜브 채널)", "aria-label": "링크 표시 이름", value: label || "" });
  const u = h("input", { type: "url", class: "lr-url", maxlength: "500", placeholder: "https://…", "aria-label": "링크 주소", inputmode: "url", value: url || "" });
  const rm = h("button", { type: "button", class: "icon-remove", "aria-label": "이 링크 삭제" }, "×");
  const row = h("div", { class: "link-row" }, h("div", { class: "link-row-fields" }, lab, u), rm);
  rm.addEventListener("click", () => row.remove());
  return row;
}

function renderEditor(host) {
  const card = state.myCard || {};
  const me = state.user;
  const isNew = !state.myCard;
  editorPdf = (card.pdf && card.pdf.data) ? { name: card.pdf.name, size: card.pdf.size, data: card.pdf.data } : null;

  host.append(h("div", { class: "dp-head" },
    h("div", null,
      h("h2", { class: "dp-title" }, isNew ? "내 명함 만들기" : "명함 수정"),
      h("p", { class: "dp-sub" }, isNew
        ? "기본 정보를 입력하고 「명함 만들기」를 누르면 고유 주소가 발급됩니다."
        : "내용을 고치고 저장하면 공개 명함에 바로 반영됩니다.")),
    !isNew ? h("div", { class: "dp-actions" },
      h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { state.editing = false; renderDashCard(); } }, "취소")) : null));

  const form = h("form", { class: "editor", id: "cardForm", novalidate: true });

  /* 1. 기본 정보 */
  const sec1 = h("section", { class: "ed-section" },
    h("p", { class: "ed-title" }, "기본 정보"),
    h("div", { class: "ed-grid ed-grid--2" },
      inputField("이름 (국문)", h("input", { id: "cfName", type: "text", maxlength: "30", placeholder: "홍길동", value: card.name || me.displayName || "", autocomplete: "name" }), "", true),
      inputField("영문 이름", h("input", { id: "cfNameEn", type: "text", maxlength: "60", placeholder: "Gildong Hong", value: card.nameEn || "" })),
      inputField("직함", h("input", { id: "cfTitle", type: "text", maxlength: "60", placeholder: "대표 · 지휘자 · 연주자", value: card.title || "" })),
      inputField("파트 · 악기 / 전문 분야", h("input", { id: "cfRoles", type: "text", maxlength: "100", placeholder: "작곡 · 편곡 · 테너 색소폰", value: card.roles || "" })),
      inputField("소속", h("input", { id: "cfOrg", type: "text", maxlength: "100", placeholder: "○○ 밴드 단장 · ○○ 대표", value: card.org || "" })),
      inputField("전화번호", h("input", { id: "cfPhone", type: "tel", maxlength: "30", placeholder: "010-1234-5678", value: card.phone || "", autocomplete: "tel" })),
      inputField("이메일", h("input", { id: "cfEmail", type: "email", maxlength: "120", placeholder: "you@example.com", value: card.email || me.email || "", autocomplete: "email" })),
      inputField("한 줄 소개", h("textarea", { id: "cfTagline", maxlength: "200", rows: "2", placeholder: "나를 한 문장으로 소개해 주세요." }))));
  sec1.querySelector("#cfTagline").value = card.tagline || "";
  form.append(sec1);

  /* 2. 명함 테마 */
  const themeId = THEMES.some(t => t.id === card.theme) ? card.theme : "burgundy";
  const themePicker = h("div", { class: "theme-picker", role: "radiogroup", "aria-label": "명함 테마" });
  THEMES.forEach(t => {
    const radio = h("input", { type: "radio", name: "cfTheme", value: t.id });
    radio.checked = t.id === themeId;
    const opt = h("label", { class: "theme-opt" + (t.id === themeId ? " is-selected" : "") },
      radio,
      h("span", { class: "theme-swatch theme-swatch--" + t.id, "aria-hidden": "true" }, h("i", { class: "sw-band" }), h("i", { class: "sw-body" })),
      h("span", null, h("span", { class: "theme-name" }, t.name), h("span", { class: "theme-desc" }, t.desc)));
    radio.addEventListener("change", () => {
      themePicker.querySelectorAll(".theme-opt").forEach(o => o.classList.remove("is-selected"));
      opt.classList.add("is-selected");
    });
    themePicker.append(opt);
  });
  form.append(h("section", { class: "ed-section" },
    h("p", { class: "ed-title" }, "명함 테마"),
    themePicker));

  /* 3. CV · 포트폴리오 */
  const cvField = h("div", { class: "field" },
    h("label", { for: "cfCv" }, "주요 이력 · 작품 요약"),
    h("textarea", { id: "cfCv", maxlength: "4000", rows: "5", placeholder: "한 줄에 하나씩 적으면 명함에 목록으로 보입니다.\n예) 2020~ ○○ 밴드 음악감독\n예) ○○ 앨범 작곡 · 편곡" }),
    h("p", { class: "field-hint" }, "한 줄에 하나씩 적으면 명함의 「약력 · 포트폴리오」에 목록으로 표시됩니다."));
  cvField.querySelector("#cfCv").value = card.cvSummary || "";

  const linkRows = h("div", { class: "link-rows", id: "linkRows" });
  const links0 = Array.isArray(card.links) && card.links.length ? card.links : [{ label: "", url: "" }];
  links0.slice(0, LINKS_MAX).forEach(l => linkRows.append(makeLinkRow(l.label, l.url)));
  const addLinkBtn = h("button", { class: "btn btn--ghost btn--sm add-link-btn", type: "button" }, "＋ 링크 추가");
  addLinkBtn.addEventListener("click", () => {
    if (linkRows.querySelectorAll(".link-row").length >= LINKS_MAX) { say("링크는 최대 " + LINKS_MAX + "개까지 추가할 수 있습니다"); return; }
    const row = makeLinkRow("", "");
    linkRows.append(row);
    row.querySelector(".lr-label").focus();
  });

  const pdfPick = h("input", { id: "cfPdf", type: "file", accept: ".pdf,application/pdf" });
  pdfPick.addEventListener("change", onPdfPick);
  const pdfStatus = h("div", { id: "pdfStatus" });
  const pdfBox = h("div", { class: "pdf-box" }, pdfStatus,
    h("div", { class: "pdf-box-top" },
      h("label", { class: "btn btn--ghost btn--sm pdf-pick", for: "cfPdf" }, "PDF 선택 (500KB 이하)"), pdfPick),
    h("p", { class: "field-hint" }, "500KB 이하의 PDF는 명함에 직접 첨부되어 버튼 하나로 다운로드됩니다. 더 큰 PDF·문서는 Google 드라이브·원드라이브에 올리고 위 「외부 링크」에 주소를 넣어 주세요."));
  function paintPdfStatus() {
    clear(pdfStatus);
    if (editorPdf) {
      const rm = h("button", { class: "link-btn", type: "button" }, "삭제");
      rm.addEventListener("click", () => { editorPdf = null; const inp = $("cfPdf"); if (inp) inp.value = ""; paintPdfStatus(); });
      pdfStatus.append(h("div", { class: "pdf-file" }, h("b", null, editorPdf.name), h("span", null, "PDF · " + fmtBytes(editorPdf.size)), rm));
    } else {
      pdfStatus.append(h("p", { class: "field-hint" }, "첨부된 PDF가 없습니다."));
    }
  }
  paintPdfStatus();

  form.append(h("section", { class: "ed-section" },
    h("p", { class: "ed-title" }, "CV · 포트폴리오", h("span", null, "약력 요약 · 외부 링크 · PDF 첨부")),
    h("div", { class: "ed-grid" },
      cvField,
      h("div", { class: "field" },
        h("span", { class: "field-label" }, "외부 링크", h("em", null, "PDF · 유튜브 · 인스타그램 · 블로그")),
        linkRows,
        addLinkBtn),
      h("div", { class: "field" },
        h("span", { class: "field-label" }, "소용량 PDF 첨부", h("em", null, "선택 · 500KB 이하")),
        pdfBox))));

  /* 4. 주소 별칭 */
  const slugInput = h("input", { id: "cfSlug", type: "text", maxlength: "30", placeholder: "예: narmgyun", value: card.slug || "", autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
  const slugCode = h("code", null, cardUrl(card.slug || me.uid));
  function syncSlug() {
    let v = slugInput.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (v !== slugInput.value) slugInput.value = v;
    slugCode.textContent = cardUrl(v || me.uid);
  }
  slugInput.addEventListener("input", syncSlug);
  form.append(h("section", { class: "ed-section" },
    h("p", { class: "ed-title" }, "주소 별칭", h("span", null, "선택")),
    h("div", { class: "ed-grid" },
      h("div", { class: "field" },
        h("label", { for: "cfSlug" }, "주소 별칭 (선택)"),
        slugInput,
        h("p", { class: "field-hint" }, "영문 소문자·숫자·하이픈 3~30자. 비워 두면 내 계정 ID로 된 기본 주소를 씁니다.")),
      h("p", { class: "slug-preview" }, "공개 주소: ", slugCode))));

  /* Actions */
  const msg = h("p", { class: "ed-msg", id: "edMsg", role: "alert", hidden: true });
  const saveBtn = h("button", { class: "btn btn--brass", type: "submit", id: "cardSaveBtn" }, isNew ? "명함 만들기" : "저장");
  const actions = h("div", { class: "ed-actions" }, saveBtn);
  if (!isNew) {
    const cancel = h("button", { class: "btn btn--ghost", type: "button" }, "취소");
    cancel.addEventListener("click", () => { state.editing = false; renderDashCard(); });
    actions.append(cancel);
  }
  form.append(actions, msg);
  form.addEventListener("submit", onCardSubmit);

  host.append(form);
}

function onPdfPick(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const m = $("edMsg"); if (m) m.hidden = true;
  if (!/\.pdf$/i.test(file.name)) { edError("PDF 파일만 첨부할 수 있습니다."); e.target.value = ""; return; }
  if (file.size > PDF_MAX_BYTES) {
    edError("500KB를 넘는 PDF는 직접 첨부할 수 없습니다. Google 드라이브·원드라이브에 올린 뒤 「외부 링크」에 주소를 넣어 주세요.");
    e.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    if (dataUrl.length > ATTACH_MAX_CHARS) { edError("파일이 너무 커서 첨부할 수 없습니다. 외부 링크로 연결해 주세요."); e.target.value = ""; return; }
    editorPdf = { name: baseName(file.name), size: file.size, data: dataUrl };
    const inp = $("cfPdf"); if (inp) inp.value = "";
    const status = $("pdfStatus");
    if (status) {
      clear(status);
      const rm = h("button", { class: "link-btn", type: "button" }, "삭제");
      rm.addEventListener("click", () => { editorPdf = null; const s = $("pdfStatus"); if (s) { clear(s); s.append(h("p", { class: "field-hint" }, "첨부된 PDF가 없습니다.")); } });
      status.append(h("div", { class: "pdf-file" }, h("b", null, editorPdf.name), h("span", null, "PDF · " + fmtBytes(editorPdf.size)), rm));
    }
    say("PDF를 첨부했습니다 (" + fmtBytes(file.size) + ")");
  };
  reader.onerror = () => { edError("파일을 읽지 못했습니다."); e.target.value = ""; };
  reader.readAsDataURL(file);
}

async function onCardSubmit(e) {
  e.preventDefault();
  const msg = $("edMsg"); if (msg) msg.hidden = true;
  const me = state.user;
  if (!me) return;

  const name = $("cfName").value.trim();
  const nameEn = $("cfNameEn").value.trim();
  const title = $("cfTitle").value.trim();
  const roles = $("cfRoles").value.trim();
  const org = $("cfOrg").value.trim();
  const phone = $("cfPhone").value.trim();
  const email = $("cfEmail").value.trim();
  const tagline = $("cfTagline").value.trim();
  const cvSummary = $("cfCv").value.trim();
  const slug = $("cfSlug").value.trim().toLowerCase();
  const themeEl = document.querySelector('input[name="cfTheme"]:checked');
  const theme = themeEl ? themeEl.value : "burgundy";

  if (!name) return edError("이름을 입력해 주세요.");
  if (phone && !isPhone(phone)) return edError("전화번호 형식을 확인해 주세요. (예: 010-1234-5678)");
  if (email && !isEmail(email)) return edError("이메일 형식을 확인해 주세요.");
  if (slug && !/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(slug)) return edError("주소 별칭은 영문 소문자·숫자·하이픈으로 3~30자로 입력해 주세요. (하이픈으로 시작하거나 끝날 수 없습니다)");
  if (slug === SAMPLE_ID) return edError("「sample」은 예시 명함 주소로 사용할 수 없습니다. 다른 별칭을 입력해 주세요.");

  const links = [];
  let badUrl = false;
  document.querySelectorAll("#linkRows .link-row").forEach(row => {
    const l = row.querySelector(".lr-label").value.trim();
    const u = row.querySelector(".lr-url").value.trim();
    if (!l && !u) return;
    const su = safeUrl(u);
    if (!su) { badUrl = true; row.querySelector(".lr-url").classList.add("is-bad"); return; }
    links.push({ label: (l || hostOf(su)).slice(0, 60), url: su.slice(0, 500) });
  });
  if (badUrl) return edError("외부 링크 주소는 http:// 또는 https:// 로 시작하는 올바른 주소를 입력해 주세요.");
  if (links.length > LINKS_MAX) return edError("외부 링크는 최대 " + LINKS_MAX + "개까지 넣을 수 있습니다.");

  if (slug) {
    try {
      const q = await getDocs(query(collection(db, "public_cards"), where("slug", "==", slug), limit(1)));
      if (q.docs.some(d => d.id !== me.uid)) return edError("이미 사용 중인 주소 별칭입니다. 다른 별칭을 입력해 주세요.");
    } catch (err) { console.warn("slug check failed", err); }
  }

  const isNew = !state.myCard;
  const data = {
    name: name.slice(0, 30),
    nameEn: nameEn.slice(0, 60),
    title: title.slice(0, 60),
    roles: roles.slice(0, 100),
    org: org.slice(0, 100),
    phone: phone.slice(0, 30),
    email: email.slice(0, 120),
    tagline: tagline.slice(0, 200),
    theme,
    cvSummary: cvSummary.slice(0, 4000),
    links,
    createdAt: (state.myCard && state.myCard.createdAt) ? state.myCard.createdAt : serverTimestamp(),
    updatedMs: Date.now(),
    updatedAt: serverTimestamp()
  };
  if (slug) data.slug = slug;
  if (editorPdf) data.pdf = { name: editorPdf.name.slice(0, 120), size: editorPdf.size, data: editorPdf.data };

  const saveBtn = $("cardSaveBtn");
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "저장 중…"; }
  try {
    await setDoc(doc(db, "public_cards", me.uid), data);
    state.myCard = Object.assign({ id: me.uid }, data);
    state.myCardLoaded = true;
    state.editing = false;
    renderDashCard();
    say(isNew ? "명함이 만들어졌습니다" : "명함이 저장되었습니다");
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    console.error("save card failed", err);
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = isNew ? "명함 만들기" : "저장"; }
    edError("저장하지 못했습니다. " + (err && err.code === "permission-denied"
      ? "입력 내용의 크기나 형식을 확인해 주세요."
      : "잠시 후 다시 시도해 주세요."));
  }
}

/* ---------------------------------------------------------------------------
   Inbox (threads list)
   --------------------------------------------------------------------------- */
function startThreadsListener() {
  stopThreadsListener();
  const me = state.user;
  if (!me) return;
  const col = collection(db, "card_threads");
  const ownerMap = new Map(), visitorMap = new Map();
  const unsubs = [];
  const emit = () => {
    const merged = new Map([...visitorMap, ...ownerMap]);
    state.threads = Array.from(merged.values()).sort((a, b) => (b.updatedMs || 0) - (a.updatedMs || 0));
    renderInbox();
    updateInboxDot();
  };
  const listen = (field, map) => onSnapshot(query(col, where(field, "==", me.uid)), snap => {
    map.clear();
    snap.docs.forEach(d => map.set(d.id, Object.assign({ id: d.id }, d.data())));
    emit();
  }, err => { console.warn("threads listener (" + field + ")", err); });
  unsubs.push(listen("ownerUid", ownerMap));
  unsubs.push(listen("visitorUid", visitorMap));
  state.threadsUnsub = () => unsubs.forEach(u => { try { u(); } catch { /* ignore */ } });
}

function stopThreadsListener() {
  if (state.threadsUnsub) { try { state.threadsUnsub(); } catch { /* ignore */ } state.threadsUnsub = null; }
}

function updateInboxDot() {
  const dot = $("inboxDot");
  if (!dot) return;
  const me = state.user;
  const any = !!me && (state.threads || []).some(t =>
    t.lastSender && t.lastSender !== me.uid && (t.readAt?.[me.uid] || 0) < (t.updatedMs || 0));
  dot.hidden = !any;
}

function renderInbox() {
  const host = $("dashInboxPanel");
  if (!host) return;
  clear(host);
  const me = state.user;
  if (!me) return;

  host.append(h("div", { class: "dp-head" },
    h("div", null,
      h("h2", { class: "dp-title" }, "메시지함"),
      h("p", { class: "dp-sub" }, "내 명함을 보고 찾아온 방문자와의 1:1 대화입니다. 실시간으로 도착합니다."))));

  const threads = state.threads || [];
  if (!threads.length) {
    host.append(h("div", { class: "inbox-empty" },
      "아직 받은 메시지가 없습니다.", h("br"),
      "「내 명함」 탭에서 명함 주소를 문자·메일·공유로 보내면, 방문자가 「메시지 · 파일 보내기」로 대화를 시작합니다."));
    return;
  }

  const list = h("div", { class: "inbox-list" });
  threads.forEach(t => {
    const iAmOwner = t.ownerUid === me.uid;
    const otherName = iAmOwner ? (t.visitorName || "방문자") : (t.ownerName || "명함 주인");
    const unread = !!t.lastSender && t.lastSender !== me.uid && (t.readAt?.[me.uid] || 0) < (t.updatedMs || 0);
    const preview = t.lastText
      ? (t.lastSender === me.uid ? "나: " : "") + t.lastText
      : "아직 메시지가 없습니다";
    const row = h("button", { class: "thread-row" + (unread ? " is-unread" : ""), type: "button" },
      h("span", { class: "avatar", "aria-hidden": "true" }, initialOf(otherName)),
      h("span", { class: "thread-main" },
        h("span", { class: "thread-line" },
          h("span", { class: "thread-name" }, otherName),
          h("span", { class: "thread-time" }, timeLabel(t.updatedMs))),
        h("span", { class: "thread-preview" }, preview)),
      unread ? h("span", { class: "unread-dot", "aria-label": "읽지 않음" }) : null);
    row.addEventListener("click", () => {
      state.thread = { id: t.id, ownerUid: t.ownerUid, visitorUid: t.visitorUid, cardId: t.cardId, ownerName: t.ownerName, visitorName: t.visitorName };
      state.threadFrom = "inbox";
      showThreadView();
    });
    list.append(row);
  });
  host.append(list);
}

/* ---------------------------------------------------------------------------
   Thread (1:1 messenger)
   --------------------------------------------------------------------------- */
function threadIdFor(a, b) { return [a, b].sort().join("__"); }

function onMessageCta(card) {
  if (!card || card.sample) return;
  if (state.user && state.user.uid === card.id) return;
  if (!state.user) {
    state.pendingIntent = { type: "message", card: { id: card.id, name: card.name || "명함 주인" } };
    showAuth({ lead: card.name + " 님에게 메시지를 보내려면 로그인해 주세요. 로그인하면 바로 대화를 시작합니다." });
    return;
  }
  openThreadWithOwner(card.id, card);
}

async function openThreadWithOwner(ownerUid, card) {
  const me = state.user;
  if (!me) return;
  const tid = threadIdFor(me.uid, ownerUid);
  const ref = doc(db, "card_threads", tid);
  const now = Date.now();
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        participants: [me.uid, ownerUid],
        ownerUid,
        visitorUid: me.uid,
        cardId: ownerUid,
        ownerName: (card && card.name) || "명함 주인",
        visitorName: myDisplayName(),
        lastText: "",
        lastType: "text",
        lastSender: "",
        updatedMs: now,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        readAt: { [me.uid]: now }
      });
    }
  } catch (err) {
    console.error("open thread failed", err);
    say("대화를 열지 못했습니다. 잠시 후 다시 시도해 주세요.");
    return;
  }
  state.thread = { id: tid, ownerUid, visitorUid: me.uid, cardId: ownerUid, ownerName: (card && card.name) || "명함 주인", visitorName: myDisplayName() };
  state.threadFrom = "card";
  showThreadView();
}

function closeThreadStreams() {
  if (state.threadUnsub) { try { state.threadUnsub(); } catch { /* ignore */ } state.threadUnsub = null; }
  if (state.msgsUnsub) { try { state.msgsUnsub(); } catch { /* ignore */ } state.msgsUnsub = null; }
  state.messages = [];
  state.threadReadAt = {};
  state.pendingAttachment = null;
  lastMark = 0;
  const chip = $("attachChip");
  if (chip) chip.hidden = true;
}

function showThreadView() {
  const t = state.thread;
  const me = state.user;
  if (!t || !me) return;
  showView("thread");
  window.scrollTo({ top: 0 });

  $("threadBack").textContent = state.threadFrom === "card" ? "← 명함으로" : "← 메시지함";
  const iAmOwner = me.uid === t.ownerUid;
  const otherName = iAmOwner ? (t.visitorName || "방문자") : (t.ownerName || "명함 주인");
  const peer = $("threadPeer");
  clear(peer);
  peer.append(
    h("span", { class: "avatar peer-avatar", "aria-hidden": "true" }, initialOf(otherName)),
    h("div", { class: "peer-text" },
      h("p", { class: "peer-name" }, otherName),
      h("p", { class: "peer-sub" }, iAmOwner ? "명함을 보고 찾아온 방문자" : "명함 주인")));
  if (!iAmOwner && t.cardId) {
    peer.append(h("button", {
      class: "btn btn--outline btn--sm peer-card-btn", type: "button",
      onclick: () => { const cid = state.publicId || t.cardId; closeThreadStreams(); state.thread = null; goPublic(cid); }
    }, "명함 보기"));
  }

  $("composerNote").hidden = true;
  $("msgText").value = "";
  autoGrow($("msgText"));
  $("msgList") && clear($("msgList"));
  $("threadEmpty").hidden = true;
  const chip = $("attachChip"); if (chip) chip.hidden = true;
  state.forceScroll = true;
  subscribeThread(t.id);
}

function subscribeThread(tid) {
  closeThreadStreams();
  const me = state.user;
  const tref = doc(db, "card_threads", tid);
  state.threadUnsub = onSnapshot(tref, snap => {
    if (!snap.exists()) return;
    const d = snap.data();
    state.threadReadAt = d.readAt || {};
    if (state.thread) {
      state.thread = Object.assign({}, state.thread, {
        ownerUid: d.ownerUid, visitorUid: d.visitorUid, cardId: d.cardId,
        ownerName: d.ownerName, visitorName: d.visitorName
      });
    }
  }, err => { console.warn("thread snapshot", err); });

  const q = query(collection(db, "card_threads", tid, "messages"), orderBy("createdMs", "asc"));
  state.msgsUnsub = onSnapshot(q, snap => {
    state.messages = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
    renderMessages();
    markThreadRead(tid);
  }, err => {
    console.warn("messages snapshot", err);
    showComposerNote("메시지를 불러오지 못했습니다. 새로고침해 주세요.");
  });
}

let markBusy = false;
async function markThreadRead(tid) {
  const me = state.user;
  if (!me || !state.messages.length || markBusy) return;
  const last = state.messages[state.messages.length - 1];
  if (!last || !last.senderUid || last.senderUid === me.uid) return;
  const now = Date.now();
  if (now - lastMark < 1500) return;
  if ((state.threadReadAt?.[me.uid] || 0) >= (last.createdMs || 0)) return;
  lastMark = now;
  markBusy = true;
  try { await updateDoc(doc(db, "card_threads", tid), { ["readAt." + me.uid]: now }); }
  catch (err) { console.warn("mark read failed", err); }
  finally { markBusy = false; }
}

function renderMessages() {
  const me = state.user;
  const list = $("msgList");
  if (!list || !me) return;
  const body = $("threadBody");
  const nearBottom = body ? (body.scrollHeight - body.scrollTop - body.clientHeight < 120) : true;

  clear(list);
  const msgs = state.messages;
  $("threadEmpty").hidden = msgs.length > 0;
  const t = state.thread || {};
  const iAmOwner = t.ownerUid === me.uid;
  const otherName = iAmOwner ? (t.visitorName || "방문자") : (t.ownerName || "명함 주인");

  msgs.forEach((m, i) => {
    const mine = m.senderUid === me.uid;
    const bubble = h("div", { class: "msg-bubble" });
    if (!mine && (i === 0 || msgs[i - 1].senderUid !== m.senderUid)) {
      bubble.append(h("span", { class: "msg-sender" }, otherName));
    }
    const att = m.attachment;
    if (att && att.data) {
      if (att.kind === "image") {
        const img = h("img", { class: "msg-img", src: att.data, alt: att.name || "보낸 사진", loading: "lazy" });
        const btn = h("button", { class: "msg-img-btn", type: "button", "aria-label": (att.name || "사진") + " 크게 보기" }, img);
        btn.addEventListener("click", () => openLightbox(att.data, att.name || "사진"));
        bubble.append(btn);
      } else {
        const isPdf = /\.pdf$/i.test(att.name || "") || /pdf/i.test(att.mime || "");
        bubble.append(h("a", { class: "msg-file", href: att.data, download: att.name || "file", title: "다운로드" },
          h("span", { class: "msg-file-ic" }, isPdf ? "PDF" : "FILE"),
          h("span", { class: "msg-file-main" },
            h("span", { class: "msg-file-name" }, att.name || "파일"),
            h("span", { class: "msg-file-meta" }, fmtBytes(att.size) + " · 다운로드")),
          h("span", { class: "msg-file-dl", "aria-hidden": "true" }, "↓")));
      }
    }
    if (m.text) bubble.append(h("div", { class: "msg-text" }, linkify(String(m.text))));
    const wrap = h("div", { class: "msg " + (mine ? "msg--me" : "msg--them") }, bubble);
    const meta = h("div", { class: "msg-meta" }, timeLabel(m.createdMs));
    if (att && att.data) meta.append(h("a", { class: "msg-dl", href: att.data, download: att.name || "file" }, "다운로드"));
    wrap.append(meta);
    list.append(wrap);
  });

  if (body && (state.forceScroll || nearBottom)) {
    state.forceScroll = false;
    body.scrollTop = body.scrollHeight;
  }
}

function showComposerNote(text) {
  const el = $("composerNote");
  if (!el) return;
  el.textContent = text;
  el.hidden = !text;
}

function autoGrow(ta) {
  if (!ta) return;
  ta.style.height = "auto";
  ta.style.height = Math.min(120, Math.max(46, ta.scrollHeight)) + "px";
}

/* ---------- Attachments ---------- */
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        URL.revokeObjectURL(url);
        const scale = Math.min(1, IMG_MAX_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let q = 0.82;
        let dataUrl = canvas.toDataURL("image/jpeg", q);
        while (dataUrl.length > IMG_MAX_CHARS && q > 0.32) {
          q = Math.max(0.3, Math.round((q - 0.08) * 100) / 100);
          dataUrl = canvas.toDataURL("image/jpeg", q);
        }
        const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
        const bytes = Math.floor(b64.length * 3 / 4);
        resolve({ dataUrl, width: w, height: h, bytes, quality: q });
      } catch (err) { reject(err); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("이미지를 읽을 수 없습니다.")); };
    img.src = url;
  });
}

async function onImgPick(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  showComposerNote("");
  try {
    const res = await compressImage(file);
    if (res.dataUrl.length > ATTACH_MAX_CHARS) throw new Error("too large");
    state.pendingAttachment = {
      kind: "image",
      name: baseName(String(file.name || "photo").replace(/\.[^.]+$/, "")) + ".jpg",
      size: res.bytes,
      mime: "image/jpeg",
      data: res.dataUrl,
      preview: res.dataUrl,
      dim: res.width + "×" + res.height
    };
    showAttachChip();
  } catch (err) {
    console.warn("image compress failed", err);
    showComposerNote("이미지를 읽지 못했습니다. 다른 사진으로 시도해 주세요.");
    e.target.value = "";
  }
}

function onFilePick(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  showComposerNote("");
  if (file.size > ATTACH_MAX_BYTES) {
    showComposerNote("500KB를 넘는 파일은 직접 첨부할 수 없습니다. Google 드라이브나 원드라이브에 올린 뒤 링크를 붙여넣어 보내 주세요.");
    say("500KB 이하 파일만 직접 첨부할 수 있습니다");
    e.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    if (dataUrl.length > ATTACH_MAX_CHARS) {
      showComposerNote("파일이 너무 커서 첨부할 수 없습니다. 드라이브·원드라이브 링크로 보내 주세요.");
      e.target.value = "";
      return;
    }
    state.pendingAttachment = {
      kind: "file",
      name: baseName(file.name),
      size: file.size,
      mime: (file.type || "application/octet-stream").slice(0, 80),
      data: dataUrl
    };
    showAttachChip();
  };
  reader.onerror = () => { showComposerNote("파일을 읽지 못했습니다."); e.target.value = ""; };
  reader.readAsDataURL(file);
}

function showAttachChip() {
  const chip = $("attachChip");
  if (!chip) return;
  clear(chip);
  const att = state.pendingAttachment;
  if (!att) { chip.hidden = true; return; }
  const x = h("button", { class: "chip-x", type: "button", "aria-label": "첨부 취소" }, "×");
  x.addEventListener("click", () => {
    state.pendingAttachment = null;
    const a = $("imgInput"); if (a) a.value = "";
    const b = $("fileInput"); if (b) b.value = "";
    showAttachChip();
  });
  chip.append(
    att.kind === "image" && att.preview ? h("img", { src: att.preview, alt: "첨부 사진 미리보기" }) : h("span", { class: "msg-file-ic" }, /\.pdf$/i.test(att.name) ? "PDF" : "FILE"),
    h("div", { class: "chip-main" },
      h("b", null, att.name || "첨부 파일"),
      h("span", null, fmtBytes(att.size) + (att.dim ? " · " + att.dim : "") + " · 전송 버튼을 누르면 함께 전송됩니다")),
    x);
  chip.hidden = false;
}

async function onSend(e) {
  e.preventDefault();
  const t = state.thread;
  const me = state.user;
  if (!t || !me || state.sending) return;
  const ta = $("msgText");
  const text = ta.value.trim();
  const att = state.pendingAttachment;
  if (!text && !att) { say("메시지나 첨부할 파일을 넣어 주세요"); ta.focus(); return; }

  state.sending = true;
  const sendBtn = $("sendBtn");
  if (sendBtn) sendBtn.disabled = true;
  try {
    const tid = t.id;
    const now = Date.now();
    const msg = {
      senderUid: me.uid,
      senderName: myDisplayName(),
      text: text.slice(0, MAX_TEXT),
      createdAt: serverTimestamp(),
      createdMs: now
    };
    if (att) {
      msg.attachment = { kind: att.kind, name: (att.name || "file").slice(0, 140), size: att.size, mime: (att.mime || "").slice(0, 80), data: att.data };
    }
    await addDoc(collection(db, "card_threads", tid, "messages"), msg);
    const previewText = text ? text.slice(0, 160) : (att.kind === "image" ? "사진" : "파일 · " + att.name);
    await updateDoc(doc(db, "card_threads", tid), {
      lastText: previewText.slice(0, 200),
      lastType: att ? (att.kind === "image" ? "image" : "file") : "text",
      lastSender: me.uid,
      updatedMs: now,
      updatedAt: serverTimestamp(),
      ["readAt." + me.uid]: now
    });
    ta.value = "";
    autoGrow(ta);
    state.pendingAttachment = null;
    const a = $("imgInput"); if (a) a.value = "";
    const b = $("fileInput"); if (b) b.value = "";
    showAttachChip();
    showComposerNote("");
    state.forceScroll = true;
  } catch (err) {
    console.error("send failed", err);
    say("메시지를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.");
  } finally {
    state.sending = false;
    if (sendBtn) sendBtn.disabled = false;
    ta.focus();
  }
}

function threadBack() {
  const tf = state.threadFrom;
  const t = state.thread;
  closeThreadStreams();
  state.thread = null;
  if (tf === "card") {
    showView("public");
    loadPublicCard(state.publicId || (t && t.cardId) || "");
  } else if (state.user) {
    if (state.view !== "dash") showDash(); else setDashTab("inbox");
    setDashTab("inbox");
  } else {
    route();
  }
}

/* ---------------------------------------------------------------------------
   Static bindings & init
   --------------------------------------------------------------------------- */
function bindStatic() {
  $("brandLink").addEventListener("click", e => { e.preventDefault(); goHome(); });

  $("landingStart").addEventListener("click", () => {
    if (state.user) goHome();
    else showAuth({ lead: "명함을 만들고 관리하려면 로그인해 주세요." });
  });
  $("landingSample").addEventListener("click", () => goPublic(SAMPLE_ID));

  document.querySelectorAll(".auth-tab").forEach(btn => {
    btn.addEventListener("click", () => setAuthTab(btn.dataset.authtab));
  });
  $("authBack").addEventListener("click", authBack);
  $("loginForm").addEventListener("submit", handleLogin);
  $("signupForm").addEventListener("submit", handleSignup);
  $("googleBtn").addEventListener("click", handleGoogle);
  $("resetBtn").addEventListener("click", handleReset);

  document.querySelectorAll(".dash-tab").forEach(btn => {
    btn.addEventListener("click", () => setDashTab(btn.dataset.dashtab));
  });
  $("dashLogout").addEventListener("click", logout);

  $("threadBack").addEventListener("click", threadBack);
  $("composer").addEventListener("submit", onSend);
  $("imgInput").addEventListener("change", onImgPick);
  $("fileInput").addEventListener("change", onFilePick);
  $("msgText").addEventListener("input", e => autoGrow(e.target));
  $("msgText").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if ($("composer").requestSubmit) $("composer").requestSubmit();
      else onSend(e);
    }
  });

  $("qrClose").addEventListener("click", closeQr);
  $("qrModal").addEventListener("click", e => { if (e.target === $("qrModal")) closeQr(); });
  $("lightboxClose").addEventListener("click", closeLightbox);
  $("lightbox").addEventListener("click", e => { if (e.target === $("lightbox")) closeLightbox(); });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (!$("qrModal").hidden) closeQr();
    if (!$("lightbox").hidden) closeLightbox();
  });
}

function init() {
  bindStatic();

  const params = new URLSearchParams(location.search);
  state.publicId = params.get("id") || null;

  window.addEventListener("popstate", () => {
    const p = new URLSearchParams(location.search);
    const id = p.get("id") || null;
    state.publicId = id;
    if (id) { showView("public"); loadPublicCard(id); }
    else { closeThreadStreams(); state.thread = null; route(); }
  });

  getRedirectResult(auth).then(() => {}).catch(err => {
    console.warn("redirect result", err);
  });

  setPersistence(auth, browserLocalPersistence).catch(() => {});

  onAuthStateChanged(auth, user => {
    handleAuthUser(user).catch(err => {
      console.warn("auth handler failed", err);
      if (!state.view) { showView("landing"); updateHeader(); }
    });
  });

  if (state.publicId) {
    showView("public");
    loadPublicCard(state.publicId);
  }

  setTimeout(() => {
    const boot = $("bootMsg");
    if (boot && !boot.hidden) boot.textContent = "로그인 상태를 확인하는 중입니다… 이 화면이 계속되면 새로고침해 주세요.";
  }, 12000);
}

init();
