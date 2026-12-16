/* KN Sound — Member portal (Firebase Auth + Cloud Firestore, Spark free tier)
   팬(Fan) / 소속 뮤지션(Musician, 승인제) / 관리자(김남균 단장, narmgyun@gmail.com) */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, updateProfile, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup,
  signInWithRedirect, getRedirectResult, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection,
  query, where, getDocs, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ---------------------------------------------------------------------------
   Config (Firebase 웹 앱 설정 — 클라이언트 공개용 값)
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

const ADMIN_EMAIL = "narmgyun@gmail.com";
/* 관리자 자료(일정·악보) 분류에 쓰는 팀 목록 */
const RESOURCE_TEAMS = [
  "서울재즈빅밴드",
  "서울청소년 빅밴드",
  "서울 아마추어 팝스 오케스트라",
  "서울 시니어 빅밴드",
  "기타"
];
/* 소속 뮤지션 가입·내 프로필에서 고르는 소속 팀 (아래 6개 중 1~2개 복수 선택) */
const MEMBER_TEAMS = [
  "서울재즈빅밴드",
  "서울재즈옥텟",
  "서울청소년빅밴드",
  "서울브라스유닛",
  "코튼클럽 댄스밴드",
  "애체 재즈 스트링퀄텟"
];
const TEAM_MIN = 1;
const TEAM_MAX = 2;
const PHOTO_MAX_DIM = 400;
const PHOTO_MAX_BYTES = 100 * 1024;
const ROLE_LABEL = {
  fan: "Fan · 팬",
  musician_pending: "Musician · 승인 대기",
  musician: "Musician · 소속 뮤지션",
  admin: "Admin · 단장"
};
const NOTICE_CATEGORIES = ["우선 예매", "팬 초대", "미공개 소식", "일반 소식"];
const ATT_STATUS = { attend: "참석", absent: "불참", substitute: "대타 요청" };

/* Seed schedule for the three ensembles (초기 일정) */
const SEED_SCHEDULES = [
  {
    title: "서울재즈빅밴드 정기 연습",
    team: "서울재즈빅밴드",
    when: "매주 화요일 19:30 – 21:30",
    callTime: "19:30",
    place: "",
    note: "주간 정기 합주."
  },
  {
    title: "서울청소년 빅밴드 정기 합주",
    team: "서울청소년 빅밴드",
    when: "매주 수요일 19:30 – 21:30",
    callTime: "19:30",
    place: "서울 목동 인근",
    note: "중학생 ~ 대학생 단원 합주."
  },
  {
    title: "서울 아마추어 팝스 오케스트라 합주",
    team: "서울 아마추어 팝스 오케스트라",
    when: "매주 목요일 19:30 – 21:30",
    callTime: "19:30",
    place: "이종우음악연습실 · 서울 양천구 오목로56길 10 지하1층",
    note: "주 1회 합주 · 정기연주회 무대."
  }
];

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
      else if (k === "checked") el.checked = !!v;
      else if (k === "selected") el.selected = !!v;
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

function fmtDate(ts) {
  try {
    if (!ts) return "";
    const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  } catch { return ""; }
}

function byCreatedDesc(a, b) {
  const av = a.createdAt && typeof a.createdAt.toMillis === "function" ? a.createdAt.toMillis() : 0;
  const bv = b.createdAt && typeof b.createdAt.toMillis === "function" ? b.createdAt.toMillis() : 0;
  return bv - av;
}

function safeUrl(url) {
  try {
    const u = new URL(String(url).trim());
    return (u.protocol === "http:" || u.protocol === "https:") ? u.href : null;
  } catch { return null; }
}

/* ---------------------------------------------------------------------------
   Member teams (6개 중 1~2개 복수 선택) & profile photo (client-side resize)
   --------------------------------------------------------------------------- */
function normalizeTeamName(s) { return String(s || "").replace(/\s+/g, ""); }

function userTeams(u) {
  if (!u) return [];
  if (Array.isArray(u.teams) && u.teams.length) {
    return u.teams.filter(Boolean).map(String);
  }
  if (u.team) {
    const parts = String(u.team).split(/[,·/]/).map(s => s.trim()).filter(Boolean);
    const mapped = [];
    parts.forEach(t => {
      const hit = MEMBER_TEAMS.find(mt => normalizeTeamName(mt) === normalizeTeamName(t));
      const val = hit || t;
      if (!mapped.includes(val)) mapped.push(val);
    });
    return mapped;
  }
  return [];
}

function initialMemberTeams(p) {
  const fromArr = Array.isArray(p && p.teams) ? p.teams : [];
  const picked = [];
  fromArr.forEach(t => {
    const hit = MEMBER_TEAMS.includes(t) ? t : MEMBER_TEAMS.find(mt => normalizeTeamName(mt) === normalizeTeamName(t));
    if (hit && !picked.includes(hit) && picked.length < TEAM_MAX) picked.push(hit);
  });
  if (picked.length) return picked;
  return userTeams(p).filter(t => MEMBER_TEAMS.includes(t)).slice(0, TEAM_MAX);
}

function createTeamChips(container, opts) {
  opts = opts || {};
  const selected = new Set((opts.initial || []).filter(t => MEMBER_TEAMS.includes(t)).slice(0, TEAM_MAX));
  const hint = opts.hint || null;

  function updateHint() {
    if (!hint) return;
    if (selected.size === 0) {
      hint.textContent = "소속 팀을 1개 이상 선택해 주세요. (0 / " + TEAM_MAX + " 선택)";
      hint.classList.add("is-warn");
    } else if (selected.size >= TEAM_MAX) {
      hint.textContent = "최대 2개를 모두 선택했습니다. 바꾸려면 선택한 팀을 먼저 해제해 주세요. (" + selected.size + " / " + TEAM_MAX + " 선택)";
      hint.classList.remove("is-warn");
    } else {
      hint.textContent = "소속 팀은 최소 1개, 최대 2개까지 선택할 수 있습니다. (" + selected.size + " / " + TEAM_MAX + " 선택)";
      hint.classList.remove("is-warn");
    }
  }

  function render() {
    clear(container);
    MEMBER_TEAMS.forEach(team => {
      const on = selected.has(team);
      const disabled = !on && selected.size >= TEAM_MAX;
      const input = h("input", { type: "checkbox", value: team, checked: on, disabled: disabled });
      input.addEventListener("change", () => {
        if (input.checked) {
          if (selected.size >= TEAM_MAX) { input.checked = false; return; }
          selected.add(team);
        } else {
          selected.delete(team);
        }
        render();
        if (typeof opts.onChange === "function") opts.onChange(ctrl.get());
      });
      container.appendChild(h("label", {
        class: "team-chip" + (on ? " is-selected" : "") + (disabled ? " is-disabled" : "")
      }, input, h("span", null, team)));
    });
    updateHint();
  }

  const ctrl = {
    get() { return MEMBER_TEAMS.filter(t => selected.has(t)); },
    set(list) {
      selected.clear();
      (list || []).forEach(t => { if (MEMBER_TEAMS.includes(t) && selected.size < TEAM_MAX) selected.add(t); });
      render();
    },
    render: render
  };
  render();
  return ctrl;
}

function dataUrlBytes(dataUrl) {
  const i = String(dataUrl).indexOf(",");
  return i < 0 ? 0 : Math.floor((dataUrl.length - i - 1) * 3 / 4);
}

function loadPhotoImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image-load")); };
    img.src = url;
  });
}

async function resizeProfilePhoto(file) {
  if (!file || !file.type || !file.type.startsWith("image/")) throw new Error("type");
  if (file.size > 20 * 1024 * 1024) throw new Error("size");
  const img = await loadPhotoImage(file);
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) throw new Error("dims");

  let w = sw, h = sh;
  if (Math.max(w, h) > PHOTO_MAX_DIM) {
    const scale = PHOTO_MAX_DIM / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const qualities = [0.8, 0.72, 0.64, 0.56, 0.5, 0.44];
  let dataUrl = "";
  for (let pass = 0; pass < 4; pass++) {
    canvas.width = w; canvas.height = h;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    for (const q of qualities) {
      dataUrl = canvas.toDataURL("image/jpeg", q);
      if (dataUrlBytes(dataUrl) <= PHOTO_MAX_BYTES) {
        return { dataUrl: dataUrl, width: w, height: h, bytes: dataUrlBytes(dataUrl) };
      }
    }
    w = Math.max(64, Math.round(w * 0.82));
    h = Math.max(64, Math.round(h * 0.82));
  }
  return { dataUrl: dataUrl, width: w, height: h, bytes: dataUrlBytes(dataUrl) };
}

