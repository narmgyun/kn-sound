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

/* 도안 커스텀(내 명함 이미지 · 색상 · 폰트 · 로고) */
const CARD_IMG_MAX_DIM = 960;            // 앞·뒷면 이미지 긴 변 최대 960px
const CARD_IMG_MAX_CHARS = 190000;       // data URL ≤ 약 140KB (190,000자) — 규칙 200,000자 이내
const LOGO_MAX_DIM = 320;                // 로고 긴 변 최대 320px
const LOGO_MAX_CHARS = 70000;            // 로고 data URL ≤ 약 52KB — 규칙 80,000자 이내
const DOC_BUDGET_CHARS = 1000000;        // Firestore 문서 1MiB 한도 안에서 여유를 둔 총 문자 예산
const CARD_MODES = [
  { id: "design", name: "직접 디자인", desc: "색상 · 폰트 · 로고 선택" },
  { id: "image", name: "내 명함 이미지", desc: "앞·뒷면 사진으로 대체" }
];
const THEME_COLORS = {
  burgundy: { bg: "#2a0d10", text: "#f4f1ea", accent: "#d4b06a" },
  ink: { bg: "#0b0b0c", text: "#f4f1ea", accent: "#c3a05a" },
  ivory: { bg: "#f3eee2", text: "#231d18", accent: "#8a6b2f" }
};
const FONTS = [
  { id: "elegant", name: "클래식 세리프", desc: "Cormorant Garamond + Pretendard", display: '"Cormorant Garamond"', nameFont: "Pretendard", body: "Pretendard" },
  { id: "modern", name: "모던 고딕", desc: "Pretendard", display: "Pretendard", nameFont: "Pretendard", body: "Pretendard" },
  { id: "hahmlet", name: "문학 세리프", desc: "Hahmlet", display: "Hahmlet", nameFont: "Hahmlet", body: "Hahmlet" },
  { id: "noto", name: "단정한 명조", desc: "Noto Serif KR", display: '"Noto Serif KR"', nameFont: '"Noto Serif KR"', body: '"Noto Serif KR"' },
  { id: "gowun", name: "고운 명조", desc: "Gowun Batang", display: '"Gowun Batang"', nameFont: '"Gowun Batang"', body: '"Gowun Batang"' }
];
const COLOR_PRESETS = [
  { name: "버건디 & 금박", bg: "#2a0d10", text: "#f4f1ea", accent: "#d4b06a", theme: "burgundy" },
  { name: "잉크 & 브라스", bg: "#0b0b0c", text: "#f4f1ea", accent: "#c3a05a", theme: "ink" },
  { name: "아이보리 & 잉크", bg: "#f3eee2", text: "#231d18", accent: "#8a6b2f", theme: "ivory" },
  { name: "네이비 & 골드", bg: "#0f1b2d", text: "#f3f1ea", accent: "#d9b56c", theme: "ink" },
  { name: "포레스트 & 크림", bg: "#14261c", text: "#f2efe4", accent: "#d8c48a", theme: "ink" },
  { name: "플럼 & 로즈골드", bg: "#2b1326", text: "#f6eef2", accent: "#e0a899", theme: "burgundy" }
];

/* ---------------------------------------------------------------------------
   요금제 — 무료(Free) / 프로(Pro)
   - 판정은 planForUser() 한 곳에서: 관리자·승인 상수 → public_cards.plan → 기본 free
   - 프로 승인: 결제 확인 뒤 관리자가 PRO_APPROVED_EMAILS(또는 _UIDS)에 추가해 배포.
     추후 Firestore user_plans/{uid} 문서를 읽도록 planForUser() 안에서 확장할 수 있다.
   --------------------------------------------------------------------------- */
const PLAN_FREE = "free";
const PLAN_PRO = "pro";
const PRO_PRICE_MONTHLY = 3;          // 개인 프로 월 $3
const PRO_PRICE_YEARLY = 30;          // 개인 프로 연 $30 (2개월분 무료)
const GROUP_PRICE_MONTHLY = 1.5;      // 커플·듀오·단체 1인당 월 $1.50 (동일 디자인 50% 할인)
const GROUP_PRICE_YEARLY = 15;        // 커플·듀오·단체 1인당 연 $15
const GROUP_MIN_SEATS = 2;            // 2인 이상
const GROUP_MAX_SEATS = 100;
const PRO_CONTACT_EMAIL = "narmgyun@naver.com";
const ADMIN_EMAILS = ["narmgyun@gmail.com"];     // 관리자 — 항상 프로 전체 기능
const PRO_APPROVED_EMAILS = [];                  // 프로 승인 계정 이메일 (소문자로 비교)
const PRO_APPROVED_UIDS = [];                    // 프로 승인 계정 UID
const FREE_BOOK_MAX_NO = 20;                     // 무료 명함첩: No.1~20 (받은 명함 No.2~20)
const FREE_LINKS_MAX = 3;                        // 무료 외부 링크 3개 (프로 12개)
const PLAN_NOTICE_TEXT = "초기 베타 기간으로 PG 결제 대신 신청 후 입금 안내를 개별 메일로 드리며, 입금 확인 뒤 관리자 승인으로 프로 기능이 즉시 활성화됩니다.";

function isAdminUser(user) {
  return !!user && ADMIN_EMAILS.indexOf(String(user.email || "").trim().toLowerCase()) >= 0;
}
function planForUser(user) {
  if (!user) return PLAN_FREE;
  const email = String(user.email || "").trim().toLowerCase();
  if (isAdminUser(user)) return PLAN_PRO;
  if (PRO_APPROVED_EMAILS.map(e => String(e).trim().toLowerCase()).indexOf(email) >= 0) return PLAN_PRO;
  if (PRO_APPROVED_UIDS.indexOf(user.uid) >= 0) return PLAN_PRO;
  // Firestore public_cards/{uid}에 이미 plan: "pro"가 기록돼 있으면 인식(현재 규칙 hasOnly에는 plan이 없어 콘솔·Admin SDK로만 기록 가능)
  if (state.myCard && state.myCard.id === user.uid && String(state.myCard.plan || "").trim().toLowerCase() === PLAN_PRO) return PLAN_PRO;
  // 추후: user_plans/{uid} 승인 문서를 여기에서 확인하도록 확장
  return PLAN_FREE;
}
function currentPlan() { return state.user ? planForUser(state.user) : PLAN_FREE; }
function isCustomColorFor(theme, bg, text, accent) {
  const base = THEME_COLORS[theme] || THEME_COLORS.burgundy;
  return (isHex6(bg) && bg.toLowerCase() !== base.bg) || (isHex6(text) && text.toLowerCase() !== base.text) || (isHex6(accent) && accent.toLowerCase() !== base.accent);
}
/* 명함 데이터가 프로 기능을 쓰는지 — 공개 문서에는 plan 필드를 쓸 수 없어(규칙 hasOnly) 카드 내용으로 판별한다 */
function cardUsesProFeatures(card) {
  if (!card) return false;
  if (String(card.plan || "").trim().toLowerCase() === PLAN_PRO) return true;
  if (card.cardMode === "image" && ((card.cardImageFront && card.cardImageFront.data) || (card.cardImageBack && card.cardImageBack.data))) return true;
  if (card.logoImage && card.logoImage.data) return true;
  if (card.pdf && card.pdf.data) return true;
  if (card.fontPreset && card.fontPreset !== "elegant") return true;
  if (isCustomColorFor(card.theme, card.customBg, card.customText, card.customAccent)) return true;
  const links = Array.isArray(card.links) ? card.links.filter(l => l && safeUrl(l.url)) : [];
  return links.length > FREE_LINKS_MAX;
}
/* 공개·소유자·미리보기 화면에서 이 명함을 프로로 볼지 (샘플은 항상 프로) */
function cardIsPro(card, mode) {
  if (!card) return false;
  if (card.sample === true) return true;
  if (String(card.plan || "").trim().toLowerCase() === PLAN_PRO) return true;
  if (mode === "owner" || mode === "preview") return currentPlan() === PLAN_PRO || cardUsesProFeatures(card);
  return cardUsesProFeatures(card);
}

/* 명함첩(내 명함 No. 1 + 받은 명함 No. 2~) — 로그인 없이 이 기기의 localStorage에 저장 */
const BOOK_PREFIX = "artistcard_book_v1:";
const BOOK_META_KEY = BOOK_PREFIX + "meta";
const BOOK_ITEM_PREFIX = BOOK_PREFIX + "item:";
const ASK_KEY_PREFIX = "artistcard_ask_v1:";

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

/* ---------------------------------------------------------------------------
   Color · image helpers (도안 커스텀)
   --------------------------------------------------------------------------- */
function isHex6(s) { return /^#[0-9a-fA-F]{6}$/.test(String(s || "")); }
function hexToRgb(hex) {
  const h = String(hex || "").replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return [0, 0, 0];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgbaOf(hex, a) { const [r, g, b] = hexToRgb(hex); return "rgba(" + r + "," + g + "," + b + "," + a + ")"; }
function mixHex(a, b, p) {
  const A = hexToRgb(a), B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * p));
  return "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
}
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrastFg(hex) { return luminance(hex) > 0.5 ? "#1a1512" : "#f8f5ef"; }

function loadImageEl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}
function bytesOfDataUrl(dataUrl) {
  const i = String(dataUrl || "").indexOf(",");
  if (i < 0) return 0;
  return Math.floor((dataUrl.length - i - 1) * 3 / 4);
}
async function encodeJpeg(img, maxDim, maxChars) {
  let scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  let last = null;
  for (let round = 0; round < 5; round++) {
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
    for (const q of [0.84, 0.76, 0.68, 0.6, 0.52, 0.44, 0.36, 0.3]) {
      const d = c.toDataURL("image/jpeg", q);
      last = { dataUrl: d, width: w, height: h, bytes: bytesOfDataUrl(d), quality: q };
      if (d.length <= maxChars) return last;
    }
    scale *= 0.82;
  }
  return last;
}
async function compressCardImageFile(file, maxChars) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageEl(url);
    return await encodeJpeg(img, CARD_IMG_MAX_DIM, maxChars || CARD_IMG_MAX_CHARS);
  } finally { URL.revokeObjectURL(url); }
}
async function recompressCardImage(dataUrl, maxChars) {
  const img = await loadImageEl(dataUrl);
  return encodeJpeg(img, CARD_IMG_MAX_DIM, maxChars);
}
async function compressLogoFile(file) {
  const url = URL.createObjectURL(file);
  let img;
  try { img = await loadImageEl(url); } finally { URL.revokeObjectURL(url); }
  let scale = Math.min(1, LOGO_MAX_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  for (let round = 0; round < 4; round++) {
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
    const webp = c.toDataURL("image/webp", 0.9);
    if (webp.indexOf("data:image/webp") === 0 && webp.length <= LOGO_MAX_CHARS) {
      return { dataUrl: webp, width: w, height: h, bytes: bytesOfDataUrl(webp) };
    }
    const png = c.toDataURL("image/png");
    if (png.length <= LOGO_MAX_CHARS) return { dataUrl: png, width: w, height: h, bytes: bytesOfDataUrl(png) };
    scale *= 0.72;
  }
  throw new Error("로고 이미지가 너무 커서 70KB 이내로 압축하지 못했습니다. 더 단순한 로고 이미지를 사용해 주세요.");
}
function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function smsHrefFor(phone, body) {
  const num = smsNumber(phone);
  // iOS 문자 앱은 sms:<번호>&body=, Android·기타는 sms:<번호>?body= 형식을 사용한다.
  const sep = isIOS() ? "&" : "?";
  return "sms:" + num + sep + "body=" + encodeURIComponent(body);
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
   명함첩 (No. 1 내 명함 · No. 2~ 받은 명함) — localStorage, 로그인 없이 사용
   --------------------------------------------------------------------------- */
function bookMeta() {
  try {
    const m = JSON.parse(localStorage.getItem(BOOK_META_KEY) || "null");
    if (m && Number.isFinite(m.nextNo) && m.nextNo >= 2) return m;
  } catch { /* ignore */ }
  const items = bookItems();
  const max = items.reduce((a, i) => Math.max(a, i.no || 0), 1);
  return { nextNo: Math.max(2, max + 1) };
}
function bookItems() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(BOOK_ITEM_PREFIX) === 0) {
        try {
          const it = JSON.parse(localStorage.getItem(k) || "null");
          if (it && Number.isFinite(it.no) && it.no >= 2) out.push(it);
        } catch { /* ignore */ }
      }
    }
  } catch { /* ignore */ }
  return out.sort((a, b) => a.no - b.no);
}
function bookCount() { return bookItems().length; }
function bookNextNo() {
  const items = bookItems();
  return Math.max(bookMeta().nextNo || 2, items.reduce((a, i) => Math.max(a, i.no || 0), 1) + 1);
}
function bookFind(card) {
  const id = publicIdOf(card);
  const name = String((card && card.name) || "").trim();
  const phone = String((card && card.phone) || "").replace(/\D/g, "");
  const email = String((card && card.email) || "").trim().toLowerCase();
  const items = bookItems();
  return items.find(it => it.cardId && (it.cardId === id || (card && card.id && it.cardId === card.id))) ||
    items.find(it => name && it.name === name && ((phone && String(it.phone || "").replace(/\D/g, "") === phone) || (!phone && email && String(it.email || "").toLowerCase() === email) || (!phone && !email))) ||
    null;
}
function bookSnapshot(card) {
  return {
    cardId: publicIdOf(card),
    name: card.name || "", nameEn: card.nameEn || "", title: card.title || "", roles: card.roles || "",
    org: card.org || "", phone: card.phone || "", email: card.email || "", tagline: card.tagline || ""
  };
}
function bookSave(card) {
  const existing = bookFind(card);
  const items = bookItems();
  let no, isNew = false;
  if (existing) no = existing.no;
  else {
    no = Math.max(bookNextNo(), items.reduce((a, i) => Math.max(a, i.no || 0), 1) + 1);
    isNew = true;
    // 무료 플랜 명함첩 한도 — No.21 이상부터 프로 안내
    if (currentPlan() !== PLAN_PRO && no > FREE_BOOK_MAX_NO) {
      return { no: 0, isNew: false, limit: true, nextNo: no };
    }
  }
  const item = Object.assign({ no, savedAt: existing ? existing.savedAt : Date.now(), updatedMs: Date.now() }, bookSnapshot(card));
  try {
    localStorage.setItem(BOOK_ITEM_PREFIX + no, JSON.stringify(item));
    localStorage.setItem(BOOK_META_KEY, JSON.stringify({ nextNo: no + 1 }));
    updateBookCounts();
    return { no, isNew, item };
  } catch (err) {
    console.warn("book save failed", err);
    return { no: 0, isNew: false, error: true };
  }
}
function bookRemove(no) {
  try { localStorage.removeItem(BOOK_ITEM_PREFIX + no); } catch { /* ignore */ }
  updateBookCounts();
}
function updateBookCounts() {
  const n = bookCount();
  document.querySelectorAll(".tab-count, .book-count").forEach(el => { el.textContent = String(n); });
  const landingBook = $("landingBookCount");
  if (landingBook) landingBook.textContent = n ? " · 받은 명함 " + n + "장" : "";
}
function bookPlanLine() {
  const pro = currentPlan() === PLAN_PRO;
  const line = h("p", { class: "book-plan" });
  if (pro) {
    line.append(proPill(), " 프로 플랜 · 명함첩 무제한(No.1~1,000+)");
    return line;
  }
  const next = bookNextNo();
  const full = next > FREE_BOOK_MAX_NO;
  line.append(proPill(), " 무료 플랜 · 명함첩 최대 20명(No.1~20) — ",
    full ? "한도에 도달했습니다. 프로로 업그레이드하면 계속 저장할 수 있습니다." : "프로 플랜은 무제한(No.1~1,000+).",
    " ", h("button", { class: "link-btn", type: "button", onclick: () => openPlanModal() }, "프로 신청하기"));
  return line;
}

