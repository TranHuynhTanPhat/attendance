# Attendance Web — Hướng dẫn cho Claude Code

Frontend của **AttendX** (Angular 21 standalone + signals + zoneless + SSR + Tailwind 4). Hai khu vực:

1. **Học sinh (khu chính, làm lại 2026-09):** web học tiếng Trung theo HSK 3.0 — lộ trình, bài học (từ vựng / ngữ pháp / hội thoại / luyện viết / bài tập / luyện phát âm), ôn tập SRS, thi thử, thống kê, học offline. **Chưa có backend**: nội dung là JSON tĩnh, tiến độ ở `localStorage`, bài đã tải ở IndexedDB — xem § "Kiến trúc học tập" và § "Bàn giao backend".
2. **Lớp học & quản trị (giữ nguyên):** điểm danh, lịch học, tài liệu, bảng điểm, đề kiểm tra và các màn `admin/*` — nối API thật (`../api`, NestJS + PostgreSQL, tài liệu ở `../api/.claude/CLAUDE.md`). Với học sinh chúng nằm ở nhóm nav "Lớp học của tôi".

Workspace `attendance-web` trong monorepo Turborepo — xem `../../.claude/CLAUDE.md`. Kế hoạch + nhật ký triển khai đầy đủ của đợt làm lại (quyết định, lỗi đã gặp, việc chưa kiểm chứng): `~/.claude/plans/y-l-y-u-c-u-quizzical-frog.md` (file cá nhân, không nằm trong repo).

> **Yêu cầu Node ≥ 20.19 hoặc ≥ 22.12.** `node` mặc định trên máy có thể là v18 → Angular CLI từ chối chạy. Chọn phiên bản trước khi build: `nvm use 20.19.5`.

## Lệnh thường dùng

Package manager là **bun**. Chạy từ `apps/web`:

```bash
bun run dev             # ng serve → http://localhost:4200 (cần API local :3000 để đăng nhập; service worker KHÔNG chạy ở dev)
bun run build           # ng build (production, có SSR + tạo ngsw.json)
bun run test            # vitest + jsdom, chạy một lần (≈ 350 test / 38 file)
bun run test:watch
bun run lint            # eslint "src/**/*.ts" --fix — SỬA FILE THẬT (định dạng); chỉ quét .ts
bun run format          # prettier --write src/**/*.{ts,html,css}
bun run content:strokes # chép dữ liệu nét chữ cho ĐÚNG các chữ dùng trong nội dung → public/content/strokes/
bun run serve:ssr:attendance-web
```

Hoặc từ gốc monorepo: `bun run dev:web`, `bunx turbo run build --filter=attendance-web`.

## Nền tảng kỹ thuật

| Hạng mục | Lựa chọn |
|---|---|
| Angular | 21.2 — **standalone**, không NgModule |
| Change detection | **Zoneless** — không `zone.js`. Mọi state là `signal()`/`computed()`. Callback ngoài Angular (audio, rAF, MediaRecorder…) phải `signal.set` |
| Forms | Signal Forms (`@angular/forms/signals`, **experimental**) chỉ ở màn Login; các màn khác bind tay `[value]` + `(input)` |
| HTTP | `provideHttpClient(withInterceptors([jwtInterceptor, offlineContentInterceptor]), withFetch())` |
| Routing | `provideRouter` + lazy `loadComponent`; `canceledNavigationResolution: 'computed'` |
| SSR | `@angular/ssr` + Express 5, `outputMode: "server"`. **Prod (Vercel) thực chất là CSR**: `vercel.json` rewrite mọi path → `/index.csr.html`; `app.routes.server.ts` chỉ prerender `login`/`register`, còn lại `RenderMode.Client` |
| CSS | Tailwind 4 (`@theme inline` map CSS var → utility ngữ nghĩa); không có `tailwind.config.js` |
| Icon | `@lucide/angular`: `<svg lucideCalendar [size]="18"></svg>` hoặc `[lucideIcon]="icon"` |
| i18n | Từ điển typed tự viết (vi mặc định + en) — xem § i18n. `LOCALE_ID='vi'` cố định cho `DatePipe` |
| Kéo-thả / a11y | `@angular/cdk` (`drag-drop`, `a11y`) |
| Nét chữ | `hanzi-writer` (nạp lười) + dữ liệu nét tự host |
| Offline | `@angular/service-worker` (**chỉ prod**) + IndexedDB |
| Test | vitest + jsdom qua `@angular/build:unit-test` |
| Lint | **ESLint có** (`eslint.config.mjs`: typescript-eslint + angular-eslint + prettier) + Prettier (`printWidth: 100`, `singleQuote`). Script `lint` chỉ quét `*.ts`; muốn kiểm cả template a11y chạy `npx eslint src/app` |
| TS | `strict`, `strictTemplates`, `noPropertyAccessFromIndexSignature` |
| Ngân sách bundle | initial cảnh báo 500 kB / lỗi 1 MB (hiện ≈ 398 kB); CSS component 4 kB / 8 kB |