function createPhotoPicker(container, opts) {
  opts = opts || {};
  let current = opts.initial && /^data:image\//.test(opts.initial) ? opts.initial : "";
  let busy = false;

  const thumb = h("span", { class: "photo-thumb", "aria-hidden": "true" });
  const input = h("input", { type: "file", accept: "image/*", "aria-label": "프로필 사진 파일 선택" });
  const chooseBtn = h("label", { class: "btn btn--outline btn--sm photo-btn" }, "사진 업로드", input);
  const removeBtn = h("button", { type: "button", class: "btn btn--outline btn--sm" }, "사진 삭제");
  const status = h("p", { class: "photo-status", "aria-live": "polite" });
  container.appendChild(thumb);
  container.appendChild(h("div", { class: "photo-controls" },
    h("div", { class: "photo-actions" }, chooseBtn, removeBtn),
    status,
    h("p", { class: "field-hint" }, "프로필 사진은 자동으로 400×400px 이하 · 100KB 이하로 줄여 저장됩니다.")
  ));

  function paint() {
    clear(thumb);
    if (current) {
      thumb.classList.add("has-photo");
      thumb.appendChild(h("img", { src: current, alt: (opts.alt || "프로필 사진") + " 미리보기" }));
      removeBtn.hidden = false;
    } else {
      thumb.classList.remove("has-photo");
      thumb.textContent = "사진";
      removeBtn.hidden = true;
    }
  }

  function setStatus(text, isError) {
    status.textContent = text || "";
    status.classList.toggle("is-error", !!isError);
    status.hidden = !text;
  }

  input.addEventListener("change", async () => {
    const file = input.files && input.files[0];
    if (!file || busy) return;
    busy = true;
    setStatus("사진을 줄이는 중…");
    try {
      const out = await resizeProfilePhoto(file);
      current = out.dataUrl;
      paint();
      setStatus("사진 준비 완료 · " + out.width + "×" + out.height + "px · " + Math.max(1, Math.round(out.bytes / 1024)) + "KB");
      if (typeof opts.onChange === "function") opts.onChange(current);
    } catch (err) {
      console.warn("profile photo", err);
      input.value = "";
      const code = err && err.message;
      setStatus(
        code === "type" ? "이미지 파일(JPG·PNG 등)만 올릴 수 있습니다." :
        code === "size" ? "사진 파일이 너무 큽니다. 20MB 이하 파일을 골라 주세요." :
        "사진을 읽지 못했습니다. 다른 이미지로 다시 시도해 주세요.", true);
    } finally {
      busy = false;
    }
  });

  removeBtn.addEventListener("click", () => {
    current = "";
    input.value = "";
    paint();
    setStatus("");
    if (typeof opts.onChange === "function") opts.onChange(current);
  });

  paint();
  if (current) setStatus("저장된 사진");
  return {
    get() { return current; },
    set(v) {
      current = v && /^data:image\//.test(v) ? v : "";
      paint();
      if (current) setStatus("저장된 사진"); else setStatus("");
    }
  };
}

function memberPhotoThumb(u, cls) {
  const name = (u && u.name) || "";
  const photo = u && typeof u.photo === "string" ? u.photo : "";
  if (/^data:image\//.test(photo)) {
    return h("span", { class: cls + " has-photo" },
      h("img", { src: photo, alt: (name || "회원") + " 프로필 사진", loading: "lazy" }));
  }
  return h("span", { class: cls, "aria-hidden": "true" }, (name.trim().charAt(0) || "K"));
}

let toastTimer = null;
function toast(msg) {
  let el = $("memberToast");
  if (!el) {
    el = h("div", { id: "memberToast", class: "toast", role: "status", "aria-live": "polite" });
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("is-show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-show"), 2600);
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
   State
   --------------------------------------------------------------------------- */
const state = {
  user: null,       // Firebase auth user
  profile: null,    // users/{uid} document data (+ id)
  tabs: [],
  activeTab: null,
  pendingSignup: false
};
let signupTeamCtrl = null, signupPhotoCtrl = null;
let onboardTeamCtrl = null, onboardPhotoCtrl = null;

const views = {
  loading: $("loadingView"),
  auth: $("authView"),
  onboard: $("onboardView"),
  app: $("appView"),
  publicThoughts: $("publicThoughts")
};

function showView(name) {
  views.loading.hidden = name !== "loading";
  views.auth.hidden = name !== "auth";
  views.onboard.hidden = name !== "onboard";
  views.app.hidden = name !== "app";
  views.publicThoughts.hidden = name === "app" || name === "loading" ? true : false;
}

/* ---------------------------------------------------------------------------
   Data helpers
   --------------------------------------------------------------------------- */
async function loadProfile(uid) {
  for (let i = 0; i < 4; i++) {
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (snap.exists()) return Object.assign({ id: snap.id }, snap.data());
      return null;
    } catch (e) {
      console.warn("profile load", e);
      window.__knBootErr = "load:" + (e && (e.code || e.message));
    }
    await new Promise(r => setTimeout(r, 350));
  }
  return null;
}

async function fetchCollection(name, filters) {
  const col = collection(db, name);
  const q = filters && filters.length ? query(col, ...filters.map(f => where(f[0], f[1], f[2]))) : col;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const snap = await getDocs(q);
      const list = [];
      snap.forEach(d => list.push(Object.assign({ id: d.id }, d.data())));
      return list;
    } catch (e) {
      console.warn("fetch " + name + " (attempt " + (attempt + 1) + ")", e);
      if (attempt === 0) await new Promise(r => setTimeout(r, 700));
    }
  }
  return [];
}

/* ---------------------------------------------------------------------------
   Auth views (signed out)
   --------------------------------------------------------------------------- */
function showAuthMsg(text, ok) {
  const el = $("authMsg");
  if (!el) return;
  if (!text) { el.hidden = true; el.textContent = ""; return; }
  el.hidden = false;
  el.textContent = text;
  el.classList.toggle("is-ok", !!ok);
}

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

function syncSignupType() {
  const type = document.querySelector('input[name="signupType"]:checked');
  const isMusician = type && type.value === "musician";
  $("musicianFields").hidden = !isMusician;
  $("fanFields").hidden = isMusician;
}

function syncOnboardType() {
  const type = document.querySelector('input[name="onboardType"]:checked');
  const isMusician = type && type.value === "musician";
  $("obMusicianFields").hidden = !isMusician;
  $("obFanFields").hidden = isMusician;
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
  const typeEl = document.querySelector('input[name="signupType"]:checked');
  const type = typeEl ? typeEl.value : "fan";
  const name = $("suName").value.trim();
  const email = $("suEmail").value.trim();
  const password = $("suPassword").value;

  if (!name) { showAuthMsg("이름을 입력해 주세요."); return; }
  if (!email || !email.includes("@")) { showAuthMsg("이메일을 확인해 주세요."); return; }
  if (password.length < 6) { showAuthMsg("비밀번호는 6자 이상이어야 합니다."); return; }

  let instrument = "";
  let teams = [];
  let bio = "";
  let photo = "";
  if (type === "musician") {
    instrument = $("suInstrument").value.trim();
    if (!instrument) { showAuthMsg("파트 · 악기를 입력해 주세요."); return; }
    teams = signupTeamCtrl ? signupTeamCtrl.get() : [];
    if (teams.length < TEAM_MIN) {
      showAuthMsg("소속 팀을 1개 이상 선택해 주세요.");
      const box = $("suTeamChips");
      if (box && box.scrollIntoView) box.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    if (teams.length > TEAM_MAX) { showAuthMsg("소속 팀은 최대 2개까지 선택할 수 있습니다."); return; }
    bio = $("suBio").value.trim();
    photo = signupPhotoCtrl ? signupPhotoCtrl.get() : "";
  }

  state.pendingSignup = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const user = cred.user;
    try { await updateProfile(user, { displayName: name }); } catch (e) { /* optional */ }

    const data = {
      email: user.email,
      name: name,
      role: type === "musician" ? "musician_pending" : "fan",
      createdAt: serverTimestamp()
    };
    if (type === "musician") {
      data.instrument = instrument;
      data.teams = teams;
      data.team = teams.join(", ");
      data.bio = bio;
      if (photo) data.photo = photo;
    } else {
      data.notify = $("suNotify").checked;
    }
    await setDoc(doc(db, "users", user.uid), data);
    state.pendingSignup = false;
    await boot(user);
  } catch (err) {
    state.pendingSignup = false;
    if (auth.currentUser) { await boot(auth.currentUser); return; }
    showAuthMsg(authErrorText(err));
  }
}