/* 무료 명함첩 한도(No.21 이상) 안내 — 저장 선택 시트 안에 프로 안내 표시 */
function showBookLimitNotice(nextNo) {
  if (!addChoiceEl) return;
  let box = addChoiceEl.querySelector("#bookLimitNotice");
  if (!box) {
    box = h("div", { class: "pro-notice pro-notice--inline", id: "bookLimitNotice", role: "alert" });
    const btns = addChoiceEl.querySelector(".addchoice-btns");
    addChoiceEl.insertBefore(box, btns);
  }
  clear(box);
  box.append(proPill(),
    h("span", { class: "pro-notice-text" }, "무료 플랜 명함첩은 20명(No.1~20)까지 저장합니다. No. " + nextNo + "부터는 프로 플랜에서 무제한으로 저장할 수 있습니다."),
    h("button", { class: "btn btn--brass btn--sm", type: "button", onclick: () => { closeAddChoice(true); openPlanModal(); } }, "프로 신청하기"));
  say("명함첩은 무료 플랜에서 20명(No.1~20)까지 저장할 수 있습니다");
}

/* 받은 명함 첫 방문 안내 — 연락처 추가 / 내 명함첩에 저장 / 명함만 보기 */
let addChoiceEl = null;
function addAskKey(card) { return ASK_KEY_PREFIX + (publicIdOf(card) || "card"); }
function closeAddChoice(markSeen) {
  if (markSeen && state.publicCard) {
    try { sessionStorage.setItem(addAskKey(state.publicCard), "1"); } catch { /* ignore */ }
  }
  if (addChoiceEl) { addChoiceEl.remove(); addChoiceEl = null; }
}
function maybeShowAddChoice(card) {
  if (state.view !== "public" || !card) return;
  const isSample = card.sample === true;
  const isOwner = !isSample && !!state.user && card.id === state.user.uid;
  if (isOwner) return;
  if (addChoiceEl) return;
  try { if (sessionStorage.getItem(addAskKey(card)) === "1") return; } catch { /* ignore */ }
  const saved = bookFind(card);
  const nextNo = saved ? saved.no : bookNextNo();

  const bookBtn = h("button", { class: "btn btn--brass" + (saved ? " is-saved" : ""), type: "button", id: "addChoiceBook" },
    saved ? "내 명함첩에 저장됨 · No. " + saved.no : "내 명함첩에 저장 · No. " + nextNo);
  bookBtn.addEventListener("click", () => {
    const res = bookSave(card);
    if (res.limit) { showBookLimitNotice(res.nextNo); return; }
    if (res.error) { say("명함첩에 저장하지 못했습니다. 기기 저장 공간을 확인해 주세요."); return; }
    say(res.isNew ? "내 명함첩 No. " + res.no + "에 저장했습니다" : "내 명함첩 No. " + res.no + "을 최신 정보로 업데이트했습니다");
    closeAddChoice(true);
    if (state.view === "public") renderPublicView();
  });
  const vcfBtn = h("button", { class: "btn btn--ghost", type: "button", id: "addChoiceVcf" }, "연락처에 추가 (.vcf)");
  vcfBtn.addEventListener("click", () => {
    downloadVcf(card);
    vcfBtn.textContent = "연락처 파일(.vcf) 저장됨 ✓";
    say("연락처 파일(.vcf)을 저장했습니다");
  });
  const onlyBtn = h("button", { class: "btn btn--ghost", type: "button", id: "addChoiceOnly" }, "명함만 보기");
  onlyBtn.addEventListener("click", () => closeAddChoice(true));

  const el = h("div", { class: "addchoice", id: "addChoice", role: "dialog", "aria-modal": "false", "aria-label": "명함 저장 방법 선택" },
    h("button", { class: "addchoice-x", type: "button", "aria-label": "닫기", onclick: () => closeAddChoice(true) }, "×"),
    h("div", { class: "addchoice-head" },
      h("p", { class: "addchoice-label" }, "아티스트 명함"),
      h("p", { class: "addchoice-name" }, card.name || "명함", card.nameEn ? h("span", null, " · " + card.nameEn) : null),
      (card.org || card.title) ? h("p", { class: "addchoice-sub" }, card.org || card.title) : null),
    h("p", { class: "addchoice-q" }, saved ? "이 명함은 내 명함첩 No. " + saved.no + "에 저장되어 있습니다." : "이 명함을 어디에 저장할까요?"),
    h("div", { class: "addchoice-btns" }, bookBtn, vcfBtn, onlyBtn),
    h("p", { class: "addchoice-note" }, "명함첩은 로그인 없이 이 기기에 저장됩니다. 연락처(.vcf)는 휴대폰 연락처 앱에 추가됩니다."));
  document.body.append(el);
  addChoiceEl = el;
}

function showBook(from) {
  closeAddChoice(false);
  state.bookFrom = from || state.view;
  showView("book");
  renderBook($("bookHost"));
  window.scrollTo({ top: 0 });
}
function bookBack() {
  const from = state.bookFrom;
  if (from === "public" && state.publicId) { state.view = "public"; showView("public"); renderPublicView(); return; }
  if (state.user) { showDash(); return; }
  route();
}
function openBookItem(it) {
  if (!it || !it.cardId) return;
  state.bookFrom = state.view;
  closeAddChoice(false);
  goPublic(it.cardId);
}
function bookMatches(it, q) {
  if (!q) return true;
  const s = ["no." + it.no, it.no, it.name, it.nameEn, it.title, it.roles, it.org, it.phone, it.email].filter(Boolean).join(" ").toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => s.includes(w));
}
function renderBook(host) {
  if (!host) return;
  clear(host);
  const items = bookItems();
  const mine = state.myCard;

  host.append(h("div", { class: "book-head" },
    h("div", null,
      h("h2", { class: "dp-title" }, "명함첩"),
      h("p", { class: "dp-sub" }, "No. 1은 내 명함, 받은 명함은 No. 2부터 번호순으로 저장됩니다. 번호는 삭제해도 다시 쓰지 않고 이어서 부여됩니다."),
      bookPlanLine())));

  /* No. 1 — 내 명함 (고정) */
  if (state.user && mine) {
    const editMine = () => { state.dashTab = "card"; state.editing = true; showDash(); };
    host.append(h("div", { class: "book-item book-item--mine" },
      h("button", { class: "book-main", type: "button", title: "내 명함 열기", onclick: () => goPublic(publicIdOf(mine)) },
        h("span", { class: "book-no" }, "No. 1"),
        h("span", { class: "book-info" },
          h("span", { class: "book-name" }, mine.name || "내 명함", mine.nameEn ? h("em", null, mine.nameEn) : null),
          h("span", { class: "book-sub" }, ["내 명함", mine.title].filter(Boolean).join(" · ")),
          h("span", { class: "book-contact" }, [mine.org, mine.phone, mine.email].filter(Boolean).join(" · ") || "연락처를 입력해 보세요"))),
      h("div", { class: "book-acts" },
        h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { downloadVcf(mine); say("연락처 파일(.vcf)을 저장했습니다"); } }, ".vcf"),
        h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: editMine }, "수정"))));
  } else if (state.user && !state.myCardLoaded) {
    host.append(h("div", { class: "book-item book-item--mine book-item--placeholder" },
      h("div", { class: "book-main" },
        h("span", { class: "book-no" }, "No. 1"),
        h("span", { class: "book-info" },
          h("span", { class: "book-name" }, "내 명함"),
          h("span", { class: "book-sub" }, "내 명함을 불러오는 중…")))));
  } else if (state.user) {
    host.append(h("div", { class: "book-item book-item--mine book-item--placeholder" },
      h("div", { class: "book-main" },
        h("span", { class: "book-no" }, "No. 1"),
        h("span", { class: "book-info" },
          h("span", { class: "book-name" }, "내 명함"),
          h("span", { class: "book-sub" }, "아직 내 명함이 없습니다"))),
      h("div", { class: "book-acts" },
        h("button", { class: "btn btn--brass btn--sm", type: "button", onclick: () => { state.dashTab = "card"; state.editing = true; showDash(); } }, "만들기"))));
  } else {
    host.append(h("div", { class: "book-item book-item--mine book-item--placeholder" },
      h("div", { class: "book-main" },
        h("span", { class: "book-no" }, "No. 1"),
        h("span", { class: "book-info" },
          h("span", { class: "book-name" }, "내 명함"),
          h("span", { class: "book-sub" }, "로그인하면 내 명함이 No. 1에 표시됩니다"))),
      h("div", { class: "book-acts" },
        h("button", { class: "btn btn--brass btn--sm", type: "button", onclick: () => showAuth({ lead: "로그인하면 내 명함이 명함첩 No. 1에 표시됩니다." }) }, "로그인"))));
  }

  /* 받은 명함 검색 */
  const search = h("input", { type: "search", id: "bookSearch", placeholder: "이름 · 번호 · 소속 · 연락처로 찾기", "aria-label": "명함첩 검색", autocomplete: "off" });
  host.append(h("div", { class: "book-search" }, search));
  const sum = h("p", { class: "book-sum", id: "bookSum" });
  const list = h("ul", { class: "book-list", id: "bookList" });
  host.append(sum, list);

  function paint() {
    clear(list);
    const q = search.value.trim();
    const shown = items.filter(it => bookMatches(it, q));
    if (!items.length) {
      sum.textContent = "받은 명함 0장";
      list.append(h("li", { class: "book-empty" }, "아직 받은 명함이 없습니다.", h("br"), "명함 링크(?id=…)를 열고 「내 명함첩에 저장」을 누르면 No. 2부터 여기에 번호순으로 쌓입니다."));
      return;
    }
    sum.textContent = "받은 명함 " + items.length + "장 · No. 2 ~ No. " + items[items.length - 1].no + (q ? " · 검색 결과 " + shown.length + "장" : "");
    if (!shown.length) {
      list.append(h("li", { class: "book-empty" }, "「" + q + "」와 일치하는 명함이 없습니다."));
      return;
    }
    shown.forEach(it => {
      const vcf = h("button", { class: "btn btn--ghost btn--sm", type: "button", title: "연락처 파일(.vcf) 저장" }, ".vcf");
      vcf.addEventListener("click", () => { downloadVcf(Object.assign({ id: it.cardId || "" }, it)); say("연락처 파일(.vcf)을 저장했습니다"); });
      const del = h("button", { class: "btn btn--ghost btn--sm", type: "button", title: "명함첩에서 삭제" }, "삭제");
      let armed = false, timer = 0;
      del.addEventListener("click", () => {
        if (!armed) {
          armed = true; del.textContent = "정말 삭제?";
          timer = setTimeout(() => { armed = false; del.textContent = "삭제"; }, 3000);
          return;
        }
        clearTimeout(timer);
        bookRemove(it.no);
        say("명함첩 No. " + it.no + "을 삭제했습니다");
        renderBook(host);
      });
      list.append(h("li", { class: "book-item", "data-no": String(it.no) },
        h("button", { class: "book-main", type: "button", title: "명함 열기", onclick: () => openBookItem(it) },
          h("span", { class: "book-no" }, "No. " + it.no),
          h("span", { class: "book-info" },
            h("span", { class: "book-name" }, it.name || "이름 없는 명함", it.nameEn ? h("em", null, it.nameEn) : null),
            h("span", { class: "book-sub" }, [it.title, it.org].filter(Boolean).join(" · ") || "받은 명함"),
            h("span", { class: "book-contact" }, [it.phone, it.email].filter(Boolean).join(" · ") || "연락처 없음"))),
        h("div", { class: "book-acts" }, vcf, del)));
    });
  }
  search.addEventListener("input", paint);
  paint();
}

/* ---------------------------------------------------------------------------
   QR modal · lightbox
   --------------------------------------------------------------------------- */
/* ---------------------------------------------------------------------------
   공개 자료 PDF 뷰어 오버레이 — PWA·인앱 브라우저에서도 ← 명함으로 돌아오기
   · PDF 링크는 현재 화면 위 오버레이(iframe)로 연다. 외부 링크는 새 창(_blank).
   · 브라우저/안드로이드 뒤로가기는 history.pushState로 연 항목을 닫아 명함으로 복귀.
   --------------------------------------------------------------------------- */
const pdfViewerState = { open: false, pushed: false, objectUrl: "", ignorePop: false };