## Cấu trúc thư mục

```
src/
├── index.html            # script inline đặt data-theme/data-hanzi/lang TRƯỚC paint (đọc learn:v1:device); manifest, theme-color
├── styles.css + styles/{tokens,hanzi,motion,legacy-dark}.css
├── environments/         # environment.development.ts trỏ API local — đang sửa dở, KHÔNG commit/đụng
└── app/
    ├── app.config.ts · app.routes.ts · app.routes.server.ts
    ├── core/
    │   ├── auth/         # AuthService, authGuard, adminGuard, onboardingGuard, pendingChangesGuard
    │   ├── http/         # jwt.interceptor (chỉ gắn token + xử lý 401 cho URL bắt đầu bằng environment.apiUrl), api.service
    │   ├── layout/       # main-layout (sidebar/tab bar/drawer/panel), focus-layout, focus-chrome, nav.config, progress-panel, connectivity-banner
    │   ├── storage/      # local-store, user-scoped-store
    │   ├── settings/     # device-prefs.store (theme/hanziSize/lang), learner-settings.store
    │   ├── i18n/         # dict.vi.ts (nguồn của I18nKey), dict.en.ts, i18n.service
    │   ├── content/      # content.service (abstract), static-content.service, validator, lint, version
    │   ├── audio/        # audio.service, audio-source (resolver), tts.util
    │   ├── learning/     # progress.store, srs/ (SM-2), grading, mock-test, badges, streak, stats, backup.service, lesson-routes…
    │   ├── speech/       # pitch (YIN), tone (đường chuẩn/biến điệu/chấm), waveform, recorder.service
    │   ├── offline/      # offline-store (IndexedDB), download-manager, asset-refs, offline-content.interceptor, online.service, network-errors
    │   ├── models/       # models cũ (user, class, exam…) + models/learning/* (hsk, content, exercise, mock-test)
    │   ├── services/     # gọi API cho khu lớp học (attendance, points, schedules, documents, classes, exams, users)
    │   └── utils/        # date, clock (token CLOCK), pinyin, chart, format-bytes, http-error, jwt
    ├── shared/ui/        # button, card, badge, hsk-badge, stat-tile, progress-bar, segmented, toggle-chip, modal, confirm-dialog,
    │                     # state-block, pagination, charts/{line,bar}, learning/{tone-pinyin,hanzi-text,audio-button,role-chip,stroke-animation,badge-strip}, offline/download-button
    └── features/
        ├── home · stats · settings · onboarding · review · mock-test            # học sinh
        ├── learn/{learning-path,lesson-overview,vocabulary,grammar,dialogue,shared}
        ├── practice · writing · pronunciation
        ├── auth/* · attendance/* · points · schedules · documents · exams/*      # khu lớp học (giữ nguyên)
        └── admin/*                                                                # 7 màn quản trị (adminGuard)
public/content/           # index.json, hsk1/{words,l01..l03}.json, mock/*.json, strokes/<hex>.json (+ ARPHICPL.TXT)
public/{manifest.webmanifest,icons/}      # biểu tượng 汉 chỉ là PLACEHOLDER
ngsw-config.json · scripts/copy-hanzi-data.mjs
```

## Bảng route (đối chiếu `app.routes.ts` khi nghi ngờ)

Hai nhóm anh em không path dưới `''` (đều qua `authGuard`); router tự backtrack giữa chúng. `''` → redirect `home`; `**` → `''`.