async function handleGoogle() {
  showAuthMsg("");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  // GitHub Pages의 authDomain(firebaseapp.com)은 앱 도메인과 달라 redirect 방식은
  // 최신 브라우저의 3rd-party storage 차단 때문에 실패한다. popup을 먼저 쓰고 막힌 경우에만 redirect.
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

/* ---------------------------------------------------------------------------
   Onboarding (Google 첫 로그인 — 프로필 문서가 없을 때)
   --------------------------------------------------------------------------- */
function showOnboarding(user) {
  showView("onboard");
  $("onboardEmail").textContent = (user.displayName ? user.displayName + " · " : "") + (user.email || "");
  $("obName").value = user.displayName || "";
  $("obInstrument").value = "";
  $("obBio").value = "";
  if (onboardTeamCtrl) onboardTeamCtrl.set([]);
  if (onboardPhotoCtrl) onboardPhotoCtrl.set("");
  syncOnboardType();
  clear($("onboardMsg"));
  $("onboardMsg").hidden = true;
}

async function handleOnboard(e) {
  e.preventDefault();
  if (!state.user) return;
  const typeEl = document.querySelector('input[name="onboardType"]:checked');
  const type = typeEl ? typeEl.value : "fan";
  const name = $("obName").value.trim();
  const msg = $("onboardMsg");
  msg.hidden = true;

  if (!name) { msg.hidden = false; msg.textContent = "이름을 입력해 주세요."; return; }
  const user = state.user;
  const data = {
    email: user.email,
    name: name,
    role: type === "musician" ? "musician_pending" : "fan",
    createdAt: serverTimestamp()
  };
  if (type === "musician") {
    const instrument = $("obInstrument").value.trim();
    if (!instrument) { msg.hidden = false; msg.textContent = "파트 · 악기를 입력해 주세요."; return; }
    const teams = onboardTeamCtrl ? onboardTeamCtrl.get() : [];
    if (teams.length < TEAM_MIN) { msg.hidden = false; msg.textContent = "소속 팀을 1개 이상 선택해 주세요."; return; }
    if (teams.length > TEAM_MAX) { msg.hidden = false; msg.textContent = "소속 팀은 최대 2개까지 선택할 수 있습니다."; return; }
    data.instrument = instrument;
    data.teams = teams;
    data.team = teams.join(", ");
    data.bio = $("obBio").value.trim();
    const photo = onboardPhotoCtrl ? onboardPhotoCtrl.get() : "";
    if (photo) data.photo = photo;
  } else {
    data.notify = $("obNotify").checked;
  }
  try {
    await setDoc(doc(db, "users", user.uid), data);
    await boot(user);
  } catch (err) {
    msg.hidden = false;
    msg.textContent = authErrorText(err);
  }
}

/* ---------------------------------------------------------------------------
   Boot after auth state
   --------------------------------------------------------------------------- */
async function boot(user) {
  state.user = user;
  state.profile = null;

  if (!user) {
    showView("auth");
    loadPublicThoughts();
    return;
  }

  let profile = await loadProfile(user.uid);

  // 관리자(김남균 단장)는 로그인 시 admin 프로필을 자동 생성
  if (!profile && user.email === ADMIN_EMAIL) {
    try {
      await setDoc(doc(db, "users", user.uid), {
        email: user.email,
        name: user.displayName || "김남균",
        role: "admin",
        createdAt: serverTimestamp()
      });
      profile = await loadProfile(user.uid);
    } catch (e) {
      console.warn("admin profile create", e);
      window.__knBootErr = "create:" + (e && (e.code || e.message));
    }
  }

  if (!profile) {
    state.pendingSignup = false;
    showOnboarding(user);
    return;
  }

  state.profile = profile;
  state.pendingSignup = false;
  renderApp();
}

function logout() {
  const pw = $("liPassword"); if (pw) pw.value = "";
  const pw2 = $("suPassword"); if (pw2) pw2.value = "";
  signOut(auth).catch(e => console.warn("logout", e));
}

/* ---------------------------------------------------------------------------
   App shell
   --------------------------------------------------------------------------- */
function setTabs(tabs) {
  state.tabs = tabs;
  state.activeTab = tabs.length ? tabs[0].id : null;
  renderTabs();
  renderActiveTab();
}

function renderTabs() {
  const nav = $("memberTabs");
  clear(nav);
  state.tabs.forEach(tab => {
    nav.appendChild(h("button", {
      type: "button",
      class: "member-tab" + (state.activeTab === tab.id ? " is-active" : ""),
      "data-tab": tab.id,
      "aria-selected": state.activeTab === tab.id ? "true" : "false",
      onclick: () => { state.activeTab = tab.id; renderTabs(); renderActiveTab(); }
    }, tab.label));
  });
}

function renderActiveTab() {
  const panel = $("memberPanels");
  clear(panel);
  const tab = state.tabs.find(t => t.id === state.activeTab);
  if (!tab) return;
  tab.render(panel);
}

function renderApp() {
  const p = state.profile;
  const user = state.user;
  showView("app");

  const displayName = p.name || (user && user.displayName) || "회원";
  $("memberName").textContent = displayName;
  $("memberRole").textContent = ROLE_LABEL[p.role] || p.role;
  const avatar = $("memberAvatar");
  clear(avatar);
  if (typeof p.photo === "string" && /^data:image\//.test(p.photo)) {
    avatar.classList.add("has-photo");
    avatar.appendChild(h("img", { src: p.photo, alt: "" }));
  } else {
    avatar.classList.remove("has-photo");
    avatar.textContent = (displayName || "K").trim().charAt(0);
  }

  const banner = $("roleBanner");
  clear(banner);

  if (p.role === "musician_pending") {
    banner.appendChild(h("div", { class: "member-banner" },
      h("strong", null, "승인 대기 중입니다"),
      "소속 뮤지션 가입 신청이 접수되었습니다. 김남균 단장님이 승인하면 팀별 일정·콜타임, 악보·연습 음원, 참석·대타 체크와 뮤지션 「내 생각 남기기」가 열립니다."
    ));
  } else if (p.role === "fan" && !p.notify) {
    banner.appendChild(h("div", { class: "member-banner" },
      h("strong", null, "소식 알림이 꺼져 있습니다"),
      "「내 프로필」에서 공연 소식 · 《재즈 산책》 새 영상 알림을 켤 수 있습니다."
    ));
  }

  if (p.role === "admin") {
    setTabs([
      { id: "admin-members", label: "승인 · 회원", render: renderAdminMembers },
      { id: "admin-notices", label: "팬 공지", render: renderAdminNotices },
      { id: "admin-resources", label: "뮤지션 자료", render: renderAdminResources },
      { id: "admin-thoughts", label: "생각 게시판", render: renderAdminThoughts },
      { id: "admin-stats", label: "방문자 통계", render: renderAdminStats }
    ]);
  } else if (p.role === "musician") {
    setTabs([
      { id: "schedule", label: "일정 · 콜타임", render: renderSchedulePanel },
      { id: "resources", label: "악보 · 연습 음원", render: renderResourcesPanel },
      { id: "attendance", label: "참석 · 대타", render: renderAttendancePanel },
      { id: "thoughts", label: "내 생각 남기기", render: el => renderThoughtPanel(el, "musician") },
      { id: "profile", label: "내 프로필", render: renderProfilePanel }
    ]);
  } else if (p.role === "fan") {
    setTabs([
      { id: "notices", label: "소식 · 공지", render: renderNoticesPanel },
      { id: "thoughts", label: "내 생각 남기기", render: el => renderThoughtPanel(el, "fan") },
      { id: "profile", label: "내 프로필", render: renderProfilePanel }
    ]);
  } else {
    // musician_pending — 프로필만
    setTabs([
      { id: "profile", label: "내 정보", render: renderProfilePanel }
    ]);
  }
}

/* ---------------------------------------------------------------------------
   Fan: notices
   --------------------------------------------------------------------------- */
async function renderNoticesPanel(panel) {
  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, "공연 소식 · 팬 공지"),
    h("p", { class: "panel-sub" }, "공연 우선 예매 안내, 팬 초대, 미공개 소식이 이곳에 올라옵니다.")
  ));
  const list = h("div", { class: "item-list" }, h("p", { class: "empty" }, "불러오는 중…"));
  panel.appendChild(list);

  const items = (await fetchCollection("fan_notices")).sort(byCreatedDesc);
  clear(list);
  if (!items.length) {
    list.appendChild(h("p", { class: "empty" }, "아직 팬 공지는 없습니다. 새 소식이 올라오면 이곳에 보입니다."));
    return;
  }
  items.forEach(n => {
    const head = h("div", { class: "item-head" },
      n.category ? h("span", { class: "tag" }, n.category) : null,
      h("h3", { class: "item-title" }, n.title || "공지"),
      h("span", { class: "item-meta" }, fmtDate(n.createdAt))
    );
    const body = n.body ? h("p", { class: "item-body" }, n.body) : null;
    const link = safeUrl(n.link);
    const foot = link ? h("div", { class: "item-foot" },
      h("a", { class: "item-link", href: link, target: "_blank", rel: "noopener" }, "자세히 보기 ↗")
    ) : null;
    list.appendChild(h("article", { class: "item" }, head, body, foot));
  });
}

