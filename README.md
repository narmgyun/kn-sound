# KN Sound — 홈페이지 (정적 사이트)

김남균 님이 이끄는 음악 레이블 **KN Sound**의 원페이지 사이트입니다.
서버·빌드 도구 없이 `index.html` 하나로 동작하는 정적 사이트라, 아래 정적 호스팅에
그대로 올리면 됩니다.

- 확정 도메인: **knsoundmusic.com** (canonical·OG·푸터·문의 섹션에 반영됨)
- 레이블명: **KN Sound** (도메인과 별개로 유지)
- 대표 문의: narmgyun@gmail.com · 010-8966-1820

## 구성

```
kn-sound-web/
  index.html        페이지 본문(전부 여기 있음)
  styles.css        디자인·반응형
  script.js         헤더 상태, 모바일 메뉴, 스크롤 등장 효과
  stats.js          방문자 통계(Firestore REST, 홈·웹 명함·회원 공간 공용)
  CNAME             GitHub Pages 커스텀 도메인 (knsoundmusic.com)
  robots.txt
  assets/
    hero-stage.jpg  히어로 배경 (AI 생성 이미지, 편집 자유)
    brass-detail.jpg 소개 섹션 이미지
    janus-20270115-poster.jpg  2027.01.15 야누스 특별 공연(All-Original 단독 무대) 포스터 (원본 1440×1800 → 1080×1350 최적화)
    workshop-20270202-poster.jpg  2027.02.02 리듬섹션 어레인징 워크샵 포스터 v2 (1080×1350 JPEG q86, 제목 "어떤 곡을 연주하던 같은 느낌이신가요? / 소편성 어레인징에서 답을 찾아 보세요", 타임테이블 제외, 금색 구분선·로고·QR, 상단 배경: 라이브 연주 사진 IMG_8177)
    workshop-photo-01.jpg · workshop-photo-02.jpg · workshop-photo-03.jpg  워크샵 카드 갤러리 — 야누스 무대 셀카·전체 무대·라이브 클럽 풀 편성(1200×900/800, q86)
    janus-20261218-poster.jpg  2026.12.18 야누스 특별 공연 포스터 (원본 1440×1800 → 1080×1350 최적화)
    eumsound-20261206.jpg  #studio 녹음 현장 사진 (2048×1154 → 1200×676, q86)
    hoimang-preview.mp3  〈희망태평가〉 미리듣기 30초 (5번 테이크 80~110초, 페이드 인·아웃, 192k)
    archive-*.jpg   #archive(지난 주요 무대) 13개 카드 이미지 — 4:3 카드 프레임
    favicon.svg
  member/
    index.html      회원 공간 (팬·소속 뮤지션 가입/로그인, 단장님 관리자 탭)
    member.css      회원 포털 스타일 (홈페이지 토큰 재사용)
    member.js       Firebase Auth + Cloud Firestore (Spark 무료 플랜) 연동
  card/             디지털 명함 (단독 1페이지, index.html)
  cards/            아티스트 명함 (구 KN Sound Cards) — 내 명함 · 명함첩 · 1:1 메시지
    index.html      아티스트 명함 앱 (내 명함 만들기·관리, 명함첩, 1:1 메시지·파일 전송)
    cards.css       앱 스타일 (프리셋 테마 3종 + 직접 디자인 색상·폰트·로고, 내 명함 이미지 모드, 명함첩, 저장 선택 시트)
    cards.js        Firebase Auth + Cloud Firestore 연동 (public_cards · card_threads) · 명함첩 localStorage
    manifest.webmanifest  PWA 매니페스트 (앱 이름 · standalone · 테마/배경색 · 아이콘)
    sw.js           최소 서비스워커 (같은 출처 GET · /cards/ 범위만 네트워크 우선 캐시)
    icons/          앱 아이콘 icon-192.png · icon-512.png · apple-touch-icon.png (180×180)
```

## 회원 공간 (Firebase)