| Khung | Path | Ghi chú |
|---|---|---|
| public | `login` · `register` · `forgot-password` · `reset-password` | |
| MainLayout | `home` (`data.panel`, `onboardingGuard`) · `stats` · `mock-tests` · `settings` · `review` | panel tiến độ bên phải ở ≥ xl là opt-in qua `data.panel` |
| MainLayout | `learn` · `learn/:lessonId` · `learn/:lessonId/{vocabulary,grammar,dialogue}` | |
| MainLayout | `attendance/{check-in,history}` · `points` · `schedules` · `documents` · `exams` · `exams/:id` · `account/change-password` | màn cũ, nhóm nav "Lớp học của tôi" |
| MainLayout | `admin/{schedules,documents,topics,grading,classes,attendance-roster/:scheduleId,exams}` | `adminGuard` |
| FocusLayout | `onboarding` · `review/session` · `mock-tests/:id/take` (`pendingChangesGuard`) · `mock-tests/:id/result` | |
| FocusLayout | `learn/:lessonId/{practice,writing,pronounce}` | |

Thêm màn mới: `features/<nhóm>/<màn>/`, lazy `loadComponent`, đặt trong `children` của đúng nhóm layout.

## Kiến trúc học tập

**Layout & nav.** `nav.config.ts` là nguồn dữ liệu duy nhất cho sidebar (desktop), bottom tab bar (mobile: 4 tab học + Menu) và drawer. `FocusLayout` là khung tối giản cho phiên tập trung; màn con điều khiển khung qua `FocusChrome` (`title/progress/trailing/trailingTone/closeTo/closable`, tự `reset()` mỗi lần đổi route). Hai màn không được cùng ghi một trường của `FocusChrome` (đã có lỗi số câu bị đồng hồ đè). Onboarding chỉ ép với `student`, có nút Bỏ qua.

**Design tokens & dark mode.** Token ở `styles/tokens.css`, dùng qua utility ngữ nghĩa: `bg-surface|surface-muted|page`, `text-fg|fg-muted|fg-subtle`, `border-line`, `bg-brand|brand-soft` `text-brand-text`, `text-ok|warn|danger|info` (+ `-soft`/`-line`), `text-tone-1..5` (màu thanh điệu, cố ý tránh đỏ/xanh lá thuần), `bg-role-*` (vai trò ngữ pháp, luôn kèm nhãn chữ), `bg-band-1..9` (HSK, luôn kèm số), `fill/stroke/bg-chart-1`. Dark = `[data-theme=dark]`. **Màn cũ** dark bằng `legacy-dark.css` (đảo bảng slate/… ; `blue-100` cố ý KHÔNG đảo; `bg-white` đã đổi thành `bg-surface`) — chỉ ~90% đúng, xoá file khi màn cũ được viết lại. Chữ Hán: luôn `<app-hanzi>` (gắn `lang="zh-Hans"` để không bị chọn nhầm glyph Nhật/Hàn) + `hanzi-sm…2xl` nhân `--hanzi-scale`. Keyframes để ở `styles/motion.css` (không tốn ngân sách CSS component). `--chart-1` được `validate_palette.js` (skill dataviz) kiểm cho cả hai theme — `#60a5fa` ở dark từng KHÔNG đạt.

**i18n.** `dict.vi.ts` là nguồn của `I18nKey`; `dict.en.ts: Record<I18nKey,string>` nên thiếu key là lỗi compile. Dùng `i18n.t('key', { tham_số })` (tham số dạng `{n}`) và `i18n.loc(localized)` cho nội dung `Localized`. Tên sản phẩm chỉ ở key `app.name` ("AttendX" là placeholder). Chỉ màn học mới + shell được dịch; khu lớp học/admin vẫn tiếng Việt cứng.

**Lưu trữ.** Mọi truy cập `localStorage` đi qua `core/storage/local-store.ts` (SSR-safe, envelope `{v,d}`, chịu JSON hỏng/quota). Khoá: `learn:v1:device` (theme/hanziSize/lang — áp cả ở trang login) và `learn:v1:u:{uid}:{settings|progress|srs|mocksession}` qua `UserScopedStore<T>` (tự nạp lại khi `AuthService.currentUser` đổi; **`withDefaults` gộp nông** nên thêm trường top-level mới vẫn tương thích dữ liệu/bản sao lưu cũ). `LearnerBackupService` xuất/nhập JSON (`format: attendx-learning-backup`) — lưới an toàn duy nhất vì dữ liệu chỉ nằm trên thiết bị. `LearnerSettings.offlineScope` hiện **không có UI/logic dùng** (tồn tại từ Phase 0) — xoá hoặc dùng khi có nhu cầu.