function isPdfUrl(url) {
  const s = String(url || "").trim();
  if (!s) return false;
  if (/^data:application\/pdf/i.test(s)) return true;
  try {
    const u = new URL(s, location.href);
    let p = u.pathname || "";
    try { p = decodeURIComponent(p); } catch { /* ignore */ }
    return /\.pdf$/i.test(p);
  } catch {
    return /\.pdf(?:[?#]|$)/i.test(s);
  }
}
function pdfTitleFromUrl(url) {
  try {
    const u = new URL(url, location.href);
    let p = u.pathname || "";
    try { p = decodeURIComponent(p); } catch { /* ignore */ }
    const base = p.split("/").pop() || "";
    return base || hostOf(url);
  } catch { return String(url || "PDF"); }
}
function dataUrlToBlobUrl(dataUrl) {
  try {
    const m = String(dataUrl).match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/);
    if (!m) return "";
    const mime = m[1] || "application/pdf";
    let bytes;
    if (m[2]) {
      const bin = atob(m[3]);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      bytes = new TextEncoder().encode(decodeURIComponent(m[3]));
    }
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  } catch { return ""; }
}
function openPdfViewer(url, title, opts) {
  opts = opts || {};
  const viewer = $("pdfViewer");
  if (!viewer || !url) return;
  let src = url;
  if (/^data:/i.test(url)) {
    if (pdfViewerState.objectUrl) { try { URL.revokeObjectURL(pdfViewerState.objectUrl); } catch { /* ignore */ } pdfViewerState.objectUrl = ""; }
    const blobUrl = dataUrlToBlobUrl(url);
    if (blobUrl) pdfViewerState.objectUrl = blobUrl;
    src = blobUrl || url;
  }
  const label = title || pdfTitleFromUrl(url);
  const titleEl = $("pdfViewerTitle"), newBtn = $("pdfViewerNew"), dlBtn = $("pdfViewerDownload"), frame = $("pdfViewerFrame");
  if (titleEl) titleEl.textContent = label;
  if (newBtn) newBtn.setAttribute("href", src);
  if (dlBtn) {
    dlBtn.setAttribute("href", src);
    dlBtn.setAttribute("download", opts.downloadName || pdfTitleFromUrl(url) || "document.pdf");
  }
  if (frame) frame.setAttribute("src", src);
  viewer.hidden = false;
  document.body.classList.add("pdf-open");
  if (!pdfViewerState.open) {
    pdfViewerState.open = true;
    try { history.pushState({ pdfViewer: true }, "", location.href); pdfViewerState.pushed = true; }
    catch { pdfViewerState.pushed = false; }
  }
  const back = $("pdfViewerBack");
  if (back) { try { back.focus({ preventScroll: true }); } catch { /* ignore */ } }
}
function closePdfViewer(fromPop) {
  const viewer = $("pdfViewer");
  if (!viewer || !pdfViewerState.open) return;
  pdfViewerState.open = false;
  viewer.hidden = true;
  document.body.classList.remove("pdf-open");
  const frame = $("pdfViewerFrame");
  if (frame) frame.setAttribute("src", "about:blank");
  if (pdfViewerState.objectUrl) { try { URL.revokeObjectURL(pdfViewerState.objectUrl); } catch { /* ignore */ } pdfViewerState.objectUrl = ""; }
  if (!fromPop && pdfViewerState.pushed) {
    pdfViewerState.pushed = false;
    pdfViewerState.ignorePop = true;
    try { history.back(); } catch { /* ignore */ }
    setTimeout(() => { pdfViewerState.ignorePop = false; }, 800);
  } else {
    pdfViewerState.pushed = false;
  }
}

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
  forceScroll: false,
  bookFrom: "landing",      // 명함첩에서 「뒤로」 눌렀을 때 돌아갈 화면
  plansFrom: "landing",     // 요금제 화면에서 「뒤로」 눌렀을 때 돌아갈 화면
  installPrompt: null       // beforeinstallprompt 이벤트 (Android·Chromium 원클릭 설치)
};
let editorPdf = null;
let editorLook = null;
let editorPaint = null;
let previewRaf = 0;
let publicLoadToken = 0;
let lastMark = 0;
let pendingProNotice = "";
const proHintSeen = new Set();

/* ---------------------------------------------------------------------------
   Views
   --------------------------------------------------------------------------- */
const VIEW_IDS = { landing: "viewLanding", auth: "viewAuth", dash: "viewDash", book: "viewBook", public: "viewPublic", thread: "viewThread", plans: "viewPlans" };

function showView(name) {
  state.view = name;
  if (name !== "public") closeAddChoice(false);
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
  const planBtn = h("button", { class: "btn btn--outline btn--sm plan-entry-btn", type: "button", title: "요금제 보기", onclick: () => showPlans(state.view || "landing") }, "요금제");
  if (u) {
    const name = (u.displayName || "").trim() || (u.email || "").split("@")[0] || "내 계정";
    const chip = h("button", { class: "who-chip", type: "button", title: "내 명함으로 가기", "aria-label": "내 명함으로 가기" },
      h("span", { class: "avatar", "aria-hidden": "true" }, initialOf(name)),
      h("span", { class: "who-chip-name" }, name.slice(0, 20)));
    chip.addEventListener("click", () => goHome());
    const out = h("button", { class: "btn btn--outline btn--sm", type: "button" }, "로그아웃");
    out.addEventListener("click", logout);
    host.append(planBtn, chip, out);
  } else {
    const book = h("button", { class: "btn btn--outline btn--sm", type: "button", title: "내 명함첩 (받은 명함 " + bookCount() + "장)" }, "명함첩", h("span", { class: "book-count tab-count" }, String(bookCount())));
    book.addEventListener("click", () => showBook(state.view || "landing"));
    const login = h("button", { class: "btn btn--outline btn--sm", type: "button" }, "로그인");
    login.addEventListener("click", () => showAuth({ lead: "명함을 만들고 관리하려면 로그인해 주세요." }));
    host.append(planBtn, book, login);
  }
}

/* ---------------------------------------------------------------------------
   요금제 (Free / Pro) — 비교표 · 프로 신청 모달
   --------------------------------------------------------------------------- */
function proPill(text) { return h("span", { class: "pro-pill", title: "프로 플랜 전용 기능" }, text || "PRO"); }
function usd(n) { const v = Number(n); if (!isFinite(v)) return "$0"; return "$" + (Number.isInteger(v) ? String(v) : v.toFixed(2)); }

function showProNotice(text) {
  pendingProNotice = text || "";
  const box = $("edProNotice");
  if (!box) return;
  const t = box.querySelector(".pro-notice-text");
  if (t) t.textContent = pendingProNotice;
  box.hidden = false;
}
function clearProNotice() {
  pendingProNotice = "";
  const box = $("edProNotice");
  if (box) box.hidden = true;
}
function proHintFeature(feature) {
  if (currentPlan() === PLAN_PRO) return;
  showProNotice(feature + " — 프로 전용 기능입니다. 미리보기로 체험해 볼 수 있고, 저장하려면 프로 플랜이 필요합니다.");
  if (!proHintSeen.has(feature)) { proHintSeen.add(feature); say(feature + " · 프로 전용 기능 (미리보기 체험)"); }
}

function showPlans(from) {
  state.plansFrom = from || state.view || "landing";
  showView("plans");
  renderPlansView();
  window.scrollTo({ top: 0 });
}
function plansBack() {
  const from = state.plansFrom;
  if (from === "public" && state.publicId) { showView("public"); renderPublicView(); return; }
  if (from === "book") { showBook(state.bookFrom || "landing"); return; }
  if (from === "dash" && state.user) { showDash(); return; }
  if (state.publicId) { showView("public"); renderPublicView(); return; }
  if (state.user) { showDash(); return; }
  showView("landing");
  window.scrollTo({ top: 0 });
}
function renderPlansView() {
  const host = $("plansHost");
  if (!host) return;
  clear(host);
  host.append(buildPlanBox("page"));
}
function renderLandingPlans() {
  const host = $("landingPlans");
  if (!host) return;
  clear(host);
  host.append(buildPlanBox("landing"));
}
function renderPlansPanel(host) {
  if (!host) return;
  clear(host);
  host.append(buildPlanBox("dash"));
}
function refreshPlanSurfaces() {
  renderLandingPlans();
  if (state.view === "plans") renderPlansView();
  if (state.view === "dash" && state.dashTab === "plan") renderPlansPanel($("dashPlanPanel"));
}

function planStatusLine() {
  const u = state.user;
  const box = h("div", { class: "plan-status" });
  if (!u) {
    box.append(h("span", { class: "plan-status-now" }, "현재 플랜 ", h("b", null, "무료 (Free)")),
      h("span", { class: "plan-status-sub" }, "로그인하면 내 플랜을 확인할 수 있습니다."));
    return box;
  }
  const pro = currentPlan() === PLAN_PRO;
  box.classList.toggle("is-pro", pro);
  box.append(h("span", { class: "plan-status-now" }, "현재 플랜 ", h("b", null, pro ? "프로 (Pro)" : "무료 (Free)")),
    h("span", { class: "plan-status-sub" }, pro
      ? (isAdminUser(u) ? "관리자 계정 — 모든 프로 기능을 제한 없이 사용합니다." : "승인된 프로 계정입니다. 모든 프로 기능을 사용합니다.")
      : "무료 기능을 사용 중입니다. 프로로 업그레이드하면 모든 기능이 열립니다."));
  return box;
}

function buildPlanBox(context) {
  const pro = currentPlan() === PLAN_PRO;
  const section = h("section", { class: "plan-box plan-box--" + (context || "landing"), "aria-label": "요금제" });

  section.append(h("div", { class: "plan-head" },
    h("p", { class: "eyebrow" }, "Pricing · 요금제"),
    h("h2", { class: "plan-title" }, "아티스트 명함 요금제"),
    h("p", { class: "plan-lead" }, "무료로 시작하고, 내 명함 이미지·커스텀 도안과 명함첩 무제한이 필요할 때 프로(Pro)로 업그레이드하세요. 2인 이상이 같은 디자인으로 함께 쓰면 1인당 50% 할인됩니다.")));
  section.append(planStatusLine());

  const freeFeatures = ["기본 테마 3종 (버건디 · 잉크 · 아이보리)", "명함첩 최대 20명 (No.1~20)", "외부 링크 3개", "하단 Powered by 아티스트 명함 표시"];
  const proFeatures = ["내 명함 이미지(앞·뒤) · 커스텀 색상 · 폰트 · 로고", "명함첩 무제한 (No.1~1,000+)", "외부 링크 12개 + PDF 첨부", "하단 Powered by 표시 제거"];
  const groupFeatures = ["개인 프로 기능 전부 포함", "2인 이상 동일 디자인 적용 시 1인당 50% 할인", "대표자 1인이 전원 일괄 결제", "2인 합계 월 $3 · 연 $30 (1+1 효과)", "10인 팀 월 $15 · 연 $150"];

  const freeBtn = (() => {
    if (state.user && pro) return h("button", { class: "btn btn--ghost btn--wide", type: "button", disabled: true }, "프로 플랜에 포함");
    if (state.user) return h("button", { class: "btn btn--ghost btn--wide", type: "button", onclick: () => goHome() }, "내 명함으로 가기");
    return h("button", { class: "btn btn--ghost btn--wide", type: "button", id: "planFreeStart", onclick: () => showAuth({ lead: "무료로 내 명함을 만들려면 로그인해 주세요." }) }, "무료로 시작하기");
  })();
  const proBtn = pro
    ? h("button", { class: "btn btn--brass btn--wide", type: "button", id: "planProApply", disabled: true }, "프로 사용 중")
    : h("button", { class: "btn btn--brass btn--wide", type: "button", id: "planProApply", onclick: () => openPlanModal(null, "personal") }, "개인 프로 신청하기");
  const groupBtn = pro
    ? h("button", { class: "btn btn--brass btn--wide", type: "button", id: "planGroupApply", disabled: true }, "프로 사용 중")
    : h("button", { class: "btn btn--brass btn--wide", type: "button", id: "planGroupApply", onclick: () => openPlanModal(null, "group") }, "커플·듀오·단체 신청하기");

  section.append(h("div", { class: "plan-cards" },
    h("article", { class: "plan-card plan-card--free" },
      h("p", { class: "plan-card-label" }, "무료", h("span", null, "Free")),
      h("p", { class: "plan-price" }, "$0"),
      h("p", { class: "plan-price-sub" }, "평생 무료"),
      h("ul", { class: "plan-list" }, freeFeatures.map(t => h("li", null, t))),
      freeBtn),
    h("article", { class: "plan-card plan-card--pro" },
      h("p", { class: "plan-card-label" }, "개인 프로", h("span", null, "Personal Pro"), proPill()),
      h("p", { class: "plan-price" }, "월 $3"),
      h("p", { class: "plan-price-sub" }, "연 $30 (2개월분 무료) · 원화 약 3,900원대"),
      h("ul", { class: "plan-list" }, proFeatures.map(t => h("li", null, t))),
      proBtn),
    h("article", { class: "plan-card plan-card--group" },
      h("p", { class: "plan-card-label" }, "커플·듀오·단체", h("span", null, "Duo · Group"), h("span", { class: "group-pill" }, "50%")),
      h("p", { class: "plan-price" }, "1인당 월 $1.50"),
      h("p", { class: "plan-price-sub" }, "1인당 연 $15 · 원화 약 1,950원대"),
      h("ul", { class: "plan-list" }, groupFeatures.map(t => h("li", null, t))),
      groupBtn)));

  section.append(h("p", { class: "plan-group-note" },
    h("b", null, "커플·듀오·단체 50% 할인"), " — 2인 이상이 같은 디자인(동일 도안)으로 함께 쓰면 1인당 요금이 절반이 됩니다. 조건은 동일 디자인 적용과 대표자 1인의 일괄 결제이며, 신청 모달에서 인원수를 넣으면 합계가 자동 계산됩니다."));

  const rows = [
    ["가격", ["$0", "평생 무료"], ["개인 월 $3 · 연 $30", "2인 이상 1인당 월 $1.50 · 연 $15 (동일 디자인 50%)"]],
    ["도안", ["기본 테마 3종", "버건디 · 잉크 · 아이보리"], ["내 명함 이미지(앞·뒤) · 커스텀 색상 · 폰트 · 로고", null]],
    ["명함첩", ["최대 20명 (No.1~20)", null], ["무제한 (No.1~1,000+)", null]],
    ["하단 표시", ["Powered by 아티스트 명함", null], ["표시 제거", null]],
    ["PDF · 링크", ["외부 링크 3개", null], ["링크 12개 + PDF 첨부", null]]
  ];
  const cell = arr => h("td", null, arr[0], arr[1] ? h("span", null, arr[1]) : null);
  section.append(h("div", { class: "plan-table-wrap" },
    h("table", { class: "plan-table", "aria-label": "무료 · 프로 요금제 비교" },
      h("thead", null, h("tr", null,
        h("th", { scope: "col" }, "구분"),
        h("th", { scope: "col" }, "무료 ", h("small", null, "Free")),
        h("th", { scope: "col" }, "프로 ", h("small", null, "Pro")))),
      h("tbody", null, rows.map(r => h("tr", null,
        h("th", { scope: "row" }, r[0]), cell(r[1]), cell(r[2])))))));

  section.append(h("p", { class: "plan-fx-note", id: "planFxNote" }, "표시 금액은 미국 달러(USD) 기준입니다 · 원화 약 3,900원대(2인 이상 1인당 약 1,950원대) 수준으로 환율에 따라 달라집니다."));
  section.append(h("p", { class: "plan-beta", id: "planBetaNotice" }, PLAN_NOTICE_TEXT));
  section.append(h("p", { class: "plan-foot" }, "문의 · 신청: ", h("a", { href: "mailto:" + PRO_CONTACT_EMAIL }, PRO_CONTACT_EMAIL),
    " · 관리자 계정과 샘플 명함은 모든 기능을 제한 없이 사용합니다."));
  return section;
}