/* ---------------------------------------------------------------------------
   Profile
   --------------------------------------------------------------------------- */
function renderProfilePanel(panel) {
  const p = state.profile;
  const isMusicianRole = p.role === "musician" || p.role === "musician_pending";
  let profilePhotoCtrl = null, profileTeamCtrl = null, profileTeamBox = null;

  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, "내 프로필"),
    h("p", { class: "panel-sub" }, "회원 정보와 프로필 사진·연주 프로필을 확인하고 수정할 수 있습니다.")
  ));

  const form = h("form", { class: "card form-grid", novalidate: true });
  form.appendChild(h("p", { class: "card-title" }, "Account"));
  form.appendChild(h("div", { class: "field" },
    h("label", null, "이메일"),
    h("input", { type: "email", value: p.email || "", readonly: true })
  ));

  if (isMusicianRole) {
    const photoBox = h("div", { class: "photo-picker" });
    form.appendChild(h("div", { class: "field" },
      h("span", { class: "field-label" }, "프로필 사진"),
      photoBox
    ));
    profilePhotoCtrl = createPhotoPicker(photoBox, { initial: p.photo || "", alt: "내 프로필 사진" });
  }

  form.appendChild(h("div", { class: "field" },
    h("label", { for: "pfName" }, "이름"),
    h("input", { id: "pfName", type: "text", maxlength: "40", value: p.name || "", required: true })
  ));

  if (p.role === "fan") {
    form.appendChild(h("div", { class: "opt-fields" },
      h("label", { class: "check-line" },
        h("input", { type: "checkbox", id: "pfNotify", checked: !!p.notify }),
        h("span", null, "공연 소식 · 《재즈 산책》 새 영상 알림을 이메일로 받겠습니다")
      )
    ));
  }

  if (isMusicianRole) {
    form.appendChild(h("div", { class: "field" },
      h("label", { for: "pfInstrument" }, "파트 · 악기"),
      h("input", { id: "pfInstrument", type: "text", maxlength: "40", value: p.instrument || "", placeholder: "예: 테너 색소폰" })
    ));

    const legacyTeams = userTeams(p).filter(t => !MEMBER_TEAMS.includes(t));
    profileTeamBox = h("div", { class: "team-chips", role: "group", "aria-label": "소속 팀 선택 (최소 1개, 최대 2개)" });
    const teamHint = h("p", { class: "field-hint", "aria-live": "polite" });
    form.appendChild(h("div", { class: "field" },
      h("span", { class: "field-label" }, "소속 팀 ", h("em", null, "1~2개 선택")),
      profileTeamBox,
      teamHint,
      legacyTeams.length
        ? h("p", { class: "field-hint" }, "이전에 입력된 소속 팀: " + legacyTeams.join(", ") + " — 위 6개 팀 중에서 다시 선택해 주세요.")
        : null
    ));
    profileTeamCtrl = createTeamChips(profileTeamBox, {
      initial: initialMemberTeams(p),
      hint: teamHint
    });

    form.appendChild(h("div", { class: "field" },
      h("label", { for: "pfBio" }, "연주 프로필"),
      h("textarea", { id: "pfBio", maxlength: "1200", placeholder: "주요 활동·경력·소개를 적어 주세요. 예: 서울재즈빅밴드 테너 색소폰, ○○ 공연·녹음 참여" }, p.bio || "")
    ));
  }

  form.appendChild(h("div", { class: "form-actions" },
    h("button", { type: "submit", class: "btn btn--brass btn--sm" }, "저장"),
    h("span", { class: "field-hint", id: "pfHint" })
  ));

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const hint = $("pfHint");
    if (hint) hint.textContent = "";
    const data = { name: $("pfName").value.trim() || p.name, updatedAt: serverTimestamp() };
    if (p.role === "fan") data.notify = $("pfNotify").checked;
    if (isMusicianRole) {
      const teams = profileTeamCtrl ? profileTeamCtrl.get() : [];
      if (teams.length < TEAM_MIN) {
        if (hint) hint.textContent = "소속 팀을 1개 이상 선택해 주세요.";
        if (profileTeamBox && profileTeamBox.scrollIntoView) profileTeamBox.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      if (teams.length > TEAM_MAX) {
        if (hint) hint.textContent = "소속 팀은 최대 2개까지 선택할 수 있습니다.";
        return;
      }
      data.instrument = $("pfInstrument").value.trim();
      data.teams = teams;
      data.team = teams.join(", ");
      data.bio = $("pfBio").value.trim();
      data.photo = profilePhotoCtrl ? profilePhotoCtrl.get() : "";
    }
    try {
      await updateDoc(doc(db, "users", state.user.uid), data);
      state.profile = Object.assign({}, state.profile, data);
      const keepTab = state.activeTab;
      toast("프로필을 저장했습니다.");
      renderApp();
      if (state.tabs.some(t => t.id === keepTab)) {
        state.activeTab = keepTab; renderTabs(); renderActiveTab();
      }
    } catch (err) {
      console.warn("profile save", err);
      if (hint) hint.textContent = "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    }
  });

  panel.appendChild(form);
}

/* ---------------------------------------------------------------------------
   Thoughts (fan / musician spaces)
   --------------------------------------------------------------------------- */
function thoughtItem(t, currentUid, onChanged) {
  const canDelete = t.authorUid === currentUid || (state.profile && state.profile.role === "admin");
  return h("article", { class: "thought-item" },
    h("div", { class: "thought-top" },
      h("span", { class: "thought-author" }, t.authorName || "회원"),
      h("span", { class: "thought-date" }, fmtDate(t.createdAt))
    ),
    h("p", { class: "thought-text" }, t.text || ""),
    canDelete ? h("div", { class: "thought-foot" },
      h("button", {
        type: "button", class: "btn btn--danger btn--sm",
        onclick: async () => {
          if (!window.confirm("이 글을 삭제할까요?")) return;
          try { await deleteDoc(doc(db, "thoughts", t.id)); onChanged && onChanged(); }
          catch (err) { console.warn(err); toast("삭제하지 못했습니다."); }
        }
      }, "삭제")
    ) : null
  );
}

async function renderThoughtPanel(panel, space) {
  const isMusicianSpace = space === "musician";
  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, isMusicianSpace ? "뮤지션 · 내 생각 남기기" : "팬 · 내 생각 남기기"),
    h("p", { class: "panel-sub" }, isMusicianSpace
      ? "승인된 소속 뮤지션만 볼 수 있는 공간입니다. 연습·무대·악보에 대한 생각을 나눠 주세요."
      : "공연을 보고 느낀 점, 좋았던 무대, 바라는 점을 자유롭게 남겨 주세요. 남긴 글은 누구나 볼 수 있습니다.")
  ));

  const list = h("div", { class: "thought-list" }, h("p", { class: "empty" }, "불러오는 중…"));

  const counter = h("span", { class: "char-count" }, "0 / 2000");
  const textarea = h("textarea", {
    id: "thoughtText", maxlength: "2000", required: true,
    placeholder: isMusicianSpace ? "연습 · 무대 · 편곡에 대한 생각을 적어 주세요." : "공연에서 좋았던 순간을 적어 주세요."
  });
  textarea.addEventListener("input", () => { counter.textContent = textarea.value.length + " / 2000"; });

  const form = h("form", { class: "card thought-form", novalidate: true },
    h("p", { class: "card-title" }, "New Thought"),
    h("div", { class: "field" }, h("label", { for: "thoughtText" }, "내 생각"), textarea),
    h("div", { class: "thought-form-foot" }, counter,
      h("button", { type: "submit", class: "btn btn--brass btn--sm" }, "남기기"))
  );

  async function refresh() {
    const items = (await fetchCollection("thoughts", [["space", "==", space]])).sort(byCreatedDesc);
    clear(list);
    if (!items.length) {
      list.appendChild(h("p", { class: "empty" }, isMusicianSpace
        ? "아직 뮤지션 공간에 남긴 생각이 없습니다. 첫 글을 남겨 보세요."
        : "아직 남겨진 생각이 없습니다. 첫 생각을 남겨 보세요."));
      return;
    }
    items.forEach(t => list.appendChild(thoughtItem(t, state.user.uid, refresh)));
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const text = textarea.value.trim();
    if (!text) { toast("내용을 입력해 주세요."); return; }
    const p = state.profile;
    try {
      await addDoc(collection(db, "thoughts"), {
        space: space,
        authorUid: state.user.uid,
        authorName: p.name || state.user.email,
        text: text,
        createdAt: serverTimestamp()
      });
      textarea.value = "";
      counter.textContent = "0 / 2000";
      toast("남겼습니다.");
      refresh();
    } catch (err) {
      console.warn("thought add", err);
      toast("등록하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    }
  });

  panel.appendChild(form);
  panel.appendChild(list);
  refresh();
}