**Nội dung.** `ContentService` (abstract) ← `StaticContentService` đọc JSON dưới `public/content`, mọi phản hồi qua validator (schema **và content-type**: rewrite của Vercel trả HTML 200 cho file không tồn tại). URL gắn `?v=CONTENT_VERSION`. Mô hình chia block (vocabulary/grammar/dialogue/writing/exercises) để CMS map 1-1. Thêm/sửa nội dung: sửa JSON → `bun run content:strokes` → **tăng `CONTENT_VERSION`** (`core/content/content.version.ts`; đó cũng là thứ khiến gói offline thành "có bản mới") → `bun run test` (spec `content.lint` đọc file thật, bắt lệch pinyin/id/đáp án/thiếu nét). Dữ liệu nét là **Arphic Public License** (kèm `ARPHICPL.TXT`, cần rà pháp lý trước khi phát hành). **Nội dung mẫu do AI soạn — cần giáo viên tiếng Trung rà soát** trước khi dùng với học sinh thật. Chuyển sang backend/CMS = thêm `HttpContentService` + đổi provider ở `app.config.ts`.

**Âm thanh.** `AudioService`: có `url` thì phát file (qua `AUDIO_SOURCE_RESOLVER` → blob URL nếu bản đã tải), không có thì TTS zh-CN của trình duyệt; trạng thái theo từng `key` (idle/loading/playing/error). Bài mẫu không có file âm thanh, chỉ TTS (iOS Safari/thiết bị thiếu giọng zh-CN thì nút loa bị khoá + gợi ý). **Tốc độ nghe** của câu hỏi nghe (luyện tập + thi thử dùng chung `ChoiceExercise`) chọn ngay tại câu, lưu theo tài khoản ở `LearnerSettings.listenSpeed` (0.6 / 0.75 / 0.9 / 1×, mặc định 1×; giá trị lạ hoặc hỏng tự rơi về 1×; cũng chỉnh được ở Cài đặt). `AudioButton` nhận `[speed]` → `AudioService.play({ speed })` đặt `utterance.rate` (TTS) hoặc `playbackRate` + `preservesPitch` (file). Đổi tốc độ khi đang phát → phát lại từ đầu ở mức mới (TTS không đổi giữa chừng); khi đang im thì KHÔNG tự phát (tránh bật tiếng bất ngờ giữa giờ thi). Nút "chậm" (🐢) có tốc độ riêng nên bỏ qua `speed`. Màn hội thoại có bộ chọn riêng 0.75/1/1.25× và không lưu.

**SRS / bài tập / thi thử.** SRS là hàm thuần kiểu Anki (SM-2 + learning steps) ở `core/learning/srs/`; **mọi thứ phụ thuộc `clock()` (số thẻ đến hạn, ngân sách thẻ mới) phải là phương thức, không phải `computed`** (đã có lỗi cache cũ qua nửa đêm). `gradeExercise` chấm chung cho luyện tập và thi thử; `ExercisePlayer` có `mode: 'practice'|'exam'`. Thi thử lưu `endsAt` (mốc kết thúc cố định) vào localStorage nên tiếp tục được sau reload, hết giờ tự nộp; thoát giữa chừng bị `pendingChangesGuard` + `beforeunload` chặn.

**Luyện phát âm (`core/speech`).** Chấm bằng phân tích cao độ ngay trên trình duyệt (Web Speech API chỉ trả transcript, không có cao độ): YIN → đường cong nửa cung → so với đường chuẩn từng thanh, có biến điệu 3+3→2+3, không chấm thanh nhẹ, thanh 3 chấp nhận "nửa thanh 3"; **cách đọc giống thanh khác hơn thì điểm bị chặn ≤ 40**. Chỉ từ 1–2 âm tiết. `RecorderService` **không `providedIn: 'root'`** — cấp ở `providers` của màn để micro/AudioContext nhả ngay khi rời màn; tắt echoCancellation/noiseSuppression/AGC. **Ngưỡng chưa hiệu chỉnh trên giọng người thật** và có nhãn "tham khảo" — không hứa thay giáo viên. Phát âm được ghi ở `ProgressStore.pronounced`, **không** vào `blocksDone` (nhiều nơi so `doneCount` với số block của bài → sẽ ra "6/5 phần").