function selectedPlanBill() {
  const el = document.querySelector('input[name="planBill"]:checked');
  return el && el.value === "yearly" ? "yearly" : "monthly";
}
function selectedPlanKind() {
  const el = document.querySelector('input[name="planKind"]:checked');
  return el && el.value === "group" ? "group" : "personal";
}
function parseIntSeats() {
  const el = $("pmSeats");
  const raw = el ? parseInt(el.value, 10) : NaN;
  if (!isFinite(raw)) return GROUP_MIN_SEATS;
  return Math.min(GROUP_MAX_SEATS, Math.max(GROUP_MIN_SEATS, raw));
}
function planQuote() {
  const bill = selectedPlanBill();
  const kind = selectedPlanKind();
  const yearly = bill === "yearly";
  const isGroup = kind === "group";
  const seats = isGroup ? parseIntSeats() : 1;
  const perPerson = isGroup
    ? (yearly ? GROUP_PRICE_YEARLY : GROUP_PRICE_MONTHLY)
    : (yearly ? PRO_PRICE_YEARLY : PRO_PRICE_MONTHLY);
  const total = Math.round(perPerson * seats * 100) / 100;
  const per = yearly ? "연" : "월";
  return {
    bill, kind, isGroup, yearly, seats, perPerson, total,
    cycle: yearly ? "연간" : "월간",
    kindLabel: isGroup ? "커플·듀오·단체" : "개인 프로",
    kindLabelEn: isGroup ? "Duo · Group" : "Personal Pro",
    perPersonText: per + " " + usd(perPerson),
    totalText: per + " " + usd(total),
    saving: yearly ? "2개월분 무료" : ""
  };
}
function planApplication() {
  const q = planQuote();
  const val = id => { const el = $(id); return el ? el.value.trim() : ""; };
  const name = val("pmName"), email = val("pmEmail"), cardId = val("pmCard");
  const price = q.isGroup ? "1인당 " + q.perPersonText + " · 합계 " + q.totalText : q.perPersonText;
  const subject = "[아티스트 명함] 프로 신청 — " + q.kindLabel + " · " + (q.isGroup ? q.seats + "인 · " : "") + q.cycle + " (" + price + ")" + (name ? " · " + name : "");
  const lines = [
    "안녕하세요. 아티스트 명함 " + q.kindLabel + " 플랜을 신청합니다.",
    "",
    "· 플랜: " + q.kindLabel + " (" + q.kindLabelEn + ")" + (q.isGroup ? " — 2인 이상 · 동일 디자인 50% 할인" : "") + " · " + q.cycle
  ];
  if (q.isGroup) {
    lines.push(
      "· 인원수: " + q.seats + "인 (동일 디자인 적용 · 대표자 1인 일괄 결제)",
      "· 1인당 금액: " + q.perPersonText,
      "· 합계 금액: " + q.totalText + " (" + q.seats + "인 × " + usd(q.perPerson) + ")" + (q.yearly ? " · " + q.saving : "")
    );
  } else {
    lines.push("· 금액: " + q.perPersonText + (q.yearly ? " (" + q.saving + ")" : " (연간 결제 시 연 " + usd(PRO_PRICE_YEARLY) + " · " + "2개월분 무료" + ")"));
  }
  lines.push(
    "· 신청자 이름: " + (name || "(미입력)"),
    "· 이메일: " + (email || "(미입력)"),
    "· 명함 ID · 주소: " + (cardId || "(미입력)"),
    "· 신청 일시: " + new Date().toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }),
    "",
    "입금 안내를 회신해 주시면 확인 후 입금하겠습니다.",
    "감사합니다."
  );
  const body = lines.join("\n");
  return { bill: q.bill, kind: q.kind, quote: q, cycle: q.cycle, price, subject, body, mailto: "mailto:" + PRO_CONTACT_EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body) };
}
function syncPlanModal() {
  const q = planQuote();
  const app2 = planApplication();
  document.querySelectorAll(".kind-opt").forEach(o => o.classList.toggle("is-on", o.dataset.kind === q.kind));
  document.querySelectorAll(".bill-opt").forEach(o => o.classList.toggle("is-on", o.dataset.bill === q.bill));
  const seatsField = $("pmSeatsField"), seatsHint = $("pmSeatsHint"), seatsInput = $("pmSeats");
  if (seatsField) seatsField.hidden = !q.isGroup;
  if (seatsHint) seatsHint.hidden = !q.isGroup;
  if (seatsInput) {
    const raw = parseInt(seatsInput.value, 10);
    seatsInput.classList.toggle("is-invalid", q.isGroup && !(raw >= GROUP_MIN_SEATS && raw <= GROUP_MAX_SEATS));
  }
  const bm = $("pmBillMonthly"), by = $("pmBillYearly");
  if (bm) bm.textContent = q.isGroup ? "1인당 월 " + usd(GROUP_PRICE_MONTHLY) : "월 " + usd(PRO_PRICE_MONTHLY);
  if (by) by.textContent = q.isGroup ? "1인당 연 " + usd(GROUP_PRICE_YEARLY) : "연 " + usd(PRO_PRICE_YEARLY);
  const mail = $("pmMail");
  if (mail) mail.setAttribute("href", app2.mailto);
  const sum = $("pmSummary");
  if (sum) {
    sum.textContent = q.isGroup
      ? "선택한 플랜: 커플·듀오·단체 · " + q.cycle + " · " + q.seats + "인 · 1인당 " + q.perPersonText + " → 합계 " + q.totalText + (q.yearly ? " (" + q.saving + ")" : "")
      : "선택한 플랜: 개인 프로 · " + q.cycle + " · " + q.perPersonText + (q.yearly ? " (" + q.saving + ")" : "");
  }
}
function openPlanModal(bill, kind) {
  const modal = $("planModal");
  if (!modal) return;
  const me = state.user;
  const card = state.myCard;
  const nm = $("pmName"), em = $("pmEmail"), ci = $("pmCard");
  if (nm) nm.value = (me && ((me.displayName || "").trim() || (card && card.name) || "")) || (card && card.name) || "";
  if (em) em.value = (me && me.email) || (card && card.email) || "";
  if (ci) ci.value = card ? publicIdOf(card) : "";
  if (kind) {
    const k = kind === "group" ? "group" : "personal";
    document.querySelectorAll('input[name="planKind"]').forEach(r => { r.checked = r.value === k; });
    if (k === "group") { const seat = $("pmSeats"); if (seat) seat.value = String(GROUP_MIN_SEATS); }
  }
  if (bill) {
    document.querySelectorAll('input[name="planBill"]').forEach(r => { r.checked = r.value === (bill === "yearly" ? "yearly" : "monthly"); });
  }
  syncPlanModal();
  modal.hidden = false;
  const focus = $("pmName");
  if (focus) { try { focus.focus(); } catch { /* ignore */ } }
}
function closePlanModal() { const m = $("planModal"); if (m) m.hidden = true; }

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
    h("button", { class: "link-back", type: "button", onclick: () => goHome() }, "← 아티스트 명함")));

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
    bar.append(h("button", { class: "btn btn--outline btn--sm", type: "button", title: "내 명함첩", onclick: () => showBook("public") }, "명함첩", h("span", { class: "book-count tab-count" }, String(bookCount()))));
    bar.append(h("button", { class: "btn btn--outline btn--sm", type: "button", onclick: () => goHome({ tab: "inbox" }) }, "메시지함"));
  } else {
    bar.append(h("button", { class: "btn btn--outline btn--sm", type: "button", title: "내 명함첩", onclick: () => showBook("public") }, "명함첩", h("span", { class: "book-count tab-count" }, String(bookCount()))));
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
  maybeShowAddChoice(card);
}

/* ---------------------------------------------------------------------------
   Business card renderer
   --------------------------------------------------------------------------- */
function applyCardLook(root, card) {
  const theme = THEMES.some(t => t.id === card.theme) ? card.theme : "burgundy";
  root.dataset.theme = theme;
  if (FONTS.some(f => f.id === card.fontPreset)) root.dataset.font = card.fontPreset;
  if (isHex6(card.customBg) && isHex6(card.customText) && isHex6(card.customAccent)) {
    const bg = card.customBg, tx = card.customText, ac = card.customAccent;
    root.classList.add("bcard--custom");
    root.style.setProperty("--cb-bg", bg);
    root.style.setProperty("--cb-band-bg", "radial-gradient(105% 92% at 50% -6%, " + mixHex(bg, "#ffffff", 0.10) + " 0%, " + bg + " 42%, " + mixHex(bg, "#000000", 0.22) + " 100%)");
    root.style.setProperty("--cb-text", tx);
    root.style.setProperty("--cb-strong", tx);
    root.style.setProperty("--cb-muted", rgbaOf(tx, 0.68));
    root.style.setProperty("--cb-accent", ac);
    root.style.setProperty("--cb-accent-bright", mixHex(ac, "#ffffff", 0.28));
    root.style.setProperty("--cb-accent-deep", mixHex(ac, "#000000", 0.35));
    root.style.setProperty("--cb-line", rgbaOf(ac, 0.28));
    root.style.setProperty("--cb-line-soft", rgbaOf(ac, 0.14));
    root.style.setProperty("--cb-band-frame", rgbaOf(ac, 0.44));
    root.style.setProperty("--cb-band-top", ac);
    root.style.setProperty("--cb-band-ko", rgbaOf(tx, 0.82));
    root.style.setProperty("--cb-btn-bg", "linear-gradient(96deg, " + mixHex(ac, "#ffffff", 0.28) + " 0%, " + ac + " 55%, " + mixHex(ac, "#000000", 0.18) + " 100%)");
    root.style.setProperty("--cb-btn-fg", contrastFg(ac));
    root.style.setProperty("--cb-btn-border", rgbaOf(ac, 0.72));
    root.style.setProperty("--cb-ghost-border", rgbaOf(ac, 0.44));
    root.style.setProperty("--cb-ghost-hover-bg", rgbaOf(ac, 0.14));
    root.style.setProperty("--cb-sheet", rgbaOf(tx, 0.05));
    root.style.setProperty("--cb-msg-bg", rgbaOf(ac, 0.12));
    root.style.setProperty("--cb-foil-shadow", "none");
    root.style.borderColor = rgbaOf(ac, 0.36);
  }
  return root;
}