async function loadPublicThoughts() {
  const list = $("publicThoughtList");
  if (!list) return;
  clear(list);
  const items = (await fetchCollection("thoughts", [["space", "==", "fan"]])).sort(byCreatedDesc).slice(0, 12);
  if (!items.length) {
    list.appendChild(h("p", { class: "empty" }, "아직 팬들의 생각이 없습니다. 첫 번째 생각을 남겨 보세요."));
    return;
  }
  items.forEach(t => {
    list.appendChild(h("article", { class: "thought-item" },
      h("div", { class: "thought-top" },
        h("span", { class: "thought-author" }, t.authorName || "팬"),
        h("span", { class: "thought-date" }, fmtDate(t.createdAt))
      ),
      h("p", { class: "thought-text" }, t.text || "")
    ));
  });
}

/* ---------------------------------------------------------------------------
   Musician: schedule / resources / attendance
   --------------------------------------------------------------------------- */
function scheduleCard(s, attendanceStatus, onSave) {
  const whenParts = [];
  if (s.when) whenParts.push(h("span", null, h("b", null, "일시"), s.when));
  if (s.callTime) whenParts.push(h("span", null, h("b", null, "콜타임"), h("span", { class: "sched-call" }, s.callTime)));
  const current = attendanceStatus ? attendanceStatus.status : "";
  const btns = h("div", { class: "att-btns" });
  ["attend", "absent", "substitute"].forEach(st => {
    btns.appendChild(h("button", {
      type: "button",
      class: "att-btn" + (current === st ? " is-active" : ""),
      "data-status": st,
      onclick: () => onSave && onSave(st, cardEl)
    }, ATT_STATUS[st]));
  });
  const statusText = h("span", { class: "att-status" },
    current ? h("span", null, "내 응답: ", h("b", null, ATT_STATUS[current])) : "아직 응답하지 않았습니다.");

  const memoInput = h("input", {
    class: "inline-input", type: "text", maxlength: "120",
    placeholder: "메모 (선택) — 예: 20분 늦게 도착, 대타 가능 시간",
    value: attendanceStatus && attendanceStatus.memo ? attendanceStatus.memo : ""
  });

  const cardEl = h("article", { class: "sched" },
    h("div", { class: "sched-head" },
      h("h3", { class: "item-title" }, s.title || "일정"),
      s.team ? h("span", { class: "tag" }, s.team) : null
    ),
    whenParts.length ? h("p", { class: "sched-when" }, whenParts) : null,
    s.place ? h("p", { class: "sched-place" }, s.place) : null,
    s.note ? h("p", { class: "sched-note" }, s.note) : null,
    onSave ? h("div", null,
      h("div", { class: "att-row" }, statusText, btns),
      h("div", { class: "att-memo" }, memoInput)
    ) : null
  );

  if (onSave) {
    cardEl.querySelectorAll(".att-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const memo = memoInput.value.trim();
        onSave(btn.dataset.status, cardEl, memo);
      });
    });
  }
  return cardEl;
}

async function renderSchedulePanel(panel) {
  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, "일정 · 콜타임"),
    h("p", { class: "panel-sub" }, "팀별 연습과 공연 일정, 콜타임을 확인합니다.")
  ));
  const list = h("div", { class: "item-list" }, h("p", { class: "empty" }, "불러오는 중…"));
  panel.appendChild(list);

  const items = (await fetchCollection("musician_resources", [["type", "==", "schedule"]])).sort(byCreatedDesc);
  clear(list);
  if (!items.length) {
    list.appendChild(h("p", { class: "empty" }, "아직 등록된 일정이 없습니다. 단장님이 일정을 올리면 이곳에 보입니다."));
    return;
  }
  items.forEach(s => list.appendChild(scheduleCard(s, null, null)));
}

async function renderResourcesPanel(panel) {
  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, "악보 · 연습 음원"),
    h("p", { class: "panel-sub" }, "파트별 악보와 연습용 음원 링크가 이곳에 모입니다.")
  ));
  const list = h("div", { class: "item-list" }, h("p", { class: "empty" }, "불러오는 중…"));
  panel.appendChild(list);

  const items = (await fetchCollection("musician_resources", [["type", "==", "resource"]])).sort(byCreatedDesc);
  clear(list);
  if (!items.length) {
    list.appendChild(h("p", { class: "empty" }, "아직 등록된 악보 · 연습 음원이 없습니다."));
    return;
  }
  items.forEach(r => {
    const link = safeUrl(r.link);
    list.appendChild(h("article", { class: "item" },
      h("div", { class: "item-head" },
        r.part ? h("span", { class: "tag" }, r.part) : h("span", { class: "tag tag--soft" }, "전 파트"),
        r.team ? h("span", { class: "tag tag--ink" }, r.team) : null,
        h("h3", { class: "item-title" }, r.title || "자료"),
        h("span", { class: "item-meta" }, fmtDate(r.createdAt))
      ),
      r.body ? h("p", { class: "item-body" }, r.body) : null,
      link ? h("div", { class: "item-foot" },
        h("a", { class: "item-link", href: link, target: "_blank", rel: "noopener" }, "악보 · 음원 열기 ↗")
      ) : null
    ));
  });
}

