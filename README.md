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
    janus-20270115-poster.jpg  2027.01.15 야누스 특별 공연(게스트 이정선) 포스터 (원본 1440×1800 → 1080×1350 최적화)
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
  cards/
    index.html      웹 명함 카드 앱 (내 명함 만들기·관리, 1:1 메시지·파일 전송)
    cards.css       카드 앱 스타일 (명함 테마 3종: 버건디 & 금박 · 잉크 블랙 & 브라스 · 아이보리 & 잉크)
    cards.js        Firebase Auth + Cloud Firestore 연동 (public_cards · card_threads)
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

## 웹 명함 카드 앱 (`/cards/`, Firebase)

- 주소: `https://narmgyun.github.io/kn-sound/cards/` · 샘플 명함 `?id=sample` · 내 명함 `?id=<내 계정 ID 또는 주소 별칭>`
- 회원 공간과 같은 Firebase 프로젝트(`kn-sound-web`)의 Auth(이메일/비밀번호 + Google)를 쓰고, 명함과 메시지는 Firestore에 저장한다(Spark 무료, Storage 미사용).
- **내 명함 만들기·관리**: 이름(국문/영문)·직함·파트/악기·소속·전화·이메일·한 줄 소개, 테마 3종 선택, 약력·포트폴리오 요약(줄 단위 목록), 외부 링크(최대 12개), 소용량 PDF 직접 첨부(500KB 이하 → data URL), 주소 별칭(영문 소문자·숫자·하이픈 3~30자, 선택).
  - 컬렉션 `public_cards/{uid}`: 누구나 읽기 가능(공개 명함), 쓰기·삭제는 본인 계정(`request.auth.uid == uid`)만(관리자 삭제 예외).
  - 내 명함 화면: 공개 주소 복사, 전화번호/이메일 입력 → 문자(`sms:`)·메일(`mailto:`)·공유(`navigator.share`, 미지원 시 문구+링크 복사) 원클릭 발송, 연락처(.vcf) 다운로드, QR 코드(qrcode-generator CDN).
- **1:1 메시지·파일**: 공개 명함 하단 「메시지 · 파일 보내기」 → 로그인 후 명함 주인과 대화방 `card_threads/{threadId}`(threadId = 두 uid 정렬 결합)를 열고 실시간(`onSnapshot`) 채팅.
  - 메시지 `card_threads/{threadId}/messages/{msgId}`: `senderUid`·`senderName`·`text`(≤2000자, URL 자동 링크)·선택 `attachment`(`kind: image|file`, `name`, `size`, `mime`, `data` data URL ≤750,000자)·`createdMs`·`createdAt`.
  - 이미지: `<input type=file accept=image/*>` → 캔버스로 긴 변 최대 900px·150KB 이하 JPEG 자동 압축.
  - 문서/PDF: `.pdf,.txt,.doc,.docx,.musicxml,.xml,.mid` → 500KB 이하만 data URL 저장(말풍선에서 파일명·크기·원클릭 다운로드), 500KB 초과 시 클라우드 링크 안내.
  - 명함 주인 「메시지함」 탭: `ownerUid == me`·`visitorUid == me` 두 쿼리(복합 색인 불필요)를 합쳐 최신순 표시, 안 읽음 점(`lastSender != me && readAt[me] < updatedMs`), 대화 열면 `readAt.{uid}` 갱신.
- **보안 규칙**(`work/kn-sound-web/firestore.rules`): `public_cards` 읽기 공개·쓰기 본인만(필드 길이·테마·링크 수·PDF 크기 검증), `card_threads`·`messages`는 `participants`(2명) 참여자만 읽기/생성(메시지 `senderUid == request.auth.uid`, 텍스트 ≤2000자·첨부 data URL ≤750,000자, 수정 불가·본인 메시지만 삭제). 메시지 읽기·쓰기는 부모 대화방 `get()` 으로 참여 여부 확인.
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