function buildCard(card, mode, opts) {
  opts = opts || {};
  const theme = THEMES.some(t => t.id === card.theme) ? card.theme : "burgundy";
  const front = (card.cardImageFront && card.cardImageFront.data) ? card.cardImageFront : null;
  const back = (card.cardImageBack && card.cardImageBack.data) ? card.cardImageBack : null;
  const isImageMode = card.cardMode === "image" && !!(front || back);
  const root = h("article", {
    class: "bcard" + (isImageMode ? " bcard--image" : ""),
    "data-theme": theme,
    "aria-label": (card.name || "명함") + " 디지털 명함"
  });
  applyCardLook(root, card);

  if (isImageMode) {
    /* 모드 A: 내 명함 이미지(앞·뒷면)로 HTML 명함 영역 대체 */
    const first = front || back;
    const imgEl = h("img", { class: "bcard-photo", src: first.data, alt: (card.name || "명함") + (front ? " 명함 앞면" : " 명함 뒷면") });
    const wrap = h("div", { class: "bcard-imgwrap" }, imgEl);
    if (front && back) {
      const tabs = h("div", { class: "bcard-flip", role: "tablist", "aria-label": "명함 앞·뒷면 보기" });
      const mk = (label, which, on) => {
        const b = h("button", { class: "flip-tab" + (on ? " is-active" : ""), type: "button", role: "tab", "aria-selected": on ? "true" : "false" }, label);
        b.addEventListener("click", () => {
          imgEl.src = which === "front" ? front.data : back.data;
          imgEl.alt = (card.name || "명함") + (which === "front" ? " 명함 앞면" : " 명함 뒷면");
          tabs.querySelectorAll(".flip-tab").forEach(x => { x.classList.remove("is-active"); x.setAttribute("aria-selected", "false"); });
          b.classList.add("is-active"); b.setAttribute("aria-selected", "true");
        });
        return b;
      };
      tabs.append(mk("앞면", "front", true), mk("뒷면", "back", false));
      wrap.append(tabs);
    }
    root.append(wrap);
  } else {
    /* 모드 B: 직접 디자인 — 이름 판(band) + 로고 */
    const bandTop = (card.bandTop || card.org || "아티스트 명함").trim();
    const bandMain = (card.nameEn || card.name || "").trim();
    const bandSub = (card.nameEn && card.name) ? card.name : "";
    const logo = (card.logoImage && card.logoImage.data) ? card.logoImage : null;
    root.append(h("header", { class: "bcard-band" },
      h("div", { class: "bcard-band-inner" },
        logo ? h("div", { class: "bcard-logo" }, h("img", { src: logo.data, alt: (card.name || "명함") + " 로고" })) : null,
        h("p", { class: "band-top" }, bandTop),
        h("span", { class: "band-rule", "aria-hidden": "true" }),
        h("p", { class: "band-main" }, h("span", { class: "foil" }, bandMain)),
        bandSub ? h("p", { class: "band-sub" }, bandSub) : null
      )
    ));
  }

  const body = h("div", { class: "bcard-body" });
  if (!isImageMode) {
    body.append(h("p", { class: "bcard-eyebrow" }, "Digital Business Card"));
    body.append(h("h1", { class: "bcard-name" }, card.name || ""));
    if (card.nameEn) body.append(h("p", { class: "bcard-en" }, card.nameEn));
    if (card.title) body.append(h("p", { class: "bcard-title" }, card.title));
    if (card.roles) body.append(h("p", { class: "bcard-roles" }, card.roles));
    if (card.org) body.append(h("p", { class: "bcard-org" }, card.org));
    if (card.tagline) body.append(h("p", { class: "bcard-tagline" }, card.tagline));
  } else {
    body.append(h("p", { class: "bcard-eyebrow" }, "Artist Card · " + (card.name || "")));
  }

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

  /* Public materials: attached PDF + links (PDF → 인앱 뷰어, 외부 링크 → 새 창) */
  const links = Array.isArray(card.links) ? card.links.filter(l => l && safeUrl(l.url)) : [];
  const pdf = (card.pdf && card.pdf.data) ? card.pdf : null;
  if (links.length || pdf) {
    const rows = h("div", { class: "brows" });
    if (pdf) {
      const pdfName = pdf.name || "attachment.pdf";
      rows.append(h("a", { class: "brow brow--pdf", href: pdf.data, title: "앱에서 PDF 보기",
        onclick: e => { e.preventDefault(); openPdfViewer(pdf.data, "첨부 PDF · " + pdfName, { downloadName: pdfName }); } },
        h("span", { class: "brow-main" },
          h("span", { class: "brow-title" }, "첨부 PDF · " + pdfName),
          h("span", { class: "brow-meta" }, "PDF · " + fmtBytes(pdf.size) + " · 앱에서 보기")),
        h("span", { class: "brow-arrow", "aria-hidden": "true" }, "›")));
    }
    links.forEach(l => {
      const url = safeUrl(l.url);
      const title = l.label || hostOf(url);
      if (isPdfUrl(url)) {
        rows.append(h("a", { class: "brow brow--pdf", href: url, title: "앱에서 PDF 보기",
          onclick: e => { e.preventDefault(); openPdfViewer(url, title, { downloadName: pdfTitleFromUrl(url) }); } },
          h("span", { class: "brow-main" },
            h("span", { class: "brow-title" }, title),
            h("span", { class: "brow-meta" }, "PDF · 앱에서 보기 · " + hostOf(url))),
          h("span", { class: "brow-arrow", "aria-hidden": "true" }, "›")));
      } else {
        rows.append(h("a", { class: "brow brow--ext", href: url, target: "_blank", rel: "noopener noreferrer", title: "새 창에서 열기" },
          h("span", { class: "brow-main" },
            h("span", { class: "brow-title" }, title),
            h("span", { class: "brow-meta" }, "외부 링크 · " + hostOf(url))),
          h("span", { class: "brow-arrow", "aria-hidden": "true" }, "↗")));
      }
    });
    body.append(h("section", { class: "bsec" },
      h("p", { class: "bsec-label" }, "공개 자료"),
      h("p", { class: "bsec-hint" }, "PDF는 이 화면에서 바로 보고, 인스타그램·유튜브 같은 외부 링크(↗)는 새 창에서 열립니다."),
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

  /* 무료 플랜 하단 표시 — 프로·샘플·관리자 제외 */
  if (!cardIsPro(card, mode)) {
    body.append(h("p", { class: "bcard-powered", id: "bcardPowered" }, "Powered by ", h("a", { href: BASE_URL }, "아티스트 명함")));
  }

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
  updateStandaloneAuthNotice();
  window.scrollTo({ top: 0 });
}

/* 홈 화면 앱(iOS standalone)에서는 Apple 정책·ITP 때문에 Google 로그인(popup·redirect)이 막힌다.
   로그인 화면에 이메일 로그인·Safari 열기 안내를 띄운다. */
const GOOGLE_BLOCKED_MSG = "Google 로그인이 차단되었습니다. 이메일 로그인을 이용해 주세요.";
function standaloneAuthGuide() {
  return isStandaloneMode() ? " 홈 화면 앱에서는 Safari에서 열어 Google 로그인해 주세요." : "";
}
function updateStandaloneAuthNotice() {
  const box = $("authStandalone");
  if (!box) return;
  const standalone = isStandaloneMode();
  box.hidden = !standalone;
  if (!standalone) return;
  const url = location.href;
  const openBtn = $("authOpenSafari");
  if (openBtn) {
    // iOS 홈 화면 앱에서는 x-safari-https:// 로 Safari를 열 수 있다. 그 외에는 새 창으로 같은 주소를 연다.
    if (isIOS()) openBtn.setAttribute("href", "x-safari-" + url);
    else { openBtn.setAttribute("href", url); openBtn.setAttribute("target", "_blank"); openBtn.setAttribute("rel", "noopener noreferrer"); }
  }
  const copyBtn = $("authCopyUrl");
  if (copyBtn) copyBtn.onclick = () => copyText(url, ok => say(ok ? "주소를 복사했습니다 · Safari에 붙여넣어 열어 주세요" : "주소를 복사하지 못했습니다"));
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
  // 다만 홈 화면 앱(standalone)에서는 둘 다 막히므로 안내만 띄운다.
  const blocked = GOOGLE_BLOCKED_MSG + standaloneAuthGuide();
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = err && err.code;
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      if (!isStandaloneMode()) {
        try { await signInWithRedirect(auth, provider); return; }
        catch (e2) { /* 아래 공통 안내 */ }
      }
      showAuthMsg(blocked);
      return;
    }
    showAuthMsg(blocked);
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
  refreshPlanSurfaces();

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
  if (state.view === "book") { renderBook($("bookHost")); updateBookCounts(); return; }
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
    refreshPlanSurfaces();
    if (state.view === "dash" && state.dashTab === "card") renderDashCard();
    if (state.view === "dash" && state.dashTab === "book") renderBook($("dashBookPanel"));
    if (state.view === "dash" && state.dashTab === "plan") renderPlansPanel($("dashPlanPanel"));
    if (state.view === "book") renderBook($("bookHost"));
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
  $("dashBookPanel").hidden = tab !== "book";
  $("dashInboxPanel").hidden = tab !== "inbox";
  if ($("dashPlanPanel")) $("dashPlanPanel").hidden = tab !== "plan";
  updateBookCounts();
  if (tab === "card") renderDashCard();
  else if (tab === "book") renderBook($("dashBookPanel"));
  else if (tab === "plan") renderPlansPanel($("dashPlanPanel"));
  else renderInbox();
}

/* 명함 도안 → 명함 수정 순서: 버튼에 맞는 편집 구역으로 바로 이동 */
function openEditorAt(where) {
  state.editing = true;
  renderDashCard();
  const target = where === "design" ? "edSecDesign" : "edSecBasic";
  requestAnimationFrame(() => {
    const el = $(target);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    try { el.setAttribute("tabindex", "-1"); el.focus({ preventScroll: true }); } catch { /* ignore */ }
  });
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
      h("button", { class: "btn btn--brass btn--sm", type: "button", id: "dashEditDesign", onclick: () => openEditorAt("design") }, "명함 도안"),
      h("button", { class: "btn btn--ghost btn--sm", type: "button", id: "dashEditBasic", onclick: () => openEditorAt("basic") }, "명함 수정"))));

  const grid = h("div", { class: "dash-grid" });
  grid.append(buildSharePanel(card));
  grid.append(buildCard(card, "owner", {
    onEdit: () => { state.editing = true; renderDashCard(); window.scrollTo({ top: 0, behavior: "smooth" }); },
    onInbox: () => setDashTab("inbox")
  }));
  host.append(grid);
}