async function renderAttendancePanel(panel) {
  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, "참석 · 대타 체크"),
    h("p", { class: "panel-sub" }, "합주 · 공연 일정마다 참석 여부와 대타 필요 여부를 남겨 주세요.")
  ));
  const list = h("div", { class: "item-list" }, h("p", { class: "empty" }, "불러오는 중…"));
  panel.appendChild(list);

  const [schedules, myAtt] = await Promise.all([
    fetchCollection("musician_resources", [["type", "==", "schedule"]]),
    fetchCollection("attendance", [["uid", "==", state.user.uid]])
  ]);
  const attMap = {};
  myAtt.forEach(a => { if (a.eventId) attMap[a.eventId] = a; });

  clear(list);
  if (!schedules.length) {
    list.appendChild(h("p", { class: "empty" }, "등록된 일정이 없습니다. 단장님이 일정을 올리면 이곳에 보입니다."));
    return;
  }
  const p = state.profile;
  schedules.sort(byCreatedDesc).forEach(s => {
    const card = scheduleCard(s, attMap[s.id] || null, async (status, cardEl, memo) => {
      const attId = state.user.uid + "_" + s.id;
      try {
        await setDoc(doc(db, "attendance", attId), {
          uid: state.user.uid,
          name: p.name || "",
          eventId: s.id,
          eventTitle: s.title || "",
          eventWhen: s.when || "",
          status: status,
          memo: memo || "",
          updatedAt: serverTimestamp()
        }, { merge: true });
        attMap[s.id] = { status: status, memo: memo || "" };
        // refresh card state
        cardEl.querySelectorAll(".att-btn").forEach(b => b.classList.toggle("is-active", b.dataset.status === status));
        cardEl.querySelector(".att-status").textContent = "";
        cardEl.querySelector(".att-status").append("내 응답: ", h("b", null, ATT_STATUS[status]));
        toast(ATT_STATUS[status] + "(으)로 저장했습니다.");
      } catch (err) {
        console.warn("attendance save", err);
        toast("저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
    });
    list.appendChild(card);
  });
}

/* ---------------------------------------------------------------------------
   Admin (김남균 단장)
   --------------------------------------------------------------------------- */
function adminMemberRow(u, opts) {
  const teams = userTeams(u);
  const metaParts = [u.instrument || "파트 미입력", u.email || ""].filter(Boolean);
  const dateStr = fmtDate(opts.date);
  if (dateStr) metaParts.push((opts.dateLabel || "") + " " + dateStr);
  return h("div", { class: "member-row" },
    h("div", { class: "member-row-main member-row-main--profile" },
      memberPhotoThumb(u, "member-thumb"),
      h("div", { class: "member-row-text" },
        h("p", { class: "member-row-name" }, u.name || "(이름 없음)"),
        teams.length
          ? h("span", { class: "member-row-teams" }, ...teams.map(t => h("span", { class: "tag" }, t)))
          : h("span", { class: "member-row-teams" }, h("span", { class: "tag tag--soft" }, "소속 팀 미입력")),
        h("p", { class: "member-row-meta" }, metaParts.join(" · ")),
        u.bio
          ? h("p", { class: "member-row-bio" }, h("b", null, "연주 프로필"), u.bio)
          : h("p", { class: "member-row-bio is-empty" }, "연주 프로필 미입력")
      )
    ),
    h("div", { class: "member-row-actions" }, opts.actions)
  );
}

async function renderAdminMembers(panel) {
  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, "뮤지션 승인 · 회원"),
    h("p", { class: "panel-sub" }, "소속 뮤지션 가입 신청을 승인하면 뮤지션 공간이 열립니다.")
  ));

  const pendingWrap = h("div", { class: "card" }, h("p", { class: "card-title" }, "승인 대기 — Musician Pending"));
  const pendingList = h("div", null, h("p", { class: "empty" }, "불러오는 중…"));
  pendingWrap.appendChild(pendingList);
  panel.appendChild(pendingWrap);

  const musWrap = h("div", { class: "card admin-sub" }, h("p", { class: "card-title" }, "소속 뮤지션 — Approved"));
  const musList = h("div", null, h("p", { class: "empty" }, "불러오는 중…"));
  musWrap.appendChild(musList);
  panel.appendChild(musWrap);

  const fanWrap = h("div", { class: "card admin-sub" }, h("p", { class: "card-title" }, "팬 — Fans"));
  const fanList = h("div", null, h("p", { class: "empty" }, "불러오는 중…"));
  fanWrap.appendChild(fanList);
  panel.appendChild(fanWrap);

  async function refresh() {
    const [pending, musicians, fans] = await Promise.all([
      fetchCollection("users", [["role", "==", "musician_pending"]]),
      fetchCollection("users", [["role", "==", "musician"]]),
      fetchCollection("users", [["role", "==", "fan"]])
    ]);
    pending.sort(byCreatedDesc); musicians.sort(byCreatedDesc); fans.sort(byCreatedDesc);

    clear(pendingList);
    if (!pending.length) pendingList.appendChild(h("p", { class: "empty" }, "승인 대기 중인 신청이 없습니다."));
    pending.forEach(u => {
      pendingList.appendChild(adminMemberRow(u, {
        date: u.createdAt, dateLabel: "신청",
        actions: [
          h("button", {
            type: "button", class: "btn btn--brass btn--sm",
            onclick: async () => {
              try {
                await updateDoc(doc(db, "users", u.id), { role: "musician", approvedAt: serverTimestamp(), approvedBy: state.user.email });
                toast((u.name || "회원") + " 님을 승인했습니다.");
                refresh();
              } catch (err) { console.warn(err); toast("승인하지 못했습니다."); }
            }
          }, "승인"),
          h("button", {
            type: "button", class: "btn btn--danger btn--sm",
            onclick: async () => {
              if (!window.confirm((u.name || "회원") + " 님의 가입 신청을 거절할까요? 팬 계정으로 전환됩니다.")) return;
              try {
                await updateDoc(doc(db, "users", u.id), { role: "fan", rejectedAt: serverTimestamp(), rejectedBy: state.user.email });
                toast("거절했습니다. 팬 계정으로 전환되었습니다.");
                refresh();
              } catch (err) { console.warn(err); toast("처리하지 못했습니다."); }
            }
          }, "거절")
        ]
      }));
    });

    clear(musList);
    if (!musicians.length) musList.appendChild(h("p", { class: "empty" }, "아직 승인된 뮤지션이 없습니다."));
    musicians.forEach(u => {
      musList.appendChild(adminMemberRow(u, {
        date: u.approvedAt, dateLabel: "승인",
        actions: [
          h("button", {
            type: "button", class: "btn btn--outline-dark btn--sm",
            onclick: async () => {
              if (!window.confirm((u.name || "회원") + " 님을 승인 취소할까요?")) return;
              try {
                await updateDoc(doc(db, "users", u.id), { role: "musician_pending" });
                toast("승인을 취소했습니다.");
                refresh();
              } catch (err) { console.warn(err); toast("처리하지 못했습니다."); }
            }
          }, "승인 취소")
        ]
      }));
    });

    clear(fanList);
    if (!fans.length) fanList.appendChild(h("p", { class: "empty" }, "아직 가입한 팬이 없습니다."));
    fans.forEach(u => {
      fanList.appendChild(h("div", { class: "member-row" },
        h("div", { class: "member-row-main" },
          h("p", { class: "member-row-name" }, u.name || "(이름 없음)"),
          h("p", { class: "member-row-meta" },
            (u.email || ""), " · ", fmtDate(u.createdAt), u.notify ? " · 소식 알림 수신" : " · 알림 거부")
        ),
        h("div", { class: "member-row-actions" })
      ));
    });
  }

  refresh();
}

async function renderAdminNotices(panel) {
  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, "팬 공지 등록"),
    h("p", { class: "panel-sub" }, "우선 예매 · 팬 초대 · 미공개 소식을 팬 회원에게 전합니다.")
  ));

  const catSel = h("select", { id: "noticeCat" });
  NOTICE_CATEGORIES.forEach(c => catSel.appendChild(h("option", { value: c }, c)));

  const form = h("form", { class: "card form-grid", novalidate: true },
    h("p", { class: "card-title" }, "New Fan Notice"),
    h("div", { class: "field-row" },
      h("div", { class: "field" }, h("label", { for: "noticeCat" }, "분류"), catSel),
      h("div", { class: "field" }, h("label", { for: "noticeTitle" }, "제목"), h("input", { id: "noticeTitle", type: "text", maxlength: "80", required: true }))
    ),
    h("div", { class: "field" }, h("label", { for: "noticeBody" }, "내용"), h("textarea", { id: "noticeBody", maxlength: "2000" })),
    h("div", { class: "field" }, h("label", { for: "noticeLink" }, "링크 (선택)"), h("input", { id: "noticeLink", type: "url", placeholder: "https://..." })),
    h("div", { class: "form-actions" }, h("button", { type: "submit", class: "btn btn--brass btn--sm" }, "공지 등록"))
  );
  panel.appendChild(form);

  const list = h("div", { class: "item-list admin-sub" }, h("p", { class: "empty" }, "불러오는 중…"));
  panel.appendChild(list);

  async function refresh() {
    const items = (await fetchCollection("fan_notices")).sort(byCreatedDesc);
    clear(list);
    if (!items.length) { list.appendChild(h("p", { class: "empty" }, "등록된 팬 공지가 없습니다.")); return; }
    items.forEach(n => {
      const link = safeUrl(n.link);
      list.appendChild(h("article", { class: "item" },
        h("div", { class: "item-head" },
          n.category ? h("span", { class: "tag" }, n.category) : null,
          h("h3", { class: "item-title" }, n.title || "공지"),
          h("span", { class: "item-meta" }, fmtDate(n.createdAt))
        ),
        n.body ? h("p", { class: "item-body" }, n.body) : null,
        h("div", { class: "item-foot" },
          link ? h("a", { class: "item-link", href: link, target: "_blank", rel: "noopener" }, "링크 ↗") : h("span"),
          h("button", {
            type: "button", class: "btn btn--danger btn--sm",
            onclick: async () => {
              if (!window.confirm("이 공지를 삭제할까요?")) return;
              try { await deleteDoc(doc(db, "fan_notices", n.id)); toast("삭제했습니다."); refresh(); }
              catch (err) { console.warn(err); toast("삭제하지 못했습니다."); }
            }
          }, "삭제")
        )
      ));
    });
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const title = $("noticeTitle").value.trim();
    if (!title) { toast("제목을 입력해 주세요."); return; }
    try {
      const payload = { category: catSel.value, title: title, body: $("noticeBody").value.trim(), link: $("noticeLink").value.trim(), createdAt: serverTimestamp() };
      await addDoc(collection(db, "fan_notices"), payload);
      form.reset();
      toast("팬 공지를 등록했습니다.");
      refresh();
    } catch (err) { console.warn(err); toast("등록하지 못했습니다."); }
  });

  refresh();
}