- Firebase 프로젝트 `kn-sound-web` (Spark 무료 플랜, 리전 asia-northeast3 서울).
- Authentication: 이메일/비밀번호 + Google 로그인. 승인된 도메인에 `narmgyun.github.io` 추가됨.
- Firestore 컬렉션: `users`(uid별 프로필, role: fan / musician_pending / musician / admin),
  `thoughts`(space: fan 공개 읽기 / musician 승인 뮤지션·관리자만), `fan_notices`, `musician_resources`, `attendance`.
- 뮤지션 프로필: 프로필 사진은 클라이언트에서 최대 400×400px·100KB 이하 JPEG로 줄여 `users/{uid}.photo`에 data URL로 저장(별도 Storage 불필요),
  소속 팀은 `서울재즈빅밴드`·`서울재즈옥텟`·`서울청소년빅밴드`·`서울브라스유닛`·`코튼클럽 댄스밴드`·`애체 재즈 스트링퀄텟` 6개 중 1~2개를 `teams` 배열로 저장(`team` 문자열은 쉼표 구분으로 호환 유지),
  연주 프로필은 `bio`(최대 1200자). 가입 화면·Google 온보딩·내 프로필·관리자 승인 목록 모두 같은 형식을 쓴다.
- 관리자: `narmgyun@gmail.com`. Firebase Auth에 이메일/비밀번호 계정이 등록되어 있어 Google 로그인(팝업 허용 필요) 또는
  로그인 화면의 「비밀번호를 잊으셨나요?」로 비밀번호를 설정한 뒤 이메일 로그인할 수 있다.
  관리자 탭에서 뮤지션 승인·거절, 팬 공지 등록, 뮤지션 일정·콜타임·악보 링크 등록(기본 일정 3개 시드 버튼 포함), 생각 게시판 관리, 방문자 통계 확인.
- 참고: GitHub Pages(`narmgyun.github.io`)는 Firebase `authDomain`(firebaseapp.com)과 도메인이 달라
  `signInWithRedirect`가 최신 브라우저의 3rd-party storage 차단으로 동작하지 않는다(공식 문서 redirect-best-practices).
  그래서 Google 로그인은 `signInWithPopup`을 먼저 쓰고 팝업이 차단된 경우에만 redirect로 넘어가다.
- 보안 규칙 원본: `work/kn-sound-web/firestore.rules` (콘솔 Firestore 규칙 탭에 게시된 내용과 동일).
- Firebase 웹 설정값(`firebaseConfig`)은 `member/member.js` 안에 있으며 클라이언트 공개용 값이다.

## 방문자 통계 (Firebase Firestore, 무료)

- `stats.js`를 홈페이지(`/`), 웹 명함(`/card/`), 회원 공간(`/member/`)이 함께 불러온다. 페이지 주소(`/card/`, `/member/`, 그 외는 홈)로 페이지를 구분하며, `<html data-kn-page="home|card|member">`로 덮어쓸 수도 있다.
- Firebase SDK 없이 Firestore REST(`documents:commit`)만 가볍게 호출하고, 실패해도 페이지 동작에 영향이 없도록 모두 `try/catch`로 감싸 두었다. 로컬(`localhost`·`127.0.0.1`)이나 `file:`로 연 개발용 사본은 기록하지 않는다.
- 컬렉션 `site_stats/{YYYY-MM-DD}` (한국 시간 날짜). 필드는 정수 카운터 8개뿐이다:
  `unique`(그날 그 브라우저의 첫 방문 1회) · `views`(페이지가 열린 횟수) ·
  `home_unique`·`home_views` · `card_unique`·`card_views` · `member_unique`·`member_views`.