/* ---------- Share panel (문자 · 메일 · 공유 · 1:1 메시지 · vCard · QR) ---------- */
function buildSharePanel(card) {
  const url = cardPublicUrl(card);
  const panel = h("section", { class: "share-panel", "aria-label": "명함 보내기" });
  panel.append(h("p", { class: "panel-label" }, "명함 보내기"));

  const copyTop = h("button", { class: "btn btn--outline btn--sm", type: "button" }, "복사");
  copyTop.addEventListener("click", () => copyText(url, ok => say(ok ? "명함 링크를 복사했습니다" : "링크를 복사하지 못했습니다")));
  panel.append(h("div", { class: "share-url-row" }, h("code", { class: "share-url" }, url), copyTop));

  const toInput = h("input", { type: "text", id: "shareTo", placeholder: "전화번호 또는 이메일", "aria-label": "받는 분 전화번호 또는 이메일", autocomplete: "off", inputmode: "email" });
  const nameInput = h("input", { type: "text", id: "shareName", placeholder: "받는 분 성함 (선택)", "aria-label": "받는 분 성함 (선택)", maxlength: "30", autocomplete: "off" });
  panel.append(h("div", { class: "share-fields" }, toInput, nameInput));

  const msgBox = h("textarea", { id: "shareMsg", rows: "6", maxlength: "1000", "aria-label": "보낼 문구 (직접 고칠 수 있어요)" });
  const resetMsg = h("button", { class: "link-btn", type: "button", id: "shareMsgReset" }, "문구 초기화");
  panel.append(h("div", { class: "share-msg-wrap" },
    h("div", { class: "share-msg-head" }, h("label", { for: "shareMsg" }, "보낼 문구 · 직접 고칠 수 있어요 (명함 링크 포함)"), resetMsg),
    msgBox));

  const smsA = h("a", { class: "btn btn--brass is-off", id: "shareSms", href: "#", role: "button" }, "문자 보내기");
  const mailA = h("a", { class: "btn btn--ghost is-off", id: "shareMail", href: "#", role: "button" }, "메일로 보내기");
  const shareB = h("button", { class: "btn btn--ghost", id: "shareSheet", type: "button" }, "공유 시트");
  const copyB = h("button", { class: "btn btn--ghost", id: "shareCopy", type: "button" }, "링크 복사");
  panel.append(h("div", { class: "share-btns" }, smsA, mailA, shareB));
  panel.append(h("div", { class: "share-btns share-btns--2" }, copyB));

  let msgDirty = false;
  function templateBody() {
    const n = nameInput.value.trim().replace(/님$/, "");
    const who = card.name || "아티스트";
    const lines = [(n ? n + "님, 안녕하세요." : "안녕하세요."), who + "입니다. 디지털 명함을 보내드립니다."];
    lines.push(url);
    if (card.org) lines.push(card.org);
    return lines.join("\n");
  }
  function kind() {
    const v = toInput.value.trim();
    if (!v) return { kind: "none" };
    if (v.includes("@")) return isEmail(v) ? { kind: "email", value: v } : { kind: "bad" };
    return isPhone(v) ? { kind: "phone", value: v } : { kind: "bad" };
  }
  function syncShare() {
    const k = kind();
    const body = msgBox.value.trim() ? msgBox.value : templateBody();
    if (k.kind === "phone") {
      smsA.setAttribute("href", smsHrefFor(k.value, body));
      smsA.classList.remove("is-off");
    } else {
      smsA.setAttribute("href", "#");
      smsA.classList.add("is-off");
    }
    if (k.kind === "email") {
      const subject = (card.name || "") + " 디지털 명함" + (card.org ? " · " + card.org : "");
      let mailBody = body;
      if (!msgDirty) {
        mailBody += "\n";
        if (card.phone) mailBody += "\n전화: " + card.phone;
        if (card.email) mailBody += "\n이메일: " + card.email;
        if (card.tagline) mailBody += "\n" + card.tagline;
      }
      mailA.setAttribute("href", "mailto:" + k.value + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(mailBody));
      mailA.classList.remove("is-off");
    } else {
      mailA.setAttribute("href", "#");
      mailA.classList.add("is-off");
    }
  }
  function refreshTemplate(force) {
    if (force) msgDirty = false;
    if (!msgDirty) msgBox.value = templateBody();
    syncShare();
  }
  toInput.addEventListener("input", () => refreshTemplate(false));
  nameInput.addEventListener("input", () => refreshTemplate(false));
  msgBox.addEventListener("input", () => { msgDirty = true; syncShare(); });
  resetMsg.addEventListener("click", () => { refreshTemplate(true); say("보낼 문구를 초기 문구로 되돌렸습니다"); });
  smsA.addEventListener("click", e => { if (smsA.classList.contains("is-off")) { e.preventDefault(); say("받는 분 전화번호를 입력해 주세요. (숫자 9~13자리)"); } });
  mailA.addEventListener("click", e => { if (mailA.classList.contains("is-off")) { e.preventDefault(); say("받는 분 이메일 주소를 입력해 주세요."); } });
  copyB.addEventListener("click", () => copyText(url, ok => say(ok ? "명함 링크를 복사했습니다" : "링크를 복사하지 못했습니다")));
  shareB.addEventListener("click", async () => {
    const body = msgBox.value.trim() || templateBody();
    if (navigator.share) {
      try { await navigator.share({ title: (card.name || "") + " 디지털 명함", text: body, url }); return; }
      catch (err) { if (err && err.name === "AbortError") return; }
    }
    copyText(body, ok => say(ok ? "공유 문구와 링크를 복사했습니다" : "공유하지 못했습니다"));
  });
  refreshTemplate(true);

  const vcfBtn = h("button", { class: "btn btn--ghost", type: "button" }, "연락처 저장 (.vcf)");
  vcfBtn.addEventListener("click", () => { downloadVcf(card); say("연락처 파일(.vcf)을 저장했습니다"); });
  const qrBtn = h("button", { class: "btn btn--ghost", type: "button" }, "QR 코드");
  qrBtn.addEventListener("click", () => openQr(card));
  const inboxBtn = h("button", { class: "btn btn--ghost", type: "button", title: "명함을 받은 분과의 1:1 대화" }, "1:1 메시지함");
  inboxBtn.addEventListener("click", () => setDashTab("inbox"));

  panel.append(h("p", { class: "share-to-phone" }, "문자 앱은 이 기기의 문자 앱에서 열립니다(iOS·Android 형식 자동 구분). 웹에서의 자동 백그라운드 발송은 유료 문자 API 연동이 필요해 추후 옵션입니다."));
  panel.append(h("div", { class: "share-tools" }, vcfBtn, qrBtn, inboxBtn));
  panel.append(h("p", { class: "share-foot" }, "받는 분이 명함의 「메시지 · 파일 보내기」로 답장하면 「1:1 메시지함」으로 도착합니다. 입력한 전화번호·이메일은 저장되지 않습니다."));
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
  const isPro = currentPlan() === PLAN_PRO;
  pendingProNotice = "";
  editorPdf = (card.pdf && card.pdf.data) ? { name: card.pdf.name, size: card.pdf.size, data: card.pdf.data } : null;

  const themeId = THEMES.some(t => t.id === card.theme) ? card.theme : "burgundy";
  const baseColors = THEME_COLORS[themeId] || THEME_COLORS.burgundy;
  const look = {
    cardMode: card.cardMode === "image" ? "image" : "design",
    theme: themeId,
    customBg: isHex6(card.customBg) ? card.customBg : baseColors.bg,
    customText: isHex6(card.customText) ? card.customText : baseColors.text,
    customAccent: isHex6(card.customAccent) ? card.customAccent : baseColors.accent,
    fontPreset: FONTS.some(f => f.id === card.fontPreset) ? card.fontPreset : "elegant",
    logoImage: (card.logoImage && card.logoImage.data) ? { name: card.logoImage.name || "logo", size: Number(card.logoImage.size) || bytesOfDataUrl(card.logoImage.data), data: card.logoImage.data } : null,
    cardImageFront: (card.cardImageFront && card.cardImageFront.data) ? { name: card.cardImageFront.name || "front.jpg", size: Number(card.cardImageFront.size) || bytesOfDataUrl(card.cardImageFront.data), data: card.cardImageFront.data, width: card.cardImageFront.width || 0, height: card.cardImageFront.height || 0 } : null,
    cardImageBack: (card.cardImageBack && card.cardImageBack.data) ? { name: card.cardImageBack.name || "back.jpg", size: Number(card.cardImageBack.size) || bytesOfDataUrl(card.cardImageBack.data), data: card.cardImageBack.data, width: card.cardImageBack.width || 0, height: card.cardImageBack.height || 0 } : null
  };
  editorLook = look;

  host.append(h("div", { class: "dp-head" },
    h("div", null,
      h("h2", { class: "dp-title" }, isNew ? "내 명함 만들기" : "명함 수정"),
      h("p", { class: "dp-sub" }, isNew
        ? "먼저 명함 도안을 고른 뒤 기본 정보를 입력하고 「명함 만들기」를 누르면 고유 주소가 발급됩니다."
        : "명함 도안을 먼저 고르고 기본 정보를 고친 뒤 저장하면 공개 명함에 바로 반영됩니다.")),
    !isNew ? h("div", { class: "dp-actions" },
      h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { state.editing = false; renderDashCard(); } }, "취소")) : null));

  const form = h("form", { class: "editor", id: "cardForm", novalidate: true });
  const main = h("div", { class: "editor-main" });
  form.append(main);

  /* 현재 플랜 · 프로 안내 */
  const planLine = h("div", { class: "ed-plan-line" + (isPro ? " is-pro" : ""), id: "edPlanLine" },
    h("span", { class: "ed-plan-now" }, "현재 플랜 ", h("b", null, isPro ? "프로 (Pro)" : "무료 (Free)")),
    h("span", { class: "ed-plan-note" }, isPro
      ? "모든 기능을 사용할 수 있습니다."
      : "무료 플랜은 기본 테마 3종 · 외부 링크 3개 · PDF 미첨부로 저장됩니다. 프로 전용 항목은 미리보기로 체험해 볼 수 있습니다."),
    !isPro ? h("button", { class: "link-btn", type: "button", onclick: () => openPlanModal() }, "프로 신청하기") : null);
  const proNotice = h("div", { class: "pro-notice", id: "edProNotice", role: "status", hidden: true },
    proPill(),
    h("span", { class: "pro-notice-text" }),
    h("button", { class: "btn btn--brass btn--sm", type: "button", onclick: () => openPlanModal() }, "프로 신청하기"));
  main.append(planLine, proNotice);

  /* 2. 기본 정보 (명함 도안 다음에 배치) */
  const sec1 = h("section", { class: "ed-section", id: "edSecBasic" },
    h("p", { class: "ed-title" }, "기본 정보", h("span", null, "이름 · 직함 · 연락처 · 소개")),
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

  /* 1. 명함 도안 — 모드 A(내 명함 이미지) · 모드 B(직접 디자인: 프리셋 + 색상 + 폰트 + 로고) */
  const modePicker = h("div", { class: "mode-picker", role: "radiogroup", "aria-label": "명함 도안 방식" });
  CARD_MODES.forEach(m => {
    const radio = h("input", { type: "radio", name: "cfMode", value: m.id });
    radio.checked = m.id === look.cardMode;
    const opt = h("label", { class: "mode-opt" + (m.id === look.cardMode ? " is-selected" : "") }, radio, h("b", null, m.name, (!isPro && m.id === "image") ? proPill() : null), h("span", null, m.desc));
    radio.addEventListener("change", () => {
      look.cardMode = m.id;
      modePicker.querySelectorAll(".mode-opt").forEach(o => o.classList.remove("is-selected"));
      opt.classList.add("is-selected");
      syncModePanels();
      if (m.id === "image") proHintFeature("내 명함 이미지 도안");
    });
    modePicker.append(opt);
  });

  /* 모드 B 패널 — 프리셋 테마 + 색상 + 폰트 + 로고 */
  const themePicker = h("div", { class: "theme-picker", role: "radiogroup", "aria-label": "프리셋 테마" });
  const colorInputs = {
    bg: h("input", { type: "color", id: "cfBg", value: look.customBg, "aria-label": "배경색" }),
    text: h("input", { type: "color", id: "cfText", value: look.customText, "aria-label": "글자색" }),
    accent: h("input", { type: "color", id: "cfAccent", value: look.customAccent, "aria-label": "강조색" })
  };
  const colorCodes = { bg: h("code"), text: h("code"), accent: h("code") };
  function paintColorCodes() { colorCodes.bg.textContent = look.customBg; colorCodes.text.textContent = look.customText; colorCodes.accent.textContent = look.customAccent; }
  const swatchRow = h("div", { class: "swatch-row", role: "group", "aria-label": "추천 색 조합" });
  function paintSwatches() {
    swatchRow.querySelectorAll(".swatch-chip").forEach(c => c.classList.toggle("is-on", c.dataset.bg === look.customBg && c.dataset.accent === look.customAccent));
  }
  function applyTheme(id, fromUser) {
    look.theme = id;
    themePicker.querySelectorAll(".theme-opt").forEach(o => o.classList.toggle("is-selected", o.dataset.theme === id));
    themePicker.querySelectorAll('input[name="cfTheme"]').forEach(r => { r.checked = r.value === id; });
    if (fromUser) {
      const c = THEME_COLORS[id];
      look.customBg = c.bg; look.customText = c.text; look.customAccent = c.accent;
      colorInputs.bg.value = c.bg; colorInputs.text.value = c.text; colorInputs.accent.value = c.accent;
      paintColorCodes(); paintSwatches();
    }
    refreshEditorPreview();
  }
  THEMES.forEach(t => {
    const radio = h("input", { type: "radio", name: "cfTheme", value: t.id });
    radio.checked = t.id === look.theme;
    const opt = h("label", { class: "theme-opt" + (t.id === look.theme ? " is-selected" : ""), "data-theme": t.id },
      radio,
      h("span", { class: "theme-swatch theme-swatch--" + t.id, "aria-hidden": "true" }, h("i", { class: "sw-band" }), h("i", { class: "sw-body" })),
      h("span", null, h("span", { class: "theme-name" }, t.name), h("span", { class: "theme-desc" }, t.desc)));
    radio.addEventListener("change", () => applyTheme(t.id, true));
    themePicker.append(opt);
  });
  COLOR_PRESETS.forEach(p => {
    const chip = h("button", { class: "swatch-chip", type: "button", "data-bg": p.bg, "data-accent": p.accent },
      h("span", { class: "sw-dots", "aria-hidden": "true" },
        h("i", { style: "background:" + p.bg }), h("i", { style: "background:" + p.text }), h("i", { style: "background:" + p.accent })),
      p.name);
    chip.addEventListener("click", () => {
      look.theme = p.theme;
      look.customBg = p.bg; look.customText = p.text; look.customAccent = p.accent;
      colorInputs.bg.value = p.bg; colorInputs.text.value = p.text; colorInputs.accent.value = p.accent;
      themePicker.querySelectorAll(".theme-opt").forEach(o => o.classList.toggle("is-selected", o.dataset.theme === p.theme));
      themePicker.querySelectorAll('input[name="cfTheme"]').forEach(r => { r.checked = r.value === p.theme; });
      paintColorCodes(); paintSwatches(); refreshEditorPreview();
      if (isCustomColorFor(p.theme, p.bg, p.text, p.accent)) proHintFeature("커스텀 색상");
    });
    swatchRow.append(chip);
  });
  [["bg", "배경색", "customBg"], ["text", "글자색", "customText"], ["accent", "강조색", "customAccent"]].forEach(([k, label, prop]) => {
    colorInputs[k].addEventListener("input", () => {
      look[prop] = colorInputs[k].value;
      colorCodes[k].textContent = look[prop];
      paintSwatches();
      refreshEditorPreview();
      if (isCustomColorFor(look.theme, look.customBg, look.customText, look.customAccent)) proHintFeature("커스텀 색상");
    });
  });
  const colorGrid = h("div", { class: "color-grid" },
    h("label", { class: "color-field" }, h("span", null, "배경색"), colorInputs.bg, colorCodes.bg),
    h("label", { class: "color-field" }, h("span", null, "글자색"), colorInputs.text, colorCodes.text),
    h("label", { class: "color-field" }, h("span", null, "강조색"), colorInputs.accent, colorCodes.accent));

  const fontPicker = h("div", { class: "font-picker", role: "radiogroup", "aria-label": "폰트" });
  FONTS.forEach(f => {
    const radio = h("input", { type: "radio", name: "cfFont", value: f.id });
    radio.checked = f.id === look.fontPreset;
    const fam = f.nameFont === "Pretendard" ? "Pretendard, sans-serif" : f.nameFont + ", serif";
    const opt = h("label", { class: "font-opt" + (f.id === look.fontPreset ? " is-selected" : "") }, radio,
      h("span", { class: "font-sample", style: "font-family:" + fam }, "가나다 ABC"),
      h("b", null, f.name), h("span", null, f.desc));
    radio.addEventListener("change", () => {
      look.fontPreset = f.id;
      fontPicker.querySelectorAll(".font-opt").forEach(o => o.classList.remove("is-selected"));
      opt.classList.add("is-selected");
      refreshEditorPreview();
      if (f.id !== "elegant") proHintFeature("폰트 선택");
    });
    fontPicker.append(opt);
  });

  /* 로고 · 이미지 업로드 상태 표시 */
  function paintUpload(statusEl, img, label, onRemove) {
    clear(statusEl);
    if (img) {
      const rm = h("button", { class: "link-btn", type: "button" }, "삭제");
      rm.addEventListener("click", onRemove);
      statusEl.append(h("div", { class: "upload-file" },
        h("img", { class: "upload-thumb" + (label === "로고" ? "" : " upload-thumb--wide"), src: img.data, alt: label + " 미리보기" }),
        h("div", { class: "upload-meta" },
          h("b", null, img.name || label),
          h("span", null, fmtBytes(img.size) + (img.width ? " · " + img.width + "×" + img.height : "") + (label === "로고" ? " · 명함 상단 중앙" : ""))),
        rm));
    } else {
      statusEl.append(h("p", { class: "upload-empty" }, label === "로고" ? "선택한 로고가 없습니다." : "불러온 이미지가 없습니다."));
    }
  }
  const logoPick = h("input", { id: "cfLogo", type: "file", accept: "image/png,image/jpeg,image/webp,image/svg+xml", hidden: true });
  logoPick.addEventListener("change", onLogoPick);
  const logoStatus = h("div", { id: "logoStatus" });
  function paintLogoStatus() {
    paintUpload(logoStatus, look.logoImage, "로고", () => {
      look.logoImage = null;
      const inp = $("cfLogo"); if (inp) inp.value = "";
      paintLogoStatus(); refreshEditorPreview(); say("로고를 삭제했습니다");
    });
  }
  const logoBox = h("div", { class: "upload-box" },
    h("div", { class: "upload-head" },
      h("span", { class: "field-label" }, "로고 이미지", h("em", null, "선택 · PNG · JPG · SVG"), !isPro ? proPill() : null),
      h("label", { class: "btn btn--ghost btn--sm pdf-pick", for: "cfLogo" }, "로고 선택"), logoPick),
    logoStatus,
    h("p", { class: "field-hint" }, "투명 배경 PNG·WebP를 권장합니다. 자동으로 320px 이하·약 50KB 이내로 압축해 명함 상단 중앙에 표시합니다."));

  const designPanel = h("div", { class: "mode-panel", "data-panel": "design" },
    h("div", { class: "mode-block" }, h("p", { class: "mode-sub" }, "프리셋 테마"), themePicker),
    h("div", { class: "mode-block" }, h("p", { class: "mode-sub" }, "색상 직접 선택", !isPro ? proPill() : null), colorGrid, swatchRow),
    h("div", { class: "mode-block" }, h("p", { class: "mode-sub" }, "폰트", !isPro ? proPill() : null), fontPicker),
    h("div", { class: "mode-block" }, h("p", { class: "mode-sub" }, "로고", !isPro ? proPill() : null), logoBox));

  /* 모드 A 패널 — 앞·뒷면 이미지 */
  const frontPick = h("input", { id: "cfFront", type: "file", accept: "image/*", hidden: true });
  frontPick.addEventListener("change", e => onCardImagePick(e, "front"));
  const backPick = h("input", { id: "cfBack", type: "file", accept: "image/*", hidden: true });
  backPick.addEventListener("change", e => onCardImagePick(e, "back"));
  const frontStatus = h("div", { id: "frontStatus" });
  const backStatus = h("div", { id: "backStatus" });
  function paintFrontStatus() {
    paintUpload(frontStatus, look.cardImageFront, "앞면", () => {
      look.cardImageFront = null;
      const inp = $("cfFront"); if (inp) inp.value = "";
      paintFrontStatus(); refreshEditorPreview(); say("앞면 이미지를 삭제했습니다");
    });
  }
  function paintBackStatus() {
    paintUpload(backStatus, look.cardImageBack, "뒷면", () => {
      look.cardImageBack = null;
      const inp = $("cfBack"); if (inp) inp.value = "";
      paintBackStatus(); refreshEditorPreview(); say("뒷면 이미지를 삭제했습니다");
    });
  }
  const imagePanel = h("div", { class: "mode-panel", "data-panel": "image", hidden: true },
    h("div", { class: "cardimg-grid" },
      h("div", { class: "upload-box" },
        h("div", { class: "upload-head" }, h("span", { class: "field-label" }, "앞면 이미지", h("em", null, "필수")),
          h("label", { class: "btn btn--ghost btn--sm pdf-pick", for: "cfFront" }, "앞면 선택"), frontPick),
        frontStatus),
      h("div", { class: "upload-box" },
        h("div", { class: "upload-head" }, h("span", { class: "field-label" }, "뒷면 이미지", h("em", null, "선택")),
          h("label", { class: "btn btn--ghost btn--sm pdf-pick", for: "cfBack" }, "뒷면 선택"), backPick),
        backStatus)),
    h("p", { class: "field-hint" }, "긴 변 960px · JPEG로 자동 압축합니다(data URL 약 140KB 이내). 명함 이미지를 불러오면 명함의 사진·이름 영역이 이미지로 대체되고, 전화·메일·연락처 저장 버튼과 공개 자료는 그대로 아래에 표시됩니다. 앞면·뒷면을 모두 넣으면 명함 안에서 전환할 수 있습니다."));

  function syncModePanels() {
    designPanel.hidden = look.cardMode !== "design";
    imagePanel.hidden = look.cardMode !== "image";
    refreshEditorPreview();
  }

  main.append(h("section", { class: "ed-section", id: "edSecDesign" },
    h("p", { class: "ed-title" }, "명함 도안", h("span", null, "1 · 내 명함 이미지 또는 색상 · 폰트 · 로고 직접 선택")),
    modePicker, designPanel, imagePanel));
  main.append(sec1);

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
    refreshEditorPreview();
    if (!isPro && linkRows.querySelectorAll(".link-row").length > FREE_LINKS_MAX) proHintFeature("외부 링크 " + FREE_LINKS_MAX + "개 초과");
  });

  const pdfPick = h("input", { id: "cfPdf", type: "file", accept: ".pdf,application/pdf", hidden: true });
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
      rm.addEventListener("click", () => { editorPdf = null; const inp = $("cfPdf"); if (inp) inp.value = ""; paintPdfStatus(); refreshEditorPreview(); });
      pdfStatus.append(h("div", { class: "pdf-file" }, h("b", null, editorPdf.name), h("span", null, "PDF · " + fmtBytes(editorPdf.size)), rm));
    } else {
      pdfStatus.append(h("p", { class: "field-hint" }, "첨부된 PDF가 없습니다."));
    }
  }
  paintPdfStatus();

  main.append(h("section", { class: "ed-section" },
    h("p", { class: "ed-title" }, "CV · 포트폴리오", h("span", null, "약력 요약 · 외부 링크 · PDF 첨부")),
    h("div", { class: "ed-grid" },
      cvField,
      h("div", { class: "field" },
        h("span", { class: "field-label" }, "외부 링크", h("em", null, "PDF · 유튜브 · 인스타그램 · 블로그"), !isPro ? proPill() : null),
        linkRows,
        addLinkBtn),
      h("div", { class: "field" },
        h("span", { class: "field-label" }, "소용량 PDF 첨부", h("em", null, "선택 · 500KB 이하"), !isPro ? proPill() : null),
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
  main.append(h("section", { class: "ed-section" },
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
  main.append(actions, msg);

  /* 실시간 미리보기 */
  const previewHost = h("div", { id: "edPreview", class: "ed-preview" });
  form.append(h("aside", { class: "editor-preview", "aria-label": "명함 미리보기" },
    h("p", { class: "ed-title" }, "실시간 미리보기"),
    previewHost,
    h("p", { class: "field-hint" }, "모드·이미지·색상·폰트·로고를 바꾸면 바로 반영됩니다.")));

  form.addEventListener("submit", onCardSubmit);
  form.addEventListener("input", refreshEditorPreview);
  form.addEventListener("change", refreshEditorPreview);

  editorPaint = { logo: paintLogoStatus, front: paintFrontStatus, back: paintBackStatus, refresh: refreshEditorPreview };
  host.append(form);

  paintColorCodes(); paintSwatches(); paintLogoStatus(); paintFrontStatus(); paintBackStatus();
  syncModePanels();
}

function collectEditorLinks() {
  const links = [];
  document.querySelectorAll("#linkRows .link-row").forEach(row => {
    const lab = row.querySelector(".lr-label");
    const urlEl = row.querySelector(".lr-url");
    if (!lab || !urlEl) return;
    const l = lab.value.trim(), u = urlEl.value.trim();
    if (!l && !u) return;
    const su = safeUrl(u);
    if (su) links.push({ label: (l || hostOf(su)).slice(0, 60), url: su.slice(0, 500) });
  });
  return links;
}
function readEditorCard() {
  const look = editorLook || {};
  const val = id => { const el = $(id); return el ? el.value.trim() : ""; };
  return Object.assign({}, state.myCard || {}, {
    name: val("cfName"), nameEn: val("cfNameEn"), title: val("cfTitle"), roles: val("cfRoles"), org: val("cfOrg"),
    phone: val("cfPhone"), email: val("cfEmail"), tagline: val("cfTagline"), cvSummary: val("cfCv"), slug: val("cfSlug").toLowerCase(),
    links: collectEditorLinks(),
    pdf: editorPdf ? { name: editorPdf.name, size: editorPdf.size, data: editorPdf.data } : null,
    theme: look.theme || "burgundy", cardMode: look.cardMode || "design",
    customBg: look.customBg, customText: look.customText, customAccent: look.customAccent,
    fontPreset: look.fontPreset, logoImage: look.logoImage,
    cardImageFront: look.cardImageFront, cardImageBack: look.cardImageBack
  });
}
function refreshEditorPreview() {
  if (previewRaf) return;
  previewRaf = requestAnimationFrame(() => {
    previewRaf = 0;
    const host = $("edPreview");
    if (!host || !editorLook || !$("cardForm")) return;
    const live = readEditorCard();
    if (!live.name) live.name = "내 이름";
    clear(host);
    host.append(buildCard(live, "preview", {}));
    checkLinkLimitHint();
  });
}

function checkLinkLimitHint() {
  if (currentPlan() === PLAN_PRO) return;
  const rows = document.querySelectorAll("#linkRows .link-row");
  let filled = 0;
  rows.forEach(r => {
    const lab = r.querySelector(".lr-label"), url = r.querySelector(".lr-url");
    if ((lab && lab.value.trim()) || (url && url.value.trim())) filled++;
  });
  if (filled > FREE_LINKS_MAX) proHintFeature("외부 링크 " + FREE_LINKS_MAX + "개 초과");
}

async function onLogoPick(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const m = $("edMsg"); if (m) m.hidden = true;
  if (!/^image\//.test(file.type || "")) { edError("PNG · JPG · SVG 이미지 파일만 로고로 넣을 수 있습니다."); e.target.value = ""; return; }
  proHintFeature("로고");
  try {
    say("로고를 압축하는 중…");
    const res = await compressLogoFile(file);
    if (!editorLook) return;
    editorLook.logoImage = { name: baseName(file.name), size: res.bytes, data: res.dataUrl, width: res.width, height: res.height };
    const inp = $("cfLogo"); if (inp) inp.value = "";
    if (editorPaint) { editorPaint.logo(); editorPaint.refresh(); }
    say("로고를 넣었습니다 (" + fmtBytes(res.bytes) + " · " + res.width + "×" + res.height + ")");
  } catch (err) {
    console.warn("logo compress failed", err);
    edError(err && err.message ? err.message : "로고 이미지를 읽지 못했습니다.");
    e.target.value = "";
  }
}

async function onCardImagePick(e, which) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const m = $("edMsg"); if (m) m.hidden = true;
  if (!/^image\//.test(file.type || "")) { edError("이미지 파일만 불러올 수 있습니다."); e.target.value = ""; return; }
  proHintFeature("내 명함 이미지 도안");
  try {
    say((which === "front" ? "앞면" : "뒷면") + " 이미지를 압축하는 중…");
    const res = await compressCardImageFile(file);
    if (!editorLook) return;
    const slot = which === "front" ? "cardImageFront" : "cardImageBack";
    editorLook[slot] = { name: baseName(file.name), size: res.bytes, data: res.dataUrl, width: res.width, height: res.height };
    const inp = $(which === "front" ? "cfFront" : "cfBack"); if (inp) inp.value = "";
    if (editorPaint) { editorPaint[which](); editorPaint.refresh(); }
    say((which === "front" ? "앞면" : "뒷면") + " 이미지를 불러왔습니다 (" + fmtBytes(res.bytes) + " · " + res.width + "×" + res.height + ")");
  } catch (err) {
    console.warn("card image compress failed", err);
    edError("이미지를 읽지 못했습니다. 다른 사진으로 시도해 주세요.");
    e.target.value = "";
  }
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
  proHintFeature("PDF 첨부");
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
      rm.addEventListener("click", () => { editorPdf = null; const s = $("pdfStatus"); if (s) { clear(s); s.append(h("p", { class: "field-hint" }, "첨부된 PDF가 없습니다.")); } refreshEditorPreview(); });
      status.append(h("div", { class: "pdf-file" }, h("b", null, editorPdf.name), h("span", null, "PDF · " + fmtBytes(editorPdf.size)), rm));
    }
    refreshEditorPreview();
    say("PDF를 첨부했습니다 (" + fmtBytes(file.size) + ")");
  };
  reader.onerror = () => { edError("파일을 읽지 못했습니다."); e.target.value = ""; };
  reader.readAsDataURL(file);
}

/* Firestore 문서 1MiB 한도 안에 들어가도록 이미지가 크면 주먹면부터 다시 압축한다 */
async function fitCardDocBudget(data, look) {
  const total = () => (data.pdf && data.pdf.data ? data.pdf.data.length : 0)
    + (data.cardImageFront && data.cardImageFront.data ? data.cardImageFront.data.length : 0)
    + (data.cardImageBack && data.cardImageBack.data ? data.cardImageBack.data.length : 0)
    + (data.logoImage && data.logoImage.data ? data.logoImage.data.length : 0)
    + JSON.stringify(Object.assign({}, data, { pdf: null, cardImageFront: null, cardImageBack: null, logoImage: null })).length;
  let guard = 0;
  while (total() > DOC_BUDGET_CHARS && guard < 6) {
    guard++;
    const cands = ["cardImageFront", "cardImageBack"].filter(k => data[k] && data[k].data);
    if (!cands.length) break;
    cands.sort((a, b) => data[b].data.length - data[a].data.length);
    const k = cands[0];
    const cur = data[k].data.length;
    const target = Math.max(45000, Math.floor(cur * 0.72));
    try {
      const res = await recompressCardImage(data[k].data, target);
      if (!res || !res.dataUrl || res.dataUrl.length >= cur) break;
      data[k] = Object.assign({}, data[k], { data: res.dataUrl, size: res.bytes });
      if (look) look[k] = Object.assign({}, look[k], { data: res.dataUrl, size: res.bytes, width: res.width, height: res.height });
    } catch (err) { console.warn("shrink image failed", err); break; }
  }
  return total() <= DOC_BUDGET_CHARS;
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
  const modeEl = document.querySelector('input[name="cfMode"]:checked');
  const cardMode = modeEl ? modeEl.value : "design";
  const look = editorLook || {};

  if (!name) return edError("이름을 입력해 주세요.");
  if (phone && !isPhone(phone)) return edError("전화번호 형식을 확인해 주세요. (예: 010-1234-5678)");
  if (email && !isEmail(email)) return edError("이메일 형식을 확인해 주세요.");
  if (slug && !/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(slug)) return edError("주소 별칭은 영문 소문자·숫자·하이픈으로 3~30자로 입력해 주세요. (하이픈으로 시작하거나 끝날 수 없습니다)");
  if (slug === SAMPLE_ID) return edError("「sample」은 예시 명함 주소로 사용할 수 없습니다. 다른 별칭을 입력해 주세요.");
  if (cardMode === "image" && currentPlan() !== PLAN_PRO) {
    showProNotice("내 명함 이미지 도안 — 프로 전용 기능입니다. 무료 플랜에서는 기본 테마 3종으로 저장할 수 있습니다.");
    say("프로 전용 기능이 포함되어 저장할 수 없습니다");
    return edError("「내 명함 이미지」 도안은 프로 전용 기능입니다. 무료 플랜에서는 기본 테마 3종으로 저장됩니다. 프로로 업그레이드하면 내 명함 이미지로 저장할 수 있습니다.");
  }
  if (cardMode === "image" && !look.cardImageFront && !look.cardImageBack) return edError("「내 명함 이미지」 방식은 앞면(또는 뒷면) 이미지를 불러와 주세요.");

  const links = collectEditorLinks();
  let badUrl = false;
  document.querySelectorAll("#linkRows .link-row").forEach(row => {
    const urlEl = row.querySelector(".lr-url");
    if (!urlEl) return;
    const l = row.querySelector(".lr-label").value.trim();
    const u = urlEl.value.trim();
    if (!l && !u) return;
    if (!safeUrl(u)) { badUrl = true; urlEl.classList.add("is-bad"); }
  });
  if (badUrl) return edError("외부 링크 주소는 http:// 또는 https:// 로 시작하는 올바른 주소를 입력해 주세요.");
  if (links.length > LINKS_MAX) return edError("외부 링크는 최대 " + LINKS_MAX + "개까지 넣을 수 있습니다.");

  /* 무료 플랜 제한 — 프로 전용 기능은 미리보기로만 체험하고 저장 시 제한 */
  const isPro = currentPlan() === PLAN_PRO;
  if (!isPro) {
    const proUse = [];
    if (cardMode === "image") proUse.push("내 명함 이미지 도안");
    if (isCustomColorFor(theme, look.customBg, look.customText, look.customAccent)) proUse.push("커스텀 색상");
    if (look.fontPreset && look.fontPreset !== "elegant") proUse.push("폰트 선택");
    if (look.logoImage) proUse.push("로고");
    if (editorPdf) proUse.push("PDF 첨부");
    if (links.length > FREE_LINKS_MAX) proUse.push("외부 링크 " + FREE_LINKS_MAX + "개 초과");
    if (proUse.length) {
      showProNotice(proUse.join(" · ") + " — 프로 전용 기능입니다. 해당 항목을 무료 범위로 되돌리거나, 프로 플랜으로 저장해 주세요.");
      say("프로 전용 기능이 포함되어 저장할 수 없습니다");
      return edError("프로 전용 기능이 포함되어 저장할 수 없습니다 (" + proUse.join(", ") + "). 무료 플랜은 기본 테마 3종 · 외부 링크 3개 · PDF 미첨부로 저장됩니다. 프로로 업그레이드하면 그대로 저장됩니다.");
    }
  }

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
    cardMode,
    cvSummary: cvSummary.slice(0, 4000),
    links,
    createdAt: (state.myCard && state.myCard.createdAt) ? state.myCard.createdAt : serverTimestamp(),
    updatedMs: Date.now(),
    updatedAt: serverTimestamp()
  };
  if (slug) data.slug = slug;
  if (isPro) {
    /* 프로 플랜: 도안 커스텀 · 이미지 모드 · PDF 첨부 저장 */
    if (editorPdf) data.pdf = { name: editorPdf.name.slice(0, 120), size: editorPdf.size, data: editorPdf.data };
    if (cardMode === "image") {
      if (look.cardImageFront) data.cardImageFront = { name: (look.cardImageFront.name || "front.jpg").slice(0, 140), size: look.cardImageFront.size, data: look.cardImageFront.data };
      if (look.cardImageBack) data.cardImageBack = { name: (look.cardImageBack.name || "back.jpg").slice(0, 140), size: look.cardImageBack.size, data: look.cardImageBack.data };
    } else {
      data.customBg = isHex6(look.customBg) ? look.customBg : (THEME_COLORS[theme] || THEME_COLORS.burgundy).bg;
      data.customText = isHex6(look.customText) ? look.customText : (THEME_COLORS[theme] || THEME_COLORS.burgundy).text;
      data.customAccent = isHex6(look.customAccent) ? look.customAccent : (THEME_COLORS[theme] || THEME_COLORS.burgundy).accent;
      data.fontPreset = FONTS.some(f => f.id === look.fontPreset) ? look.fontPreset : "elegant";
      if (look.logoImage) data.logoImage = { name: (look.logoImage.name || "logo").slice(0, 140), size: look.logoImage.size, data: look.logoImage.data };
    }
  }

  const saveBtn = $("cardSaveBtn");
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "저장 중…"; }
  try {
    const fits = await fitCardDocBudget(data, look);
    if (!fits) {
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = isNew ? "명함 만들기" : "저장"; }
      if (editorPaint) editorPaint.refresh();
      return edError("첨부한 이미지와 PDF의 용량 합이 커서 저장할 수 없습니다. PDF 또는 이미지 한 장을 빼고 다시 시도해 주세요.");
    }
    await setDoc(doc(db, "public_cards", me.uid), data);
    const prevPlan = (state.myCard && state.myCard.plan) ? state.myCard.plan : null;
    state.myCard = Object.assign({ id: me.uid }, data);
    if (prevPlan && !data.plan) state.myCard.plan = prevPlan;   // 세션 중 읽어 들인 plan: "pro" 유지(문서는 규칙상 plan을 저장하지 않음)
    state.myCardLoaded = true;
    state.editing = false;
    clearProNotice();
    renderDashCard();
    refreshPlanSurfaces();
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
  // participants 배열(array-contains) 한 번의 쿼리 — 보안 규칙의 list 조건과 그대로 대응, 복합 색인 불필요
  state.threadsUnsub = onSnapshot(query(collection(db, "card_threads"), where("participants", "array-contains", me.uid)), snap => {
    state.threads = snap.docs
      .map(d => Object.assign({ id: d.id }, d.data()))
      .sort((a, b) => (b.updatedMs || 0) - (a.updatedMs || 0));
    renderInbox();
    updateInboxDot();
  }, err => { console.warn("threads listener", err); });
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
   앱 설치 (PWA) — 홈 화면에 추가
   · Android/Chromium: beforeinstallprompt 를 잡아 두었다가 버튼 클릭 시 prompt() 원클릭 설치
   · iOS Safari(미설치): 2단계 그림 안내 모달 (공유 버튼 → 홈 화면에 추가 → 추가)
   · 기타(데스크톱 등): 브라우저 주소창 설치 아이콘·즐겨찾기 안내
   · 이미 standalone(홈 화면 앱)으로 실행 중이면 설치 버튼을 숨긴다.
   --------------------------------------------------------------------------- */
const INSTALL_TARGET_IDS = ["landingInstallRow", "installBtnDash"];

function isStandaloneMode() {
  try {
    if (navigator.standalone === true) return true;
    if (!window.matchMedia) return false;
    return window.matchMedia("(display-mode: standalone)").matches ||
           window.matchMedia("(display-mode: fullscreen)").matches ||
           window.matchMedia("(display-mode: minimal-ui)").matches;
  } catch (err) {
    return false;
  }
}

function isAndroidDevice() { return /Android/i.test(navigator.userAgent || ""); }

function isInAppBrowser() {
  const ua = navigator.userAgent || "";
  return /KAKAOTALK|Instagram|FBAN|FBAV|FB_IAB|NAVER\(|DaumApps|Daum[ ]|Line\/|BAND\/|TikTok|musical_ly|Snapchat|Twitter/i.test(ua);
}

function refreshInstallUI() {
  const standalone = isStandaloneMode();
  for (const id of INSTALL_TARGET_IDS) {
    const el = $(id);
    if (el) el.hidden = standalone;
  }
}

function installOtherSteps() {
  const b = t => h("b", null, t);
  const ua = navigator.userAgent || "";
  if (isAndroidDevice()) {
    return [
      ["Chrome 오른쪽 위 ", b("⋮"), " 메뉴를 엽니다."],
      [b("‘앱 설치’"), " 또는 ", b("‘홈 화면에 추가’"), "를 누르고 확인을 탭합니다."]
    ];
  }
  if (/Edg\//.test(ua)) {
    return [
      ["주소창 오른쪽의 ", b("설치 아이콘"), "을 누릅니다."],
      ["또는 오른쪽 위 ", b("⋯"), " 메뉴 → ", b("‘앱’"), " → ", b("‘이 사이트를 앱으로 설치’")]
    ];
  }
  if (/Chrome\//.test(ua)) {
    return [
      ["주소창 오른쪽의 ", b("설치 아이콘"), "(모니터·아래 화살표 모양)을 누릅니다."],
      ["또는 오른쪽 위 ", b("⋮"), " 메뉴 → ", b("‘저장 및 공유’"), " → ", b("‘앱 설치’")]
    ];
  }
  if (/Firefox\//.test(ua)) {
    return [["메뉴 ", b("☰"), " → ", b("‘앱’"), " 또는 주소창의 설치 아이콘을 누릅니다."]];
  }
  if (/Safari\//.test(ua)) {
    return [["상단 메뉴 ", b("파일"), " → ", b("‘Dock에 추가’"), "를 선택합니다."]];
  }
  return [["브라우저 메뉴에서 ", b("‘앱 설치’"), " 또는 ", b("‘홈 화면에 추가’"), "를 찾아 누릅니다."]];
}

function openInstallGuide() {
  const modal = $("installModal");
  if (!modal) return;
  const ios = isIOS();
  modal.dataset.kind = ios ? "ios" : "other";
  $("installIosGuide").hidden = !ios;
  $("installOtherGuide").hidden = ios;
  $("installInAppLine").hidden = !(ios && isInAppBrowser());
  $("installLead").textContent = ios
    ? "Safari 공유 메뉴에서 홈 화면에 추가하면 주소창 없이 앱처럼 열립니다."
    : "브라우저 메뉴에서 설치를 누르면 홈 화면·바탕화면에 아이콘이 추가됩니다.";
  if (!ios) {
    const list = $("installOtherList");
    clear(list);
    for (const parts of installOtherSteps()) list.append(h("li", null, ...parts));
    $("installOtherNote").textContent = "한 번 설치하면 홈 화면 아이콘으로 앱처럼 열리고 주소창이 사라집니다.";
  }
  modal.hidden = false;
  const closeBtn = $("installModalClose");
  if (closeBtn) closeBtn.focus();
}
function closeInstallModal() {
  const m = $("installModal");
  if (m) m.hidden = true;
}

async function onInstallClick() {
  if (isStandaloneMode()) return;
  const ev = state.installPrompt;
  if (ev && typeof ev.prompt === "function") {
    try {
      ev.prompt();
      const choice = await ev.userChoice;
      state.installPrompt = null;
      refreshInstallUI();
      if (choice && choice.outcome === "accepted") say("앱을 설치했습니다 · 홈 화면 아이콘으로 열어 보세요");
      else say("설치를 취소했습니다");
      return;
    } catch (err) {
      console.warn("install prompt failed", err);
      state.installPrompt = null;
    }
  }
  openInstallGuide();
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (!/^https?:$/.test(location.protocol)) return;
  navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(err => {
    console.warn("service worker register failed", err);
  });
}

function initInstall() {
  refreshInstallUI();
  try {
    const mq = window.matchMedia("(display-mode: standalone)");
    if (mq.addEventListener) mq.addEventListener("change", refreshInstallUI);
    else if (mq.addListener) mq.addListener(refreshInstallUI);
  } catch (err) { /* 구형 브라우저 */ }
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    state.installPrompt = e;
    refreshInstallUI();
  });
  window.addEventListener("appinstalled", () => {
    state.installPrompt = null;
    closeInstallModal();
    refreshInstallUI();
    say("홈 화면에 앱을 설치했습니다");
  });
  registerServiceWorker();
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
  $("bookBack").addEventListener("click", bookBack);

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
  document.querySelectorAll("[data-install]").forEach(btn => btn.addEventListener("click", onInstallClick));
  $("installModalClose").addEventListener("click", closeInstallModal);
  $("installModalX").addEventListener("click", closeInstallModal);
  $("installModal").addEventListener("click", e => { if (e.target === $("installModal")) closeInstallModal(); });
  $("plansBack").addEventListener("click", plansBack);
  $("planModal").addEventListener("click", e => { if (e.target === $("planModal")) closePlanModal(); });
  $("planModalClose").addEventListener("click", closePlanModal);
  $("planModalDone").addEventListener("click", closePlanModal);
  document.querySelectorAll('input[name="planBill"]').forEach(r => r.addEventListener("change", syncPlanModal));
  document.querySelectorAll('input[name="planKind"]').forEach(r => r.addEventListener("change", syncPlanModal));
  const seatsInput = $("pmSeats");
  if (seatsInput) {
    seatsInput.addEventListener("input", syncPlanModal);
    seatsInput.addEventListener("change", () => {
      const raw = parseInt(seatsInput.value, 10);
      seatsInput.value = String(!isFinite(raw) ? GROUP_MIN_SEATS : Math.min(GROUP_MAX_SEATS, Math.max(GROUP_MIN_SEATS, raw)));
      syncPlanModal();
    });
  }
  ["pmName", "pmEmail", "pmCard"].forEach(id => { const el = $(id); if (el) el.addEventListener("input", syncPlanModal); });
  $("pmCopy").addEventListener("click", () => {
    const app = planApplication();
    copyText(app.subject + "\n\n" + app.body, ok => say(ok ? "신청 정보를 복사했습니다 · " + PRO_CONTACT_EMAIL + " 로 보내 주세요" : "복사하지 못했습니다"));
  });
  $("lightboxClose").addEventListener("click", closeLightbox);
  $("lightbox").addEventListener("click", e => { if (e.target === $("lightbox")) closeLightbox(); });
  $("pdfViewerBack").addEventListener("click", () => closePdfViewer(false));
  $("pdfViewer").addEventListener("click", e => { if (e.target === $("pdfViewer")) closePdfViewer(false); });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (pdfViewerState.open) { closePdfViewer(false); return; }
    if (!$("qrModal").hidden) closeQr();
    if (!$("planModal").hidden) closePlanModal();
    if (!$("lightbox").hidden) closeLightbox();
    if (!$("installModal").hidden) closeInstallModal();
    if (addChoiceEl) closeAddChoice(true);
  });
}

function init() {
  bindStatic();
  updateBookCounts();
  renderLandingPlans();
  initInstall();

  const params = new URLSearchParams(location.search);
  state.publicId = params.get("id") || null;

  window.addEventListener("popstate", () => {
    if (pdfViewerState.open) { closePdfViewer(true); return; }
    if (pdfViewerState.ignorePop) { pdfViewerState.ignorePop = false; return; }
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