async function renderAdminResources(panel) {
  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, "뮤지션 자료 등록"),
    h("p", { class: "panel-sub" }, "팀별 일정·콜타임과 파트별 악보·연습 음원 링크를 올립니다. 승인된 소속 뮤지션만 볼 수 있습니다.")
  ));

  const typeSel = h("select", { id: "resType" },
    h("option", { value: "schedule" }, "일정 · 콜타임"),
    h("option", { value: "resource" }, "악보 · 연습 음원"));
  const teamSel = h("select", { id: "resTeam" });
  RESOURCE_TEAMS.forEach(t => teamSel.appendChild(h("option", { value: t }, t)));

  const schedFields = h("div", { class: "form-grid" },
    h("div", { class: "field-row" },
      h("div", { class: "field" }, h("label", { for: "resWhen" }, "일시"), h("input", { id: "resWhen", type: "text", maxlength: "80", placeholder: "예: 매주 화요일 19:30 – 21:30" })),
      h("div", { class: "field" }, h("label", { for: "resCall" }, "콜타임"), h("input", { id: "resCall", type: "text", maxlength: "40", placeholder: "예: 19:30" }))
    ),
    h("div", { class: "field" }, h("label", { for: "resPlace" }, "장소"), h("input", { id: "resPlace", type: "text", maxlength: "120", placeholder: "예: 이종우음악연습실" }))
  );

  const resFields = h("div", { class: "form-grid", hidden: true },
    h("div", { class: "field-row" },
      h("div", { class: "field" }, h("label", { for: "resPart" }, "파트 (비우면 전 파트)"), h("input", { id: "resPart", type: "text", maxlength: "40", placeholder: "예: 테너 색소폰" })),
      h("div", { class: "field" }, h("label", { for: "resLink" }, "악보 · 연습 음원 링크"), h("input", { id: "resLink", type: "url", placeholder: "https://..." }))
    )
  );

  typeSel.addEventListener("change", () => {
    const isSched = typeSel.value === "schedule";
    schedFields.hidden = !isSched;
    resFields.hidden = isSched;
  });

  const form = h("form", { class: "card form-grid", novalidate: true },
    h("p", { class: "card-title" }, "New Musician Resource"),
    h("div", { class: "field-row" },
      h("div", { class: "field" }, h("label", { for: "resType" }, "종류"), typeSel),
      h("div", { class: "field" }, h("label", { for: "resTeam" }, "소속 팀"), teamSel)
    ),
    h("div", { class: "field" }, h("label", { for: "resTitle" }, "제목"), h("input", { id: "resTitle", type: "text", maxlength: "100", required: true })),
    schedFields,
    resFields,
    h("div", { class: "field" }, h("label", { for: "resBody" }, "설명 (선택)"), h("textarea", { id: "resBody", maxlength: "1200" })),
    h("div", { class: "form-actions" },
      h("button", { type: "submit", class: "btn btn--brass btn--sm" }, "등록"),
      h("button", { type: "button", class: "btn btn--outline-dark btn--sm", id: "seedBtn" }, "기본 일정 3개 불러오기")
    )
  );
  panel.appendChild(form);

  const list = h("div", { class: "item-list admin-sub" }, h("p", { class: "empty" }, "불러오는 중…"));
  panel.appendChild(list);

  async function refresh() {
    const items = (await fetchCollection("musician_resources")).sort(byCreatedDesc);
    clear(list);
    if (!items.length) { list.appendChild(h("p", { class: "empty" }, "등록된 뮤지션 자료가 없습니다.")); return; }
    items.forEach(r => {
      const link = safeUrl(r.link);
      const isSched = r.type === "schedule";
      list.appendChild(h("article", { class: "item" },
        h("div", { class: "item-head" },
          h("span", { class: "tag" + (isSched ? " tag--ink" : "") }, isSched ? "일정 · 콜타임" : "악보 · 연습 음원"),
          r.team ? h("span", { class: "tag tag--soft" }, r.team) : null,
          r.part ? h("span", { class: "tag tag--soft" }, r.part) : null,
          h("h3", { class: "item-title" }, r.title || "자료"),
          h("span", { class: "item-meta" }, fmtDate(r.createdAt))
        ),
        isSched ? h("p", { class: "item-body" },
          [r.when || "", r.callTime ? "콜타임 " + r.callTime : "", r.place || ""].filter(Boolean).join(" · ")) : null,
        r.body ? h("p", { class: "item-body" }, r.body) : null,
        h("div", { class: "item-foot" },
          link ? h("a", { class: "item-link", href: link, target: "_blank", rel: "noopener" }, "링크 ↗") : h("span"),
          h("button", {
            type: "button", class: "btn btn--danger btn--sm",
            onclick: async () => {
              if (!window.confirm("이 자료를 삭제할까요?")) return;
              try { await deleteDoc(doc(db, "musician_resources", r.id)); toast("삭제했습니다."); refresh(); }
              catch (err) { console.warn(err); toast("삭제하지 못했습니다."); }
            }
          }, "삭제")
        )
      ));
    });
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const type = typeSel.value;
    const title = $("resTitle").value.trim();
    if (!title) { toast("제목을 입력해 주세요."); return; }
    const payload = { type: type, team: teamSel.value, title: title, body: $("resBody").value.trim(), createdAt: serverTimestamp() };
    if (type === "schedule") {
      payload.when = $("resWhen").value.trim();
      payload.callTime = $("resCall").value.trim();
      payload.place = $("resPlace").value.trim();
    } else {
      payload.part = $("resPart").value.trim();
      payload.link = $("resLink").value.trim();
    }
    try {
      await addDoc(collection(db, "musician_resources"), payload);
      form.reset();
      schedFields.hidden = false; resFields.hidden = true;
      toast("등록했습니다.");
      refresh();
    } catch (err) { console.warn(err); toast("등록하지 못했습니다."); }
  });

  $("seedBtn").addEventListener("click", async () => {
    if (!window.confirm("기본 일정 3개(서울재즈빅밴드 · 서울청소년 빅밴드 · 서울 아마추어 팝스 오케스트라)를 등록할까요?")) return;
    try {
      for (const s of SEED_SCHEDULES) {
        await addDoc(collection(db, "musician_resources"), Object.assign({ type: "schedule", createdAt: serverTimestamp() }, s));
      }
      toast("기본 일정 3개를 등록했습니다.");
      refresh();
    } catch (err) { console.warn(err); toast("등록하지 못했습니다."); }
  });

  refresh();
}

async function renderAdminThoughts(panel) {
  panel.appendChild(h("div", { class: "panel-head" },
    h("h2", { class: "panel-title" }, "생각 게시판 관리"),
    h("p", { class: "panel-sub" }, "팬 공간과 뮤지션 공간에 남겨진 생각을 확인하고 관리합니다.")
  ));

  const fanWrap = h("div", { class: "card" }, h("p", { class: "card-title" }, "팬 공간 — Fan Thoughts"));
  const fanList = h("div", { class: "thought-list" }, h("p", { class: "empty" }, "불러오는 중…"));
  fanWrap.appendChild(fanList);
  panel.appendChild(fanWrap);

  const musWrap = h("div", { class: "card admin-sub" }, h("p", { class: "card-title" }, "뮤지션 공간 — Musician Thoughts"));
  const musList = h("div", { class: "thought-list" }, h("p", { class: "empty" }, "불러오는 중…"));
  musWrap.appendChild(musList);
  panel.appendChild(musWrap);

  async function refresh() {
    const [fan, mus] = await Promise.all([
      fetchCollection("thoughts", [["space", "==", "fan"]]),
      fetchCollection("thoughts", [["space", "==", "musician"]])
    ]);
    clear(fanList); clear(musList);
    fan.sort(byCreatedDesc); mus.sort(byCreatedDesc);
    if (!fan.length) fanList.appendChild(h("p", { class: "empty" }, "팬 공간에 남겨진 생각이 없습니다."));
    fan.forEach(t => fanList.appendChild(thoughtItem(t, state.user.uid, refresh)));
    if (!mus.length) musList.appendChild(h("p", { class: "empty" }, "뮤지션 공간에 남겨진 생각이 없습니다."));
    mus.forEach(t => musList.appendChild(thoughtItem(t, state.user.uid, refresh)));
  }

  refresh();
}

/* ---------------------------------------------------------------------------
   Admin: visitor statistics — site_stats/{YYYY-MM-DD} (KST, written by stats.js)
   --------------------------------------------------------------------------- */
function kstDateKey(date) {
  const d = date || new Date();
  try {
    const s = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  } catch { /* fall through */ }
  const kst = new Date(d.getTime() + 9 * 3600 * 1000);
  const pad = n => (n < 10 ? "0" : "") + n;
  return kst.getUTCFullYear() + "-" + pad(kst.getUTCMonth() + 1) + "-" + pad(kst.getUTCDate());
}