**Offline / PWA.** Hai lớp độc lập: (1) **service worker chỉ lo app shell** — `ngsw-config.json` trỏ `index: /index.csr.html`, prefetch chunk/CSS/manifest, cố ý KHÔNG đưa `content/**` vào; chỉ chạy ở bản production. (2) **Nội dung + âm thanh offline ở tầng ứng dụng**: `DownloadManager` tải theo BÀI (xếp hàng tuần tự vì các bài dùng chung `index.json`/từ vựng) vào `OfflineStore` (IndexedDB, lưu ArrayBuffer); bản kê `PackMeta` trong IndexedDB là nguồn sự thật (không phải cờ localStorage) và được đối chiếu file thật lúc khởi động; trạng thái `none/downloading/ready/outdated` (theo `CONTENT_VERSION`); `offlineContentInterceptor` đọc **mạng trước, mất mạng mới dùng bản đã tải**. **Mất mạng = `isNetworkDown(status)` (status `0` HOẶC `504`)**: khi service worker chạy, ngsw trả 504 "Gateway Timeout" giả thay cho lỗi mạng ở request không thuộc nhóm cache — chỉ kiểm `status === 0` sẽ hỏng ngay với SW thật. Thi thử chưa hỗ trợ offline.

## Use case theo tác nhân (đối chiếu mã 2026-09-19)

| Tác nhân | Use case | Dữ liệu |
|---|---|---|
| Khách | đăng ký · đăng nhập · quên mật khẩu · đặt lại mật khẩu (từ liên kết email) | API |
| Người dùng đã đăng nhập (Học sinh / Quản trị viên) | đổi mật khẩu · đăng xuất (chỉ xoá phiên cục bộ — backend **không có** endpoint đăng xuất) | API / cục bộ |
| Học sinh — học tiếng Trung | onboarding lần đầu (có Bỏ qua; admin không bị ép) · trang chủ, thống kê, huy hiệu · lộ trình · học từ vựng/ngữ pháp/hội thoại · luyện viết · 4 dạng bài tập · luyện phát âm · ôn tập SRS · thi thử · cài đặt · xuất/nhập tiến độ · tải bài học để học offline | **cục bộ** (JSON tĩnh + localStorage + IndexedDB) |
| Học sinh — lớp học | điểm danh buổi **online** (kèm nhập lý do khi trễ; mở link lớp) · lịch sử/thống kê điểm danh · lịch học · tài liệu · bảng điểm theo topic · danh sách đề → làm/nộp bài → xem kết quả | API |
| Quản trị viên | CRUD lớp + thêm/gỡ học sinh · CRUD lịch học (+ link online) · điểm danh thủ công theo buổi (roster) · xem điểm danh mọi học viên · CRUD tài liệu · CRUD topic · nhập/sửa/xoá điểm · tạo/xoá đề + thêm câu hỏi · xem bài nộp + chấm tự luận (backend tự ghi điểm vào bảng điểm theo topic) | API |

Ghi chú đã xác minh với mã: (1) `exams-admin` **chưa có nút sửa đề** dù `ExamsService.update()` có sẵn (chỉ tạo/xoá/thêm câu hỏi/chấm); (2) buổi **offline** không có nút tự điểm danh — quản trị viên điểm danh tay; (3) quản trị viên **không bị chặn** khỏi các màn học sinh (chỉ nhóm nav "Quản trị" là `adminOnly`), chỉ được bỏ qua onboarding; (4) use case "vắng mặt tự động" do cron backend làm, không có thao tác giao diện.

## Luồng xác thực

1. `Login.onSubmit()` → `AuthService.login()` → `POST {apiUrl}auth/login`.
2. Response `{ user, token }` → lưu `auth_token` + `auth_user` vào localStorage, set signal `currentUser`.
3. `jwtInterceptor` gắn `Authorization: Bearer` **chỉ cho URL bắt đầu bằng `environment.apiUrl`** (nội dung/CDN không bị lộ token) và gặp **401** (trừ request login) thì `logout()` về `/login`.
4. `authGuard` chặn route khi chưa có token/token hết hạn (`isJwtExpired` tự decode `exp`) → `/login?returnUrl=...`.
5. `AuthService` khôi phục phiên trong constructor; các store học tập theo dõi `currentUser` nên đổi tài khoản trên cùng thiết bị không lẫn dữ liệu (đăng xuất không xoá dữ liệu học).

SSR-safe: mọi lần chạm `localStorage`/`indexedDB`/`window` đều sau kiểm tra nền tảng; `authGuard` trả `true` trên server.

## Tích hợp với attendance-api (khu lớp học)