- 브라우저 `localStorage`의 `kn_stats_v1:unique:{날짜}`·`kn_stats_v1:page:{페이지}:{날짜}` 표시로 같은 날 여러 번 새로고침해도 고유 방문(`unique`)은 한 번만 올라간다. 페이지 조회(`views`)는 페이지가 열릴 때마다 1씩 올라간다.
- 보안 규칙(`site_stats`): 읽기는 관리자(`narmgyun@gmail.com`)만. 쓰기는 누구나 가능하되 날짜 형식인 문서 id, 허용된 8개 정수 필드만, 한 번의 쓰기에서 필드마다 `+1` 또는 `+0`만 허용한다(음수·문자열·임의 값·delete 차단).
- 관리자 화면(`/member/` → 「방문자 통계」 탭): 오늘 방문자 · 최근 7일 방문자 · 누적 방문자, 페이지별(홈페이지/웹 명함/회원 공간) 오늘·7일·누적, 최근 14일 일별 표, 새로고침 버튼.

## 아티스트 명함 (`/cards/`, Firebase)

- 주소: `https://narmgyun.github.io/kn-sound/cards/` · 샘플 명함 `?id=sample` · 내 명함 `?id=<내 계정 ID 또는 주소 별칭>`
- 앱 이름: **아티스트 명함**(KN Sound) — 2026-12-25 `KN Sound Cards`에서 변경. `<title>`·OG·헤더 브랜드·랜딩·푸터 모두 `아티스트 명함`.
- 회원 공간과 같은 Firebase 프로젝트(`kn-sound-web`)의 Auth(이메일/비밀번호 + Google)를 쓰고, 명함과 메시지는 Firestore에 저장한다(Spark 무료, Storage 미사용).
- **편집 흐름 — 명함 도안 → 명함 수정** (2027-01-01): 대시보드 버튼이 `명함 도안` → `명함 수정` 순서(각각 편집 모드의 `#edSecDesign`·`#edSecBasic`으로 바로 이동)이고, 편집 화면 섹션도 `명함 도안`(모드 선택·테마·색상·폰트·로고) → `기본 정보`(이름·직함·연락처·소개) → CV·포트폴리오 → 주소 별칭 순서다.
- **내 명함 만들기·관리**: 이름(국문/영문)·직함·파트/악기·소속·전화·이메일·한 줄 소개, 약력·포트폴리오 요약(줄 단위 목록), 외부 링크(최대 12개), 소용량 PDF 직접 첨부(500KB 이하 → data URL), 주소 별칭(영문 소문자·숫자·하이픈 3~30자, 선택).
  - **도안 — 직접 디자인(모드 B)**: 프리셋 테마 3종(버건디 & 금박 · 잉크 블랙 & 브라스 · 아이보리 & 잉크) + 배경색/글자색/강조색 직접 선택(`input[type=color]` + 추천 색 조합 6종) + 폰트 5종(Cormorant Garamond + Pretendard · Pretendard · Hahmlet · Noto Serif KR · Gowun Batang, Google Fonts 로드) + 로고 업로드(PNG·JPG·WebP·SVG → 캔버스로 320px 이하·data URL ≤70,000자 자동 압축, 삭제 버튼).
  - **도안 — 내 명함 이미지(모드 A)**: 앞면(필수)·뒷면(선택) 이미지를 불러와 HTML 명함 영역을 대체. 캔버스로 긴 변 960px·JPEG 자동 압축(data URL ≤190,000자). 둘 다 있으면 명함 안의 앞면/뒷면 탭으로 전환. 연락 버튼·공개 자료·약력·메시지 버튼은 아래에 그대로 유지.
  - 편집 화면 오른쪽(모바일은 위)에 **실시간 미리보기** — 모드·이미지·색상·폰트·로고·텍스트를 바꿀 때마다 즉시 반영.
  - 저장 필드(신규, 규칙 검증): `cardMode`('design'|'image'), `cardImageFront`·`cardImageBack`({name,size,data}), `customBg`·`customText`·`customAccent`(#rrggbb), `fontPreset`('elegant'|'modern'|'hahmlet'|'noto'|'gowun'), `logoImage`({name,size,data}). 문서 1MiB 한도 안에서 앞·뒷면 합계가 크면 저장 시 자동 재압축.
  - 컬렉션 `public_cards/{uid}`: 누구나 읽기 가능(공개 명함), 쓰기·삭제는 본인 계정(`request.auth.uid == uid`)만(관리자 삭제 예외).
  - 내 명함 화면(「명함 보내기」 패널): 공개 주소 복사, 받는 분 전화번호/이메일 입력 → **보낼 문구 직접 편집**(명함 링크 자동 포함, 문구 초기화) → `문자 앱으로 보내기`(iOS `sms:<번호>&body=`, Android 등 `sms:<번호>?body=` 자동 구분) · `메일로 보내기` · `공유 시트`(`navigator.share`) · `링크 복사` · `연락처 저장(.vcf)` · `QR 코드` · `1:1 메시지함` 바로가기. 웹에서 자동 백그라운드 문자 발송은 유료 문자 API 연동이 필요한 추후 옵션임을 안내.
- **명함첩 (No. 1 내 명함 · No. 2~ 받은 명함)** — localStorage(`artistcard_book_v1:meta`의 `nextNo`, `artistcard_book_v1:item:<번호>` 항목별 키), 로그인 없이 동작.
  - 명함 링크(`?id=…`)를 처음 연 방문자에게 하단 선택 카드(세션 `artistcard_ask_v1:<id>`로 세션 내 1회): 「내 명함첩에 저장 · No. N」 / 「연락처에 추가 (.vcf)」 / 「명함만 보기」. 저장 후에는 「저장됨 · No. N」으로 표시.
  - 번호는 `No. 1` = 내 명함(로그인한 본인 명함, 없으면 안내), 받은 명함은 2부터 단조 증가(`nextNo`) — 삭제해도 번호를 재사용하지 않음. 같은 명함(`cardId` 또는 이름+전화/이메일)은 새 번호를 만들지 않고 기존 번호를 갱신.
  - 「명함첩」 화면(로그아웃 상태에서는 헤더·공개 명함 상단의 `명함첩` 버튼, 로그인 후에는 대시보드 탭): 번호·이름·소속/직함·연락처 목록, 이름·번호·소속 검색, 탭해서 명함 열기, `.vcf` 저장, 2단계 확인 삭제.
  - 로그인 사용자의 명함첩에는 클라우드 동기화 없이 기기 localStorage에만 저장된다.
- **요금제 (무료 · 개인 프로 · 커플·듀오·단체)** — 2026-12-25 추가, 2027-01-01 달러($) 요금 구조로 개편. 랜딩(요금 안내 섹션)·헤더 `요금제` 버튼·대시보드 `요금제` 탭·편집기 상단 플랜 줄에서 확인.
  - 무료(Free) **$0**: 기본 테마 3종(버건디·잉크·아이보리) · 명함첩 최대 20명(No.1~20) · 외부 링크 3개 · 공개 명함 하단 `Powered by 아티스트 명함`.
  - 개인 프로(Personal Pro) **월 $3 / 연 $30**(2개월분 무료): 내 명함 이미지(앞·뒤) · 커스텀 색상·폰트·로고 · 명함첩 무제한(No.1~1,000+) · 링크 12개 + PDF 첨부 · `Powered by` 제거.
  - 커플·듀오·단체(2인 이상 · 동일 디자인 **50% 할인**) **1인당 월 $1.50 / 연 $15**: 2인 합계 월 $3 / 연 $30(1+1 효과), 10인 팀 월 $15 / 연 $150. 조건은 동일 디자인 적용 · 대표자 1인 일괄 결제. 표시 금액은 미국 달러(USD) 기준이며 원화 약 3,900원대(2인 이상 1인당 약 1,950원대) 수준, 환율에 따라 변동.
  - `개인 프로 신청하기` / `커플·듀오·단체 신청하기` → 플랜 종류·인원수(2~100, 단체만)·결제 주기(월간/연간) 선택 모달에서 합계를 자동 계산 → 이름·이메일·명함 ID 입력 → `mailto:narmgyun@naver.com` 자동 작성 링크(`메일로 신청하기`) + `신청 정보 복사` 버튼. 개인 계좌번호는 웹에 노출하지 않고, “초기 베타 기간으로 PG 결제 대신 신청 후 입금 안내를 개별 메일로 드리며, 입금 확인 뒤 관리자 승인으로 프로 기능이 즉시 활성화됩니다.” 안내를 표시한다.
  - 플랜 판정(`planForUser()`): `ADMIN_EMAILS`(`narmgyun@gmail.com` — 관리자) · `PRO_APPROVED_EMAILS`/`PRO_APPROVED_UIDS`(승인 계정 상수) → `public_cards/{uid}.plan === "pro"`(있으면 인식) → 기본 `free`. **보안 규칙 변경 없음**(`public_cards` `hasOnly`에 `plan`이 없어 클라이언트는 `plan`을 쓰지 않고 읽기만 한다). 결제 확인 후 승인할 이메일을 `PRO_APPROVED_EMAILS`에 추가해 배포하면 즉시 프로가 된다(추후 `user_plans/{uid}` 컬렉션으로 확장 가능). 샘플 명함(`?id=sample`)은 항상 프로.
  - 무료 제한: 편집기에서 프로 전용 항목(PRO 배지)은 미리보기로 체험할 수 있고 저장 시 차단(기본 테마 3종·링크 3개·PDF 미첨부만 저장). 명함첩 No.21 이상은 저장 시 프로 안내 표시.
  - 공개 명함 하단 `Powered by 아티스트 명함`: 샘플·관리자·프로 기능을 쓰는 카드(이미지 모드·커스텀 색·폰트·로고·PDF·링크 4개 이상)에는 표시하지 않는다(공개 문서에 `plan` 필드를 쓸 수 없어 카드 내용으로 판별).
- **1:1 메시지·파일**: 공개 명함 하단 「메시지 · 파일 보내기」 → 로그인 후 명함 주인과 대화방 `card_threads/{threadId}`(threadId = 두 uid 정렬 결합)를 열고 실시간(`onSnapshot`) 채팅.
  - 메시지 `card_threads/{threadId}/messages/{msgId}`: `senderUid`·`senderName`·`text`(≤2000자, URL 자동 링크)·선택 `attachment`(`kind: image|file`, `name`, `size`, `mime`, `data` data URL ≤750,000자)·`createdMs`·`createdAt`.
  - 이미지: `<input type=file accept=image/*>` → 캔버스로 긴 변 최대 900px·150KB 이하 JPEG 자동 압축.
  - 문서/PDF: `.pdf,.txt,.doc,.docx,.musicxml,.xml,.mid` → 500KB 이하만 data URL 저장(말풍선에서 파일명·크기·원클릭 다운로드), 500KB 초과 시 클라우드 링크 안내.
  - 명함 주인 「메시지함」 탭: `ownerUid == me`·`visitorUid == me` 두 쿼리(복합 색인 불필요)를 합쳐 최신순 표시, 안 읽음 점(`lastSender != me && readAt[me] < updatedMs`), 대화 열면 `readAt.{uid}` 갱신.
- **보안 규칙**(`work/kn-sound-web/firestore.rules`): `public_cards` 읽기 공개·쓰기 본인만(필드 길이·테마·링크 수·PDF 크기 검증), `card_threads`·`messages`는 `participants`(2명) 참여자만 읽기/생성(메시지 `senderUid == request.auth.uid`, 텍스트 ≤2000자·첨부 data URL ≤750,000자, 수정 불가·본인 메시지만 삭제). 메시지 읽기·쓰기는 부모 대화방 `get()` 으로 참여 여부 확인.
- **공개 자료 PDF 인앱 뷰어** — 2027-01-01 추가. `공개 자료`의 PDF 링크(`.pdf`로 끝나는 URL·첨부 PDF)는 새 창 대신 현재 화면 위 오버레이(`#pdfViewer`, `<iframe>`)로 연다. 상단 고정 바에 `← 명함으로`·문서 제목·`새 창`·`다운로드`를 두고, `Esc`·바깥 클릭·`← 명함으로`·브라우저/안드로이드 뒤로가기(`history.pushState`/`popstate`)로 닫으면 보던 명함 위치 그대로 돌아온다. 외부 웹사이트 링크(인스타그램·유튜브 등)는 기존처럼 `target="_blank" rel="noopener noreferrer"`로 열고 목록에 `↗`(외부 링크)로 구분한다.
- **홈 화면 설치 (PWA)** — 2026-12-25 추가. `manifest.webmanifest`(`name`·`short_name` `아티스트 명함`, `start_url`/`scope` `./`, `display` `standalone`, `theme_color` `#4b1d28`, `background_color` `#faf6ef`) + `sw.js`(네트워크 우선, 같은 출처 GET 중 `/cards/` 범위만 캐시 — Firebase·CDN·폰트 요청은 가로채지 않음, `CACHE_NAME` `artistcard-pwa-20270101a`) + `icons/`(버건디 #4b1d28 바탕 금박 명함·`AN` 모노그램). 랜딩 히어로·대시보드 머리에 `앱으로 설치` 버튼(standalone 실행 중이면 숨김). Android/Chromium은 `beforeinstallprompt` → 버튼 클릭 시 원클릭 `prompt()`, iOS Safari는 2단계 그림 안내 모달(① 하단 공유 버튼 → ② 홈 화면에 추가 → 오른쪽 위 추가, 인앱 브라우저면 “오른쪽 아래 Safari로 열기 먼저 눌러 주세요” 안내), 그 외 브라우저는 주소창 설치 아이콘·즐겨찾기 안내. 홈 화면 앱(standalone) 로그인 화면에는 “홈 화면 앱에서는 아이폰 정책상 Google 로그인이 막힐 수 있어요…” 안내와 `Safari에서 열기`·`주소 복사` 버튼을 띄우고, Google 로그인 실패 시 “Google 로그인이 차단되었습니다. 이메일 로그인을 이용해 주세요.” 안내를 표시한다.
- 참고: 이 페이지는 방문자 통계(`stats.js`)를 싣지 않는다(`/cards/`가 홈 통계로 잡히지 않도록).

## 로컬에서 보기

```bash
python3 -m http.server 8000 --directory kn-sound-web
# 브라우저에서 http://localhost:8000
```

`index.html`을 더블클릭해도 되지만, 그 경우 폰트 CDN만 온라인에서 불러옵니다.

## 배포 — GitHub Pages (무료)

1. 새 저장소를 만들고 이 폴더의 파일을 그대로 올립니다(저장소 루트에 `index.html`).
2. Settings → Pages → Source: `Deploy from a branch`, Branch: `main` / `/ (root)`.
3. Custom domain에 `knsoundmusic.com` 입력 → `CNAME` 파일이 이미 있으므로 그대로 유지.
4. 도메인 DNS에서 아래를 설정합니다.
   - `A` 레코드 `@` → 185.199.108.153 / 185.199.109.153 / 185.199.110.153 / 185.199.111.153
   - `CNAME` 레코드 `www` → `<계정>.github.io`
5. Enforce HTTPS를 켭니다(인증서 발급까지 수십 분 걸릴 수 있음).

## 배포 — Cloudflare Pages (무료, 대안)

1. Cloudflare → Workers & Pages → Create → Pages → 저장소 연결.
2. Framework preset: `None`, Build command: 비움, Output directory: `/`.
3. Custom domains에서 `knsoundmusic.com`과 `www.knsoundmusic.com`을 연결.
4. 도메인을 Cloudflare로 이전하거나, 등록업체에서 Cloudflare 네임서버로 변경.

두 방법 모두 서버 비용은 0원이고, HTTPS 인증서는 무료로 자동 발급됩니다.

## 도메인 등록 메모 (2026-11-25 조사)

- `knsound.com`은 **이미 등록됨** — 2026-10-21 등록, 2027-10-21 만료,
  등록기관 Squarespace Domains, 등록자 기관명 "KN Sound"(브라질). 김남균 님과 무관한 보유자.
- `knsoundmusic.com`은 조회 시점 **등록 가능** 상태였습니다(연 $11.8~12.5 수준, 국내 등록대행사 기준 연 2.4만~2.8만 원).
  실제 등록은 사용자 확인 후 진행하며, 등록 후 네임서버를 위 호스팅에 연결합니다.

## 손볼 곳(도메인·내용이 바뀔 때)

- `index.html`: `<link rel="canonical">`, `og:url`, `og:image`, JSON-LD의 `url`/`logo`,
  Contact 섹션의 Website 값, 푸터의 `knsoundmusic.com`.
- 새 팀이나 음반을 추가할 때: `#artists`의 `article.artist` 한 블록과 `#works`의 `article.work`를 복사해 수정.
- 서울재즈빅밴드 멤버: `#artists` 첫 카드(`article.artist--feature`) 안 `.member-roster`의 `dl.roster-list`에서 파트별 이름을 바꿉니다. 파트(`dt`) 순서는 지휘·색소폰·트럼펫·트롬본·호른·리듬이고, `p.roster-title`의 기준 시점·인원수도 함께 고칩니다. 색소폰의 `span.roster-note`(2027년부터 박백합)처럼 교체 예정은 이름 아래 작은 줄로 표기합니다.
- 공연 소식: `#projects` 첫 블록 `article.concert`(id `concert`)가 다가오는 공연 카드입니다. 포스터·일시·장소·예약처·연주진을 이 블록에서 바꾸고, 지난 공연이 되면 이 블록을 지우거나 다음 공연으로 교체합니다. `<head>`의 `MusicEvent` JSON-LD도 같은 날짜·장소로 맞춰 주세요.
- 워크샵 소식: `#projects`의 `article.workshop`(id `workshop`)이 2027.02.02 리듬섹션 어레인징 워크샵 카드입니다(포스터·개요·구글폼 신청 버튼·현장 사진 3장, 타임테이블 없음). `<head>`의 `EducationEvent` JSON-LD도 함께 맞춥니다.
- 스튜디오 소식: `#studio`의 `article.session` 한 블록이 가장 최근 녹음 현장입니다. 새 녹음이 생기면 사진(1200×676)과 미리듣기 MP3(`assets/`)를 올리고 이 블록의 날짜·제목·설명·음원 파일명을 바꿉니다. 오래된 녹음은 이 블록에서 내리고, 필요하면 `#archive` 위쪽에 따로 남깁니다.
- Coming Soon 카드 3개(`#projects`의 `.coming-grid`)는 실제 프로젝트가 열리면 소개 카드로 교체.
- 청소년 빅밴드 모집 현황: `#youth-audition`의 `div.audition-progress`가 지원 인원 현황입니다. 위 `p.progress-label`의 기준 날짜와 `p.progress-sum`의 총원(9명), `ul.progress-grid`의 파트별 `li.progress-cell`(파트명·`span.progress-tag` 상태·`p.progress-count` 인원·`p.progress-note` 정원/비고)을 함께 고칩니다. 마감된 파트는 `progress-cell--closed`와 `progress-tag--closed` 클래스로 흐리게 표시하고, 파트가 늘면 `li`를 복사합니다. 지원자 개인정보(이름·학교·연락처)는 올리지 않고 인원수만 적습니다.
- 지난 무대: `#archive`의 `ol.stage-grid`에 `li.stage` 블록(사진 → 날짜 → 제목 → 장소·게스트 → 설명 → 링크)을 복사해 추가합니다. 카드 사진은 모두 1080×810(4:3)이고, 세로로 긴 포스터·단체사진은 `#131315` 바탕 위에 사진을 앉혀 같은 4:3으로 저장합니다(웹에서는 프레임과 같은 색이라 여백이 보이지 않습니다). 2019년 이전 무대는 아래 `ol.past-list` 연표에 한 줄씩 추가합니다.

## 이미지 교체

`assets/hero-stage.jpg`, `assets/brass-detail.jpg`는 생성 이미지입니다.
실제 공연 사진으로 바꿀 경우 같은 파일명으로 덮어쓰면 코드 수정 없이 반영됩니다.
(가로 1600px 이상, 파일 300KB 이하 권장)