function kstDateDaysAgo(days) {
  return kstDateKey(new Date(Date.now() - days * 86400000));
}

function statNum(v) {
  return (typeof v === "number" && isFinite(v) && v >= 0) ? v : 0;
}

const STAT_PAGES = [
  { id: "home", label: "홈페이지", path: "/" },
  { id: "card", label: "웹 명함", path: "/card/" },
  { id: "member", label: "회원 공간", path: "/member/" }
];

function statDateLabel(id, isToday) {
  if (isToday) return "오늘 · " + id.slice(5).replace("-", ".");
  const d = new Date(id + "T00:00:00+09:00");
  if (Number.isNaN(d.getTime())) return id;
  const wd = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  return id.slice(5).replace("-", ".") + " (" + wd + ")";
}

function statsSummaryCard(label, value, sub) {
  return h("div", { class: "stat-card" },
    h("p", { class: "stat-label" }, label),
    h("p", { class: "stat-value" }, value.toLocaleString("ko-KR")),
    h("p", { class: "stat-sub" }, sub)
  );
}

async function renderAdminStats(panel) {
  const refreshBtn = h("button", { type: "button", id: "statsRefresh", class: "btn btn--outline btn--sm" }, "새로고침");
  panel.appendChild(h("div", { class: "panel-head stats-head" },
    h("div", null,
      h("h2", { class: "panel-title" }, "방문자 통계"),
      h("p", { class: "panel-sub" }, "홈페이지 · 웹 명함 · 회원 공간의 일별 방문자와 페이지 조회입니다. 한국 시간 기준이며, 통계는 단장님만 볼 수 있습니다.")
    ),
    refreshBtn
  ));

  const body = h("div", { class: "stats-body" }, h("p", { class: "empty" }, "불러오는 중…"));
  panel.appendChild(body);
  refreshBtn.addEventListener("click", () => refresh(true));

  async function refresh(manual) {
    if (manual) {
      clear(body);
      body.appendChild(h("p", { class: "empty" }, "불러오는 중…"));
    }
    const docs = await fetchCollection("site_stats");
    const byDate = new Map();
    docs.forEach(d => { if (/^\d{4}-\d{2}-\d{2}$/.test(d.id)) byDate.set(d.id, d); });

    const today = kstDateKey();
    const days14 = [];
    for (let i = 0; i < 14; i++) days14.push(kstDateDaysAgo(i));
    const days7 = days14.slice(0, 7);
    const allDates = Array.from(byDate.keys());

    const get = (dateId, field) => { const d = byDate.get(dateId); return d ? statNum(d[field]) : 0; };
    const sum = (ids, field) => ids.reduce((acc, id) => acc + get(id, field), 0);
    const fmt = n => n.toLocaleString("ko-KR");

    const todayUnique = get(today, "unique");
    const todayViews = get(today, "views");
    const weekUnique = sum(days7, "unique");
    const weekViews = sum(days7, "views");
    const totalUnique = sum(allDates, "unique");
    const totalViews = sum(allDates, "views");

    clear(body);

    body.appendChild(h("div", { class: "stats-grid" },
      statsSummaryCard("오늘 방문자", todayUnique, "페이지 조회 " + fmt(todayViews) + "회"),
      statsSummaryCard("최근 7일 방문자", weekUnique, "페이지 조회 " + fmt(weekViews) + "회"),
      statsSummaryCard("누적 방문자", totalUnique, "페이지 조회 " + fmt(totalViews) + "회")
    ));

    body.appendChild(h("section", { class: "card stats-card" },
      h("p", { class: "card-title" }, "페이지별 방문자"),
      h("div", { class: "stats-pages" },
        STAT_PAGES.map(pg => h("div", { class: "stats-page" },
          h("p", { class: "stats-page-name" }, pg.label, h("span", { class: "stats-page-path" }, pg.path)),
          h("dl", { class: "stats-page-nums" },
            h("div", null, h("dt", null, "오늘"), h("dd", null, fmt(get(today, pg.id + "_unique")) + "명 · 조회 " + fmt(get(today, pg.id + "_views")) + "회")),
            h("div", null, h("dt", null, "최근 7일"), h("dd", null, fmt(sum(days7, pg.id + "_unique")) + "명")),
            h("div", null, h("dt", null, "누적"), h("dd", null, fmt(sum(allDates, pg.id + "_unique")) + "명"))
          )
        ))
      )
    ));

    const cell = (dateId, field) => byDate.has(dateId) ? fmt(get(dateId, field)) : "–";
    const rows = days14.map((id, idx) => h("tr", { class: id === today ? "is-today" : null },
      h("th", { scope: "row" }, statDateLabel(id, idx === 0)),
      h("td", null, cell(id, "home_unique")),
      h("td", null, cell(id, "card_unique")),
      h("td", null, cell(id, "member_unique")),
      h("td", null, cell(id, "unique")),
      h("td", null, cell(id, "views"))
    ));

    body.appendChild(h("section", { class: "card stats-card" },
      h("p", { class: "card-title" }, "최근 14일 일별 내역"),
      h("div", { class: "stats-table-wrap" },
        h("table", { class: "stats-table" },
          h("thead", null, h("tr", null,
            h("th", { scope: "col" }, "날짜"),
            h("th", { scope: "col" }, "홈페이지"),
            h("th", { scope: "col" }, "웹 명함"),
            h("th", { scope: "col" }, "회원 공간"),
            h("th", { scope: "col" }, "방문자"),
            h("th", { scope: "col" }, "조회")
          )),
          h("tbody", null, rows)
        )
      ),
      h("p", { class: "stats-note" }, "방문자 = 같은 브라우저에서 그날 처음 들어온 분(고유 방문), 조회 = 페이지가 열린 횟수. 페이지별 숫자는 그 페이지에 그날 처음 들어온 분 기준입니다. \u201c–\u201d는 기록이 없는 날입니다."),
      docs.length === 0 ? h("p", { class: "stats-note" }, "아직 기록된 방문이 없습니다. 방문자가 페이지를 열면 자동으로 기록됩니다.") : null
    ));
  }

  refresh(false);
}

/* ---------------------------------------------------------------------------
   Wire up
   --------------------------------------------------------------------------- */
function init() {
  document.querySelectorAll(".auth-tab").forEach(btn => {
    btn.addEventListener("click", () => setAuthTab(btn.dataset.authtab));
  });
  document.querySelectorAll('input[name="signupType"]').forEach(r => r.addEventListener("change", syncSignupType));
  document.querySelectorAll('input[name="onboardType"]').forEach(r => r.addEventListener("change", syncOnboardType));

  // 소속 팀 선택(6개 중 1~2개)과 프로필 사진 선택기 — 가입·온보딩 폼에 미리 붙여 둔다
  signupTeamCtrl = createTeamChips($("suTeamChips"), { hint: $("suTeamHint") });
  signupPhotoCtrl = createPhotoPicker($("suPhotoPicker"), { alt: "가입 프로필 사진" });
  onboardTeamCtrl = createTeamChips($("obTeamChips"), { hint: $("obTeamHint") });
  onboardPhotoCtrl = createPhotoPicker($("obPhotoPicker"), { alt: "가입 프로필 사진" });

  $("loginForm").addEventListener("submit", handleLogin);
  $("signupForm").addEventListener("submit", handleSignup);
  $("resetBtn").addEventListener("click", handleReset);
  $("googleBtn").addEventListener("click", handleGoogle);
  $("onboardForm").addEventListener("submit", handleOnboard);
  $("onboardLogout").addEventListener("click", logout);
  $("logoutBtn").addEventListener("click", logout);

  syncSignupType();
  syncOnboardType();
  showView("loading");

  // Google redirect(모바일) 결과 처리 — 리스너를 먼저 등록해 getRedirectResult가 늦어도 화면이 멈추지 않게 한다.
  getRedirectResult(auth).then(() => {}).catch(err => {
    showView("auth");
    showAuthMsg(authErrorText(err));
  });

  setPersistence(auth, browserLocalPersistence).catch(() => {});

  onAuthStateChanged(auth, async user => {
    if (state.pendingSignup && user) return; // 가입 문서를 쓰는 중에는 잠시 대기
    try {
      await boot(user);
    } catch (err) {
      console.warn("boot failed", err);
      showView("auth");
      showAuthMsg("회원 정보를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.");
    }
  });

  // 안전장치: 로딩 화면이 오래 머물면 안내 문구 표시
  setTimeout(() => {
    if (!views.loading.hidden) {
      views.loading.textContent = "로그인 상태를 확인하는 중입니다… 이 화면이 계속되면 새로고침해 주세요.";
    }
  }, 12000);
}

init();