- `environment.apiUrl` gồm prefix `api/v1/` và **có `/` cuối**; `ApiService.url()` tự bỏ `/` đầu của path.
- Mặc định trỏ Vercel `https://attendance-api-mauve.vercel.app/api/v1/`; chạy backend local thì `environment.development.ts` → `http://localhost:3000/api/v1/`.
- Backend trả **entity thô** (không envelope). Lỗi `{ statusCode, message, error }`, `message` có thể là mảng → luôn dùng `apiErrorMessage()`.
- Backend bật `forbidNonWhitelisted` → **gửi thừa một field là 400**; request model phải khớp DTO tuyệt đối.
- `Attendance.schedule` là quan hệ FK thật (nested object; buổi bị xoá → `null`). `Schedule` có `class`, `mode: 'online'|'offline'`, `meetingLink?`. `POST /attendance/check-in` **không nhận `status`** (BE tự tính present/late; 400 kèm "lý do" khi trễ).

### Endpoint đang dùng

| Màn | Endpoint |
|---|---|
| Login / Register | `POST /auth/login`, `POST /auth/register` |
| Quên / đặt lại / đổi mật khẩu | `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password/:id` |
| Check-in | `GET /schedules`, `GET /attendance`, `POST /attendance/check-in` (chỉ buổi online) |
| Lịch sử | `GET /attendance/stats`, `GET /attendance`, `GET /schedules`, `GET /attendance/all` (admin) |
| Bảng điểm · Lịch học · Tài liệu | `GET /points`, `GET /schedules`, `GET /documents` |
| Lớp học (admin) | `GET/POST/PUT/DELETE /classes`, `POST /classes/:id/students`, `DELETE /classes/:id/students/:userId` |
| Roster (admin) | `GET /schedules/:id/roster`, `POST /attendance/manual`, `PUT /attendance/:id` |
| Đề kiểm tra (học sinh) | `GET /exams`, `GET /exams/:id`, `POST /exams/:id/submit` |
| Đề kiểm tra (admin) | `POST/PUT/DELETE /exams`, `POST /exams/:id/questions`, `GET /exams/:id/submissions[/:submissionId]`, `PUT /exams/:id/submissions/:submissionId/grade` |

Học sinh **không** gọi API nào cho phần học tiếng Trung (chưa có).

## Quy ước code

- Tên file chuẩn Angular 21 (`login.ts`/`login.html`, không `.component`); class trần (`Login`, `MainLayout`). DI bằng `inject()`. Control flow `@if/@for/@switch/@let` — không `*ngIf/*ngFor`.
- Màn tải dữ liệu theo một khuôn: signal `loading`/`error`/dữ liệu, `load()` gọi trong constructor, `<app-state-block>` lo loading–lỗi–rỗng + `(retry)="load()"`. Lỗi tải nội dung → `contentErrorMessage()` (phân biệt mất mạng/thiếu/hỏng).
- Input không dùng `ngModel`: `[value]="sig()"` + `(input)` (ép kiểu `event.target` trong `.ts`).
- **Class Tailwind**: (1) không arbitrary value trong `[class.…]` (dấu `[`/`#` làm hỏng parser template); (2) class động dùng **bảng tra tĩnh** (`Record<Enum,string>`), không ghép chuỗi; (3) **không trộn class tĩnh và động trên cùng một thuộc tính** (static `text-fg-muted` thắng `routerLinkActive`/`[class.x]`; dùng cặp `[class.a]="x"` + `[class.b]="!x"` loại trừ nhau, và `#rla="routerLinkActive"` cho link).
- **Lucide**: gói là MỘT module — import nó ở chunk không lazy kéo ~165 kB vào initial. Mọi component dùng `@lucide/angular` phải nằm trong route/`@defer` lazy (vd `ConfirmHost` trong `App` bọc `@defer`).
- `#ref` đặt trên phần tử có component trả về **instance component**; cần DOM thì `viewChild('x', { read: ElementRef })`.
- Không gọi `inject()` bên trong callback `afterNextRender` (NG0203) — inject ở field/constructor.
- Nút mà người dùng bàn phím có thể đang focus **không dùng `[disabled]` khi trạng thái đổi** (nút mất focus, không bấm Space/Enter tiếp được): dùng `aria-disabled` + bỏ qua click (xem `RecordButton`, `DownloadButton`).
- Mất mạng ở tầng HTTP: `isNetworkDown(status)` (`0 | 504`), đừng so `=== 0`.
- Output không đặt tên trùng sự kiện DOM (`submit`, `change`…) — lint `no-output-native`.
- Text hiển thị: màn học mới qua i18n (cả hai từ điển); khu lớp học/admin vẫn tiếng Việt cứng. Mọi input bắt buộc có `<label>` hoặc `placeholder` rõ nghĩa.

### Kiểm thử

vitest + jsdom **không có** `MediaRecorder`, `AudioContext`, `speechSynthesis`, `IndexedDB`, canvas → đặt sau port mỏng và test bằng fake (đã có `MemoryOfflineStore`, micro giả trong `recorder.service.spec`). Hàm thuần (SRS, chấm, DSP, streak, asset-refs…) test kỹ nhất. Spec đọc file thật cần `/// <reference types="node" />`. `app.spec` nâng timeout của `beforeEach` lên 30 giây: dựng `App` cùng toàn bộ bảng route tốn ~6 giây ngay cả khi chạy riêng, nên chạy song song với các spec khác thì vượt ngưỡng mặc định 10 giây và fail chập chờn. Khi giả lập `speechSynthesis`/`Audio`, nhớ `TestBed.resetTestingModule()` TRƯỚC `vi.unstubAllGlobals()` (lúc huỷ, `AudioService` còn gọi `speechSynthesis.cancel()`); store lưu localStorage qua `effect` nên cần `TestBed.tick()` trước khi đọc.

**Kiểm tra trình duyệt thật** (unit test đã bỏ sót lỗi thật nhiều lần — focus bị mất, 504 của service worker, race lúc khởi động): build production, phục vụ tĩnh với rewrite về `index.csr.html`, điều khiển bằng `playwright-core` + Chromium đi kèm (Chrome hệ thống có thể treo lúc khởi động). Micro giả: `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav>%noloop`. Service worker chỉ chạy ở bản build; `ctx.setOffline(true)` cho thấy đúng hành vi 504. Trang không HTTPS thật: mở bằng IP LAN.

## Việc còn dang dở / vấn đề đã biết

1. **`bun run lint` còn 1 lỗi có sẵn từ trước**: import `Router` thừa ở `admin/attendance-roster/attendance-roster.ts`. Lint kiểm cả template (`npx eslint src/app`) báo thêm ~49 lỗi `label-has-associated-control` ở các template admin/auth cũ — chính là nợ "label" của đợt 2.
2. **Chưa kiểm chứng**: micro thật và ngưỡng chấm phát âm (`WRONG_TONE_CAP`, 4 nửa cung, `MIN_RMS`); iOS Safari (TTS, mic, kéo-thả chạm, IndexedDB/blob audio, dọn dữ liệu sau 7 ngày); triển khai thật trên Vercel (SW mới chạy trên máy chủ tĩnh cục bộ — cần xác nhận `ngsw-worker.js`/`ngsw.json` không bị rewrite nuốt); luồng cập nhật `VERSION_READY`; khả năng cài PWA thật (biểu tượng là placeholder); lỗi hết dung lượng thật.
3. Tiến độ/SRS chỉ ở localStorage → mất khi đổi máy/xoá dữ liệu trình duyệt (giảm nhẹ bằng xuất/nhập JSON).
4. Dark mode màn cũ chỉ ~90% đúng (remap); cần rà mắt khi sửa các màn đó.
5. Signal Forms (`@angular/forms/signals`) là API experimental; nâng Angular minor có thể breaking.
6. Backend đã hỗ trợ phân trang/lọc (`PaginationQueryDto`) cho `schedules`/`documents`/`points/all`/`attendance/all`; các màn admin tương ứng đã dùng. **Chưa xác nhận** các màn không phải admin có phân trang server hay tải hết rồi lọc client.
7. Chưa có CI. Test màn hình (component) còn ít; phần lớn màn khu lớp học chưa có test.

## Bàn giao backend (chưa làm — FE-first)

Khi có backend cho phần học, entity phản chiếu đúng các block ở `models/learning/content.model.ts`: `Word`, `Lesson` + block, `Asset` (cần object storage — API hiện không có upload), cộng `SrsCard`/`ReviewLog`, `LessonProgress`, `UserSettings`, streak; đổi `StaticContentService` → `HttpContentService`, store localStorage → API sau cùng interface. **Không tái dùng module `Exam` nguyên trạng cho thi thử**: thiếu duration/skill/audio/attempts/`startedAt`, và `submit()` có lỗi sẵn (không kiểm `selectedOptionId` thuộc câu hỏi, không khử trùng `questionId`, không transaction, `findOne`/`submit` không kiểm học sinh thuộc lớp). Migration mới phải ghi DEFAULT tường minh (`uuid_generate_v4()`, `now()`) và **không sửa migration đã chạy** (xem root CLAUDE.md).

## Kế hoạch mở rộng đợt 2 — chốt 2026-07-30, CHƯA viết code

Phần FE tương ứng backend ở `apps/api/.claude/CLAUDE.md` § "Kế hoạch mở rộng đợt 2". **Viết `users-admin`/`class-detail` trên UI kit mới (`shared/ui`)** và làm SAU commit cơ học của đợt làm lại giao diện học tiếng Trung để tránh xung đột.

1. **`exam-list`/`exam-take`**: thay `mySubmission` đơn lẻ bằng `attemptsUsed`/`allowedAttempts`/`canAttempt`/`latestSubmission` → hiện nút "Làm lại" khi còn lượt.
2. **`exams-admin`**: field `maxAttempts` (có label) khi tạo đề; panel lượt làm bài từng học sinh + nút "Mở lại" (`POST /exams/:id/students/:studentId/reopen`); nhập câu hỏi từ file (`<input type="file">` + `FormData`); `Pagination` cho danh sách đề.
3. **`topics-admin`**: thêm `Pagination` + ô tìm kiếm.
4. **`users-admin`** (mới, `admin/users`): danh sách phân trang/search + modal "Tạo tài khoản học sinh" (`fullName/email/phone?`) → hiện mật khẩu tạm một lần kèm nút sao chép.
5. **`class-detail`** (mới, `/admin/classes/:id`): 3 tab Học sinh/Lịch học/Điểm; chuyển logic modal "Quản lý học sinh" từ `classes-admin` sang; cần backend thêm filter `classId` cho `GET /schedules` và `GET /points/all`.

Quyết định đã chốt: reopen cấp thêm 1 lượt; mật khẩu học sinh tự sinh; trang chi tiết lớp dùng tab; import chỉ thêm câu hỏi vào đề có sẵn.

## 6 tính năng lớp học — đã triển khai 2026-07-30

Phần FE của 6 tính năng backend (lớp học, lịch theo lớp, online/offline, roster, cron vắng mặt, đề kiểm tra). Vài điểm khi sửa các màn này:

- **`check-in.ts`**: chỉ hiện buổi `mode === 'online'`; `POST /attendance/check-in` **không kèm `status`**. Nếu BE trả 400 có chữ "lý do" → `reasonRequired = true`, tô đỏ ô ghi chú. Buổi có `meetingLink` có thêm nút "Tham gia lớp học" (mở tab mới) tách khỏi hành động điểm danh.
- **`schedules-admin`**: `classId`/`mode`; `meetingLink` chỉ hiện khi `mode === 'online'` (ví dụ đầu tiên trong repo của field ẩn/hiện theo field khác). Buổi offline có nút mở `admin/attendance-roster/:scheduleId`.
- **`attendance-roster`**: đọc `scheduleId` qua `route.snapshot.paramMap`; `GET /schedules/:id/roster`; mỗi dòng có status + note + Lưu → `PUT /attendance/:id` nếu đã có `attendance`, không thì `POST /attendance/manual`.
- **`classes-admin`**: list phân trang + `Modal`, cộng modal phụ "Quản lý học sinh" (dropdown user chưa thuộc lớp + thêm/gỡ).
- **`exam-list` + `exam-take`** (học sinh): `GET /exams` kèm `mySubmission` (null nếu chưa nộp); `GET /exams/:id` kèm `mySubmission.answers[]` khi đã nộp → một lần `detail()` quyết định hiện form hay kết quả (`@if (alreadySubmitted())`).
- **`exams-admin`**: không dùng route/modal riêng cho chi tiết — toggle list ↔ chi tiết bằng signal `selectedExam`. Câu MC có mảng `options` động (radio chọn đáp án đúng). Chấm bài: chọn submission → lọc câu essay → nhập điểm → `PUT …/grade`. `ExamQuestion.options` gõ kiểu union theo phần tử; dùng `isOptionCorrect()` để truy cập `isCorrect` an toàn kiểu.
- Mọi request model mới khớp DTO backend field-for-field (`forbidNonWhitelisted`) — đối chiếu `apps/api/src/{classes,exams,attendance,schedules}/dto/`.
