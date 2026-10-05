# Attendance Web — Hướng dẫn cho Claude Code

Frontend của **AttendX** (Angular 21 standalone + signals + zoneless + SSR + Tailwind 4). Hai khu vực:

1. **Học sinh (khu chính, làm lại 2026-09):** web học tiếng Trung theo HSK 3.0 — lộ trình, bài học (từ vựng / ngữ pháp / hội thoại / luyện viết / bài tập / luyện phát âm), ôn tập SRS, thi thử, thống kê, học offline. **Chưa có backend nội dung**: nội dung là JSON tĩnh và bài đã tải ở IndexedDB; tiến độ/SRS/cài đặt ở `localStorage` và (từ 2026-09-19) **đồng bộ lên tài khoản qua `GET/PUT /learning/state`** — xem § "Kiến trúc học tập", § "Đồng bộ tiến độ" và § "Bàn giao backend".
2. **Lớp học & quản trị (giữ nguyên):** điểm danh, lịch học, tài liệu, bảng điểm, đề kiểm tra và các màn `admin/*` — nối API thật (`../api`, NestJS + PostgreSQL, tài liệu ở `../api/.claude/CLAUDE.md`). Với học sinh chúng nằm ở nhóm nav "Lớp học của tôi".

Workspace `attendance-web` trong monorepo Turborepo — xem `../../.claude/CLAUDE.md`. Kế hoạch + nhật ký triển khai đầy đủ (quyết định, lỗi đã gặp, việc chưa kiểm chứng) của đợt làm lại giao diện học tiếng Trung và đợt hoàn thiện 2026-09-19 (đợt 2 lớp học/quản trị, vá dữ liệu, đồng bộ tiến độ): `~/.claude/plans/y-l-y-u-c-u-quizzical-frog.md` (file cá nhân, không nằm trong repo).

> **Yêu cầu Node ≥ 20.19 hoặc ≥ 22.12.** `node` mặc định trên máy có thể là v18 → Angular CLI từ chối chạy. Chọn phiên bản trước khi build: `nvm use 20.19.5`.

## Lệnh thường dùng

Package manager là **bun**. Chạy từ `apps/web`:

```bash
bun run dev             # ng serve → http://localhost:4200 (cần API local :3000 để đăng nhập; service worker KHÔNG chạy ở dev)
bun run build           # ng build (production, có SSR + tạo ngsw.json)
bun run test            # vitest + jsdom, chạy một lần (519 test / 57 file, đối chiếu 2026-09-19)
bun run test:watch
bun run lint            # eslint "src/**/*.{ts,html}" --fix — SỬA FILE THẬT; quét cả template (a11y label) từ 2026-09-19
bun run format          # prettier --write src/**/*.{ts,html,css}
bun run content:strokes # chép dữ liệu nét chữ cho ĐÚNG các chữ dùng trong nội dung → public/content/strokes/
bun run content:review  # xuất CSV mọi từ/câu ví dụ/hội thoại/ngữ pháp (id, hán tự, pinyin, nghĩa vi/en) cho giáo viên rà soát
bun run tone:calibrate -- <tệp JSON…>  # chấm lại + thống kê điểm thanh điệu từ tệp thu ở màn phát âm (?debug=1) để hiệu chỉnh ngưỡng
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
| Lint | **ESLint có** (`eslint.config.mjs`: typescript-eslint + angular-eslint + prettier) + Prettier (`printWidth: 100`, `singleQuote`). Script `lint` quét `*.ts` **và `*.html`** (đã sạch: 0 lỗi, gồm `label-has-associated-control`) |
| Đọc file Excel | `read-excel-file` (`/universal`, không dùng Web Worker) — chunk nạp lười ~65 kB thô, chỉ tải khi chọn file `.xlsx`. **Không dùng `xlsx` từ npm** (dừng ở 0.18.5, bản vá bảo mật không phát hành lên npm) |
| TS | `strict`, `strictTemplates`, `noPropertyAccessFromIndexSignature` |
| Ngân sách bundle | initial cảnh báo 500 kB / lỗi 1 MB (hiện **402,20 kB**); CSS component 4 kB / 8 kB. Mã đồng bộ tiến độ (~41 kB) là chunk lười, chỉ tải sau khi đăng nhập (`provideLearningSync`) — nối `LearningSyncService` eager từng làm initial phình lên 418,66 kB |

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
    │   ├── learning/     # progress.store, srs/ (SM-2), grading, mock-test, badges, streak, stats, backup.service, learning-snapshot, lesson-routes…
    │   │   └── sync/     # learning-merge (hàm gộp thuần), learning-sync.service, provide-learning-sync (bootstrap lười)
    │   ├── speech/       # pitch (YIN), tone (đường chuẩn/biến điệu/chấm), waveform, recorder.service
    │   ├── offline/      # offline-store (IndexedDB), download-manager, asset-refs, offline-content.interceptor, online.service, network-errors
    │   ├── models/       # models/*.model.ts và models/requests/* CHỈ re-export từ `@attendx/shared-types` (giữ nguyên đường import cũ; hằng số riêng của web như nhãn/class Tailwind, `MAX_IMPORT_QUESTIONS` vẫn ở đây) + models/learning/* (hsk, content, exercise, mock-test — chưa chuyển sang shared)
    │   ├── services/     # gọi API cho khu lớp học (attendance, points, schedules, documents, classes, exams, users)
    │   └── utils/        # date/date.util (datetime-local ⇄ ISO), clock (token CLOCK), pinyin, chart, format-bytes, http-error (apiErrorMessage), jwt, paged-list (danh sách phân trang + tìm kiếm), pagination.util (toPaginationParams, fetchAllPages)
    ├── shared/ui/        # button, card, badge, hsk-badge, stat-tile, progress-bar, segmented, toggle-chip, modal, confirm-dialog (+ confirm-fallback, cascade-delete),
    │                     # state-block, pagination, user-picker, charts/{line,bar}, learning/{tone-pinyin,hanzi-text,audio-button,role-chip,stroke-animation,badge-strip}, offline/download-button
    └── features/
        ├── home · stats · settings · onboarding · review · mock-test            # học sinh
        ├── learn/{learning-path,lesson-overview,vocabulary,grammar,dialogue,shared}
        ├── practice · writing · pronunciation
        ├── auth/* · attendance/* · points · schedules · documents · exams/*      # khu lớp học (giữ nguyên)
        └── admin/*                                                                # màn quản trị (adminGuard): users, classes, class-detail, schedules, attendance-roster, topics, documents, exams, exam-detail, grading
public/content/           # index.json, hsk1/{words,l01..l03}.json, mock/*.json, strokes/<hex>.json (+ ARPHICPL.TXT)
public/{manifest.webmanifest,icons/}      # biểu tượng 汉 chỉ là PLACEHOLDER
ngsw-config.json · scripts/{copy-hanzi-data,export-content-review,tone-calibration}.mjs
../../docs/kiem-thu-thiet-bi-that.md       # (ở GỐC repo) danh sách kiểm thử trên thiết bị thật: iOS Safari, micro, service worker trên Vercel, cài PWA…
```

## Bảng route (đối chiếu `app.routes.ts` khi nghi ngờ)

Hai nhóm anh em không path dưới `''` (đều qua `authGuard`); router tự backtrack giữa chúng. `''` → redirect `home`; `**` → `''`.

| Khung | Path | Ghi chú |
|---|---|---|
| public | `login` · `register` · `forgot-password` · `reset-password` | |
| MainLayout | `home` (`data.panel`, `onboardingGuard`) · `stats` · `mock-tests` · `settings` · `review` | panel tiến độ bên phải ở ≥ xl là opt-in qua `data.panel` |
| MainLayout | `learn` · `learn/:lessonId` · `learn/:lessonId/{vocabulary,grammar,dialogue}` | |
| MainLayout | `attendance/{check-in,history}` · `points` · `schedules` · `documents` · `exams` · `exams/:id` · `account/change-password` | màn cũ, nhóm nav "Lớp học của tôi" |
| MainLayout | `admin/{schedules,documents,topics,grading,users,classes,classes/:id,attendance-roster/:scheduleId,exams,exams/:id}` | `adminGuard`; `admin/users` có trong nav nhóm "Quản trị" (khoá i18n `nav.admin.users`) |
| FocusLayout | `onboarding` · `review/session` · `mock-tests/:id/take` (`pendingChangesGuard`) · `mock-tests/:id/result` | |
| FocusLayout | `learn/:lessonId/{practice,writing,pronounce}` | |

Thêm màn mới: `features/<nhóm>/<màn>/`, lazy `loadComponent`, đặt trong `children` của đúng nhóm layout.

## Kiến trúc học tập

**Layout & nav.** `nav.config.ts` là nguồn dữ liệu duy nhất cho sidebar (desktop), bottom tab bar (mobile: 4 tab học + Menu) và drawer. `FocusLayout` là khung tối giản cho phiên tập trung; màn con điều khiển khung qua `FocusChrome` (`title/progress/trailing/trailingTone/closeTo/closable`, tự `reset()` mỗi lần đổi route). Hai màn không được cùng ghi một trường của `FocusChrome` (đã có lỗi số câu bị đồng hồ đè). Onboarding chỉ ép với `student`, có nút Bỏ qua.

**Design tokens & dark mode.** Token ở `styles/tokens.css`, dùng qua utility ngữ nghĩa: `bg-surface|surface-muted|page`, `text-fg|fg-muted|fg-subtle`, `border-line`, `bg-brand|brand-soft` `text-brand-text`, `text-ok|warn|danger|info` (+ `-soft`/`-line`), `text-tone-1..5` (màu thanh điệu, cố ý tránh đỏ/xanh lá thuần), `bg-role-*` (vai trò ngữ pháp, luôn kèm nhãn chữ), `bg-band-1..9` (HSK, luôn kèm số), `fill/stroke/bg-chart-1`. Dark = `[data-theme=dark]`. **Màn cũ** dark bằng `legacy-dark.css` (đảo bảng slate/… ; `blue-100` cố ý KHÔNG đảo; `bg-white` đã đổi thành `bg-surface`) — chỉ ~90% đúng, xoá file khi màn cũ được viết lại. Chữ Hán: luôn `<app-hanzi>` (gắn `lang="zh-Hans"` để không bị chọn nhầm glyph Nhật/Hàn) + `hanzi-sm…2xl` nhân `--hanzi-scale`. Keyframes để ở `styles/motion.css` (không tốn ngân sách CSS component). `--chart-1` được `validate_palette.js` (skill dataviz) kiểm cho cả hai theme — `#60a5fa` ở dark từng KHÔNG đạt.

**i18n.** `dict.vi.ts` là nguồn của `I18nKey`; `dict.en.ts: Record<I18nKey,string>` nên thiếu key là lỗi compile. Dùng `i18n.t('key', { tham_số })` (tham số dạng `{n}`) và `i18n.loc(localized)` cho nội dung `Localized`. Tên sản phẩm chỉ ở key `app.name` ("AttendX" là placeholder). Chỉ màn học mới + shell được dịch; khu lớp học/admin vẫn tiếng Việt cứng.

**Lưu trữ.** Mọi truy cập `localStorage` đi qua `core/storage/local-store.ts` (SSR-safe, envelope `{v,d}`, chịu JSON hỏng/quota). Khoá: `learn:v1:device` (theme/hanziSize/lang — áp cả ở trang login) và `learn:v1:u:{uid}:{settings|progress|srs|mocksession}` qua `UserScopedStore<T>` (tự nạp lại khi `AuthService.currentUser` đổi; **`withDefaults` gộp nông** nên thêm trường top-level mới vẫn tương thích dữ liệu/bản sao lưu cũ). `LearnerBackupService` xuất/nhập JSON (`format: attendx-learning-backup`) — vừa là sao lưu thủ công, vừa là **định dạng dữ liệu mà đồng bộ tiến độ trao đổi với máy chủ** (`snapshot()`/`apply()`); nhập file giờ **gộp** với dữ liệu hiện có ở lần đồng bộ kế tiếp thay vì thay thế hẳn. `LearnerSettings` có trường `updatedAt` (mọi hàm ghi đều cập nhật, qua token `CLOCK`) để đồng bộ chọn bản sửa muộn hơn; `offlineScope` đã **xoá** (không có UI/logic nào dùng — dữ liệu cũ còn key thừa vô hại nhờ `withDefaults`). `DevicePrefs` (`learn:v1:device`) có thêm `syncEnabled` — công tắc đồng bộ **theo thiết bị**, và bản thân `DevicePrefs`, phiên thi dở (`mocksession`), gói offline **không** được đồng bộ.

**Nội dung.** `ContentService` (abstract) ← `StaticContentService` đọc JSON dưới `public/content`, mọi phản hồi qua validator (schema **và content-type**: rewrite của Vercel trả HTML 200 cho file không tồn tại). URL gắn `?v=CONTENT_VERSION`. Mô hình chia block (vocabulary/grammar/dialogue/writing/exercises) để CMS map 1-1. Thêm/sửa nội dung: sửa JSON → `bun run content:strokes` → **tăng `CONTENT_VERSION`** (`core/content/content.version.ts`; đó cũng là thứ khiến gói offline thành "có bản mới") → `bun run test` (spec `content.lint` đọc file thật, bắt lệch pinyin/id/đáp án/thiếu nét). Dữ liệu nét là **Arphic Public License** (kèm `ARPHICPL.TXT`, cần rà pháp lý trước khi phát hành). **Nội dung mẫu do AI soạn — cần giáo viên tiếng Trung rà soát** trước khi dùng với học sinh thật. Chuyển sang backend/CMS = thêm `HttpContentService` + đổi provider ở `app.config.ts`.

**Âm thanh.** `AudioService`: có `url` thì phát file (qua `AUDIO_SOURCE_RESOLVER` → blob URL nếu bản đã tải), không có thì TTS zh-CN của trình duyệt; trạng thái theo từng `key` (idle/loading/playing/error). Bài mẫu không có file âm thanh, chỉ TTS (iOS Safari/thiết bị thiếu giọng zh-CN thì nút loa bị khoá + gợi ý). **Tốc độ nghe** của câu hỏi nghe (luyện tập + thi thử dùng chung `ChoiceExercise`) chọn ngay tại câu, lưu theo tài khoản ở `LearnerSettings.listenSpeed` (0.6 / 0.75 / 0.9 / 1×, mặc định 1×; giá trị lạ hoặc hỏng tự rơi về 1×; cũng chỉnh được ở Cài đặt). `AudioButton` nhận `[speed]` → `AudioService.play({ speed })` đặt `utterance.rate` (TTS) hoặc `playbackRate` + `preservesPitch` (file). Đổi tốc độ khi đang phát → phát lại từ đầu ở mức mới (TTS không đổi giữa chừng); khi đang im thì KHÔNG tự phát (tránh bật tiếng bất ngờ giữa giờ thi). Nút "chậm" (🐢) có tốc độ riêng nên bỏ qua `speed`. Màn hội thoại có bộ chọn riêng 0.75/1/1.25× (`DIALOGUE_SPEEDS`) và **được lưu** ở `LearnerSettings.dialogueSpeed` (tách khỏi `listenSpeed` vì có mức 1.25×, cùng giá trị lạ/hỏng rơi về 1×), nên cũng đồng bộ theo tài khoản.

**SRS / bài tập / thi thử.** SRS là hàm thuần kiểu Anki (SM-2 + learning steps) ở `core/learning/srs/`; **mọi thứ phụ thuộc `clock()` (số thẻ đến hạn, ngân sách thẻ mới) phải là phương thức, không phải `computed`** (đã có lỗi cache cũ qua nửa đêm). `gradeExercise` chấm chung cho luyện tập và thi thử; `ExercisePlayer` có `mode: 'practice'|'exam'`. Thi thử lưu `endsAt` (mốc kết thúc cố định) vào localStorage nên tiếp tục được sau reload, hết giờ tự nộp; thoát giữa chừng bị `pendingChangesGuard` + `beforeunload` chặn.

**Luyện phát âm (`core/speech`).** Chấm bằng phân tích cao độ ngay trên trình duyệt (Web Speech API chỉ trả transcript, không có cao độ): YIN → đường cong nửa cung → so với đường chuẩn từng thanh, có biến điệu 3+3→2+3, không chấm thanh nhẹ, thanh 3 chấp nhận "nửa thanh 3"; **cách đọc giống thanh khác hơn thì điểm bị chặn ≤ 40**. Chỉ từ 1–2 âm tiết. `RecorderService` **không `providedIn: 'root'`** — cấp ở `providers` của màn để micro/AudioContext nhả ngay khi rời màn; tắt echoCancellation/noiseSuppression/AGC. **Ngưỡng chưa hiệu chỉnh trên giọng người thật** và có nhãn "tham khảo" — không hứa thay giáo viên. **Chế độ hiệu chỉnh**: mở `learn/:lessonId/pronounce?debug=1` (người học thường không thấy) → bảng số liệu thô từng âm tiết (đường F0 theo nửa cung, tỉ lệ hữu thanh, điểm từng thanh, ngưỡng đang dùng) + nút **tải JSON** (chỉ cao độ/năng lượng, không có âm thanh, không gửi đi đâu); `bun run tone:calibrate -- <các tệp>` chấm lại và in phân phối điểm theo thanh/người nói để chỉnh `WRONG_TONE_CAP` (`tone.util.ts`), 4 nửa cung, `MIN_RMS` (`recorder.service.ts`). Cần thu ≥ 5 người nói × 4 thanh (đọc đúng + cố ý sai) trên vài loại micro — **việc này chưa có dữ liệu thật**. Phát âm được ghi ở `ProgressStore.pronounced`, **không** vào `blocksDone` (nhiều nơi so `doneCount` với số block của bài → sẽ ra "6/5 phần").

**Offline / PWA.** Hai lớp độc lập: (1) **service worker chỉ lo app shell** — `ngsw-config.json` trỏ `index: /index.csr.html`, prefetch chunk/CSS/manifest, cố ý KHÔNG đưa `content/**` vào; chỉ chạy ở bản production. (2) **Nội dung + âm thanh offline ở tầng ứng dụng**: `DownloadManager` tải theo BÀI (`lesson:{id}`) **và theo đề thi thử (`mock:{id}`)** (xếp hàng tuần tự vì các gói dùng chung `index.json`/từ vựng) vào `OfflineStore` (IndexedDB, lưu ArrayBuffer); bản kê `PackMeta` trong IndexedDB là nguồn sự thật (không phải cờ localStorage) và được đối chiếu file thật lúc khởi động; trạng thái `none/downloading/ready/outdated` (theo `CONTENT_VERSION`); `offlineContentInterceptor` đọc **mạng trước, mất mạng mới dùng bản đã tải**. **Mất mạng = `isNetworkDown(status)` (status `0` HOẶC `504`)**: khi service worker chạy, ngsw trả 504 "Gateway Timeout" giả thay cho lỗi mạng ở request không thuộc nhóm cache — chỉ kiểm `status === 0` sẽ hỏng ngay với SW thật. Đề thi thử tải được như bài học (nút `DownloadButton` ở `mock-test-list`; `mockAssetRefs` kê file `mock/*.json` + âm thanh): tải → tắt mạng → làm, nộp, xem kết quả đều chạy (kiểm bằng Chromium + service worker thật); xoá bản tải rồi mở đề khi mất mạng thì báo lỗi mạng rõ.

### Đồng bộ tiến độ (2026-09-19)

`LearningSyncService` (`core/learning/sync/`) đồng bộ **cài đặt học + tiến độ + bộ thẻ SRS** của tài khoản giữa các thiết bị. Server (`GET/PUT /learning/state`, xem `../api/.claude/CLAUDE.md` § 9) chỉ là kho JSON có phiên bản (compare-and-swap); **mọi logic gộp nằm ở FE**, trong hàm thuần `mergeSnapshots` (`learning-merge.ts`).

- **Luồng một lần đồng bộ**: `GET` → gộp với bản trên máy → ghi lại vào ba store nếu đổi → `PUT` nếu khác bản máy chủ; `409` (máy khác vừa ghi) trả kèm `current` → gộp lại rồi thử tiếp, tối đa 5 vòng (quá số đó → trạng thái `error`). Không đổi gì thì chỉ `GET`, **không `PUT`**.
- **Kích hoạt**: sau đăng nhập/đổi tài khoản · 10 giây sau thay đổi cuối (`SYNC_DEBOUNCE_MS`, gộp nhiều thao tác học thành một lần) · khi có mạng trở lại · khi quay lại tab (chỉ nếu lần trước cách > 30 s) · nút "Đồng bộ ngay" ở Cài đặt. Trạng thái `off | idle | syncing | offline | error` + `lastSyncedAt` là signal.
- **Quy tắc gộp** (giao hoán, kết hợp, lũy đẳng — hai máy gộp theo thứ tự nào cũng ra cùng kết quả, đồng bộ lặp lại không làm dữ liệu phình; kiểm bằng bộ sinh dữ liệu ngẫu nhiên có seed): `settings` — bản có `updatedAt` **muộn hơn thắng cả khối** (hoà thì so chuỗi JSON ổn định); `blocksDone`/`pronounced` — hợp (khử trùng, sắp xếp); `daily` — theo ngày, **từng trường lấy max** (không cộng, vì cộng sẽ nhân đôi sau mỗi lần gộp); `mockAttempts` — hợp theo `id`, mới nhất trước, cắt 50; `srs.cards` — theo `wordId`, một bên có thì lấy, cả hai có thì thẻ có `last` lớn hơn thắng, hoà thì `reps` lớn hơn, rồi `due` lớn hơn, rồi chuỗi JSON. Nguyên tắc: **không bao giờ làm mất tiến độ** (bài đã xong vẫn xong, thẻ đã ôn không quay về "mới").
- **An toàn tài khoản**: `uid` được chốt lúc bắt đầu, đổi tài khoản giữa chừng thì bỏ dở — không bao giờ đẩy dữ liệu của tài khoản này lên tài khoản khác. Dữ liệu máy chủ hỏng/sai định dạng → báo lỗi, **không ghi đè**.
- **Nhất quán cuối cùng**: máy đồng bộ TRƯỚC cần thêm một lượt đồng bộ nữa (debounce, quay lại tab, nút thủ công) mới thấy dữ liệu của máy đồng bộ SAU.
- **Bootstrap lười**: `provideLearningSync()` (`provideAppInitializer` + `effect` trên `AuthService.currentUser()`) chỉ `import()` mã đồng bộ khi đã đăng nhập, và chỉ khởi tạo **một lần** (dịch vụ tự theo dõi đổi tài khoản). Trang đăng nhập/đăng ký không tải chunk này.
- **UI** ở Cài đặt (`features/settings`): công tắc "Đồng bộ với tài khoản" (mặc định bật, lưu ở `DevicePrefs.syncEnabled`), nút đồng bộ ngay, giờ đồng bộ cuối, lỗi; khoá i18n `sync.*`. Tắt công tắc thì **không có request nào** tới `/learning/state`.
- **Kiểm chứng**: 25 kiểm tra Chromium thật + API thật với hai context cùng một tài khoản (A học → B đăng nhập thấy đủ; hai máy học offline rồi gộp; nhập file không làm mất dữ liệu cũ; debounce 10 s; tài khoản khác không lẫn).

### Hộp xác nhận & danh sách phân trang (khu lớp học)

- **`ConfirmService.ask()`** hiện hộp thoại từ `ConfirmHost` (nạp lười trong `@defer` ở `App`). Nếu chunk không nạp được (mất mạng chưa cache, bản mới đã xoá chunk cũ) thì `@error` dựng **`ConfirmFallback`** dùng hộp thoại gốc của trình duyệt cho mọi yêu cầu sau đó — không có nó `ask()` treo mãi và các nút Xoá/Nộp bài/Nhập tiến độ tự nhiên không làm gì. `ConfirmHost` dùng nhãn "Huỷ", các modal cũ dùng "Hủy" (chưa thống nhất).
- **Xoá dây chuyền** (`deleteWithCascadeConfirm` ở `shared/ui/confirm-dialog/cascade-delete.ts`): gọi xoá → nhận `409 { dependents }` → hiện số liệu sẽ mất (`describeDependents`) → nếu người dùng đồng ý, gọi lại với `force=true`. Dùng cho xoá topic và xoá lớp; `apiErrorMessage()` đọc được cả `dependents` lẫn mảng `message`.
- **`pagedList()`** (`core/utils/paged-list.ts`) là khuôn chung cho màn danh sách: signal `items/total/page/keyword/loading/error`, debounce tìm kiếm 350 ms, `load(page)`/`reload()`/`setKeyword()`, có `filters` tuỳ chọn (`setFilters(patch)`). Màn mới dùng nó; `classes-admin` là mẫu chuẩn. Các dropdown cần **toàn bộ** phần tử (lớp, topic, giảng viên/học sinh) gọi `fetchAllPages()` (bọc trong `ClassesService`/`PointsService`/`UsersService`) thay vì `limit: 100` để không cắt cụt âm thầm.
- **`<app-user-picker>`** (`shared/ui/user-picker`): ô tìm + danh sách gọi `UsersService.list({ search, role, limit })`, thay dropdown "tải hết mọi user" (không còn dùng được khi `/users` phân trang).

## Use case theo tác nhân (đối chiếu mã 2026-09-19)

| Tác nhân | Use case | Dữ liệu |
|---|---|---|
| Khách | đăng ký · đăng nhập · quên mật khẩu · đặt lại mật khẩu (từ liên kết email) | API |
| Người dùng đã đăng nhập (Học sinh / Quản trị viên) | đổi mật khẩu · đăng xuất (chỉ xoá phiên cục bộ — backend **không có** endpoint đăng xuất) | API / cục bộ |
| Học sinh — học tiếng Trung | onboarding lần đầu (có Bỏ qua; admin không bị ép) · trang chủ, thống kê, huy hiệu · lộ trình · học từ vựng/ngữ pháp/hội thoại · luyện viết · 4 dạng bài tập · luyện phát âm · ôn tập SRS · thi thử · cài đặt · xuất/nhập tiến độ · tải bài học để học offline | **cục bộ** (JSON tĩnh + localStorage + IndexedDB) |
| Học sinh — đồng bộ tiến độ | tiến độ/SRS/cài đặt tự đồng bộ lên tài khoản khi đăng nhập (bật/tắt + "Đồng bộ ngay" ở Cài đặt); đăng nhập máy khác thấy đủ tiến độ | API (`/learning/state`) |
| Học sinh — lớp học | điểm danh buổi **online** (kèm nhập lý do khi trễ; mở link lớp) · lịch sử/thống kê điểm danh · lịch học · tài liệu · bảng điểm theo topic · danh sách đề (phân trang, nhãn "Còn n lượt"/"Chưa mở"/"Đã đóng"/"Hết lượt") → làm/nộp bài (xác nhận trước khi nộp, nêu số câu bỏ trống) → xem kết quả và lịch sử các lượt → **làm lại** khi còn lượt | API |
| Quản trị viên | **tạo tài khoản học sinh** (mật khẩu tạm hiện một lần, có nút sao chép) + danh sách/tìm/lọc vai trò · CRUD lớp; **trang chi tiết lớp** 4 tab Học sinh/Lịch học/Điểm/**Bài học** (thêm học sinh bằng UserPicker; tab Bài học: **mở/đóng từng bài HSK đã đăng cho lớp này** — học sinh chỉ thấy bài đã được mở cho lớp mình, xem § "Nội dung học từ API..." bên dưới) · CRUD lịch học (+ link online) · điểm danh thủ công theo buổi (roster) · xem điểm danh mọi học viên · CRUD tài liệu (lọc loại ở server) · CRUD topic · nhập/sửa/xoá điểm · tạo/**sửa**/xoá đề (số lượt tối đa, cửa sổ mở/đóng) · thêm câu hỏi từng câu hoặc **nhập từ file CSV/JSON/Excel** (bảng xem trước có lỗi từng dòng) · xem lượt làm bài từng học sinh + **mở lại** (cấp thêm 1 lượt) · xem bài nộp + chấm/chấm lại tự luận (backend ghi điểm cao nhất vào bảng điểm theo topic) · xoá lớp/topic còn dữ liệu thì phải xác nhận 2 bước (kèm số liệu sẽ mất) | API |

Ghi chú đã xác minh với mã: (1) `exams-admin` sửa đề qua `exam-form-modal` (dùng chung với tạo đề), chi tiết đề là **route riêng** `/admin/exams/:id` (3 tab Câu hỏi/Lượt làm bài/Chấm bài) — trước 2026-09-19 chưa có nút sửa đề; (2) buổi **offline** không có nút tự điểm danh — quản trị viên điểm danh tay; (3) quản trị viên **không bị chặn** khỏi các màn học sinh (chỉ nhóm nav "Quản trị" là `adminOnly`), chỉ được bỏ qua onboarding; (4) use case "vắng mặt tự động" do cron backend làm, không có thao tác giao diện.

## Luồng xác thực

1. `Login.onSubmit()` → `AuthService.login()` → `POST {apiUrl}auth/login`.
2. Response `{ user, token }` → lưu `auth_token` + `auth_user` vào localStorage, set signal `currentUser`.
3. `jwtInterceptor` gắn `Authorization: Bearer` **chỉ cho URL bắt đầu bằng `environment.apiUrl`** (nội dung/CDN không bị lộ token) và gặp **401** (trừ request login) thì `logout()` về `/login`.
4. `authGuard` chặn route khi chưa có token/token hết hạn (`isJwtExpired` tự decode `exp`) → `/login?returnUrl=...`.
5. `AuthService` khôi phục phiên trong constructor; các store học tập theo dõi `currentUser` nên đổi tài khoản trên cùng thiết bị không lẫn dữ liệu (đăng xuất không xoá dữ liệu học).

SSR-safe: mọi lần chạm `localStorage`/`indexedDB`/`window` đều sau kiểm tra nền tảng; `authGuard` trả `true` trên server.

## Tích hợp với attendance-api (khu lớp học)

- `environment.apiUrl` gồm prefix `api/v1/` và **có `/` cuối**; `ApiService.url()` tự bỏ `/` đầu của path.
- Mặc định (`environment.ts`) trỏ `https://attendance-rzaq.onrender.com/api/v1/` (Render); chạy backend local thì `environment.development.ts` → `http://localhost:3000/api/v1/`. Địa chỉ `attendance-api-mauve.vercel.app` ghi trong tài liệu cũ là **đã bỏ**.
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
| Bảng điểm · Lịch học · Tài liệu | `GET /points`, `GET /schedules`, `GET /documents` (phân trang; `type` lọc loại tài liệu ở server) |
| Người dùng (admin) | `GET /users` (phân trang, `search`, `role`), `POST /users` (tạo học sinh → `{ user, temporaryPassword }`) |
| Lớp học (admin) | `GET/POST/PUT/DELETE /classes` (`DELETE …?force=true` sau khi nhận 409 `dependents`), `GET /classes/:id`, `POST /classes/:id/students`, `DELETE /classes/:id/students/:userId`; chi tiết lớp gọi `GET /schedules?classId=` và `GET /points/all?classId=` |
| Topic & điểm (admin) | `GET /points/topics` (phân trang), `POST/PUT /points/topics`, `DELETE /points/topics/:id[?force=true]`, `GET /points/all`, `POST/PUT/DELETE /points` |
| Roster (admin) | `GET /schedules/:id/roster`, `POST /attendance/manual`, `PUT /attendance/:id` |
| Đề kiểm tra (học sinh) | `GET /exams` (phân trang; mỗi đề kèm `attemptsUsed/attemptsAllowed/bestScore/availability`), `GET /exams/:id` (kèm `mySubmissions[]`), `POST /exams/:id/submit` |
| Đề kiểm tra (admin) | `POST/PUT/DELETE /exams`, `POST /exams/:id/questions`, `POST /exams/:id/questions/bulk`, `GET /exams/:id/attempts`, `POST /exams/:id/students/:studentId/reopen`, `GET /exams/:id/submissions[/:submissionId]`, `PUT /exams/:id/submissions/:submissionId/grade` |
| Tiến độ học tiếng Trung | `GET /learning/state`, `PUT /learning/state` (`LearningSyncService`; chỉ của chính mình) |

Nội dung học (từ vựng, bài, đề thi thử) **không** đi qua API — vẫn là JSON tĩnh.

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
- Text hiển thị: màn học mới qua i18n (cả hai từ điển); khu lớp học/admin vẫn tiếng Việt cứng.
- **Nhãn cho input**: mọi `<input>/<select>/<textarea>` có `id` + `<label for>` (hoặc `aria-label`) — lint template `label-has-associated-control` chạy trong `bun run lint` nên vi phạm mới sẽ fail. Nhãn có chữ nên hiển thị; `placeholder` không thay được nhãn.
- **Màn danh sách mới**: dùng `pagedList()` (§ "Hộp xác nhận & danh sách phân trang"), không tự viết lại debounce/phân trang. Hành động phá huỷ: `ConfirmService.ask()` (không dùng `confirm()` gốc); xoá có thể kéo theo dữ liệu con: `deleteWithCascadeConfirm`.
- **`datetime-local` ⇄ ISO**: dùng `toDatetimeLocal()`/`fromDatetimeLocal()` (`core/utils/date.util.ts`) — API lưu `timestamptz` (ISO), input cần giờ địa phương không có múi giờ.
- **Không refactor màn cũ đang chạy** chỉ để dùng helper mới; chỉ đổi khi phải chạm tới (đã áp dụng ở đợt 2026-09-19: `classes-admin` giữ nguyên khuôn cũ, màn mới dùng `pagedList`).

### Kiểm thử

vitest + jsdom **không có** `MediaRecorder`, `AudioContext`, `speechSynthesis`, `IndexedDB`, canvas → đặt sau port mỏng và test bằng fake (đã có `MemoryOfflineStore`, micro giả trong `recorder.service.spec`). Hàm thuần (SRS, chấm, DSP, streak, asset-refs…) test kỹ nhất. Spec đọc file thật cần `/// <reference types="node" />`. `app.spec` nâng timeout của `beforeEach` lên 30 giây: dựng `App` cùng toàn bộ bảng route tốn ~6 giây ngay cả khi chạy riêng, nên chạy song song với các spec khác thì vượt ngưỡng mặc định 10 giây và fail chập chờn. Khi giả lập `speechSynthesis`/`Audio`, nhớ `TestBed.resetTestingModule()` TRƯỚC `vi.unstubAllGlobals()` (lúc huỷ, `AudioService` còn gọi `speechSynthesis.cancel()`); store lưu localStorage qua `effect` nên cần `TestBed.tick()` trước khi đọc. **`vi.mock`/`vi.doMock` với import tương đối bị chặn** ("not supported for relative imports with the Angular unit-test system") — thay bằng cấp bản giả qua provider của TestBed (`{ provide: Service, useFactory: … }`; import động của module thật vẫn resolve về cùng class nên provider có hiệu lực, xem `provide-learning-sync.spec.ts`). Giả lập thời gian: chỉ fake `setTimeout`/`clearTimeout` **sau khi** dựng TestBed (fake toàn bộ làm `whenStable()` treo); literal U+FEFF trong mã nguồn bị eslint chặn → viết `\uFEFF`.

**Kiểm tra trình duyệt thật** (unit test đã bỏ sót lỗi thật nhiều lần — focus bị mất, 504 của service worker, race lúc khởi động): build production, phục vụ tĩnh với rewrite về `index.csr.html`, điều khiển bằng `playwright-core` + Chromium đi kèm (Chrome hệ thống có thể treo lúc khởi động). Micro giả: `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav>%noloop`. Service worker chỉ chạy ở bản build; `ctx.setOffline(true)` cho thấy đúng hành vi 504. Trang không HTTPS thật: mở bằng IP LAN. Trong đợt 2026-09-19 các kịch bản này đã chạy (đều pass) cho: luồng admin đợt 2 (71 kiểm tra), thi thử offline (12), chế độ hiệu chỉnh phát âm với micro giả (6), đồng bộ hai thiết bị (25), cộng quét axe-core tương phản 34 màn × 3 độ rộng × 2 giao diện (0 vi phạm). **Các script này nằm ở scratchpad của phiên làm việc, chưa nằm trong repo** — muốn chạy lại phải viết lại (xem gợi ý ở trên) hoặc đưa vào `apps/web/e2e/` khi có CI.

## Nội dung học từ API + nhập bài từ thư mục (2026-09-26)

Bài học và từ vựng không còn đọc từ JSON tĩnh: `HttpContentService` (`core/content/`) gọi `GET /content/*` (xem `apps/api/.claude/CLAUDE.md` § 10) và ủy quyền đề thi thử + nét chữ cho `StaticContentService` (vẫn là file dưới `public/content`). Đăng ký ở `app.config.ts` (`StaticContentService` + `{ provide: ContentService, useClass: HttpContentService }`).

- **Mô hình**: theo schema HSK mới — `Word.partOfSpeech` (thay `pos`; giá trị `adjective/adverb/pronoun/numeral/preposition/conjunction…`), `audioUrl` (mp3) → `parseWords` dựng `audio = {url, tts}`; `Lesson.media.audio[]` (ngữ âm/câu dùng trong lớp — `shared/ui/learning/track-list.ts`, hiện ở trang bài theo `kind`) và `dialogue.passages[]` (bản ghi theo đoạn — `passage-list.ts` ở màn hội thoại), `lines[].audioUrl`/`examples[].audioUrl` → `audio.url` và `listen.audio.fileUrl` → `audio.url` trong `parseLesson`; `GrammarRole` + `classifier` (token màu `--role-classifier`); `WritingMode` `trace | copy | identify` (+ `free` cũ = copy); `Exercise` + `matching`, `true-false`; `ExerciseSkill` = `Skill | 'speaking' | 'grammar'` (`Skill` vẫn chỉ Nghe–Đọc–Viết cho thi thử); `Lesson.media`. `radicals` là mảng chuỗi (ngoài schema, có trong bản soạn thật) → `parseWords` chuẩn hoá thành `{char, meaning: {vi: ''}}`; meaning rỗng thì thẻ từ chỉ hiện chữ.
- **Phiên bản HSK 3.0/2.0 (2026-10-05)**: `HskVersion` + `versionOf`/`findLevel`/`bandsOf`/`MAX_BAND` ở `core/models/learning/hsk.model.ts`; `version` là TUỲ CHỌN ở `Word`/`Lesson`/`LessonSummary`/`LevelSummary` (thiếu ⇒ 3.0; `parseIndex`/`parseApiIndex` luôn điền, nên mục lục offline lưu trước đợt này vẫn đọc được). Một band có thể xuất hiện ở cả hai phiên bản ⇒ **mọi chỗ tìm mức phải dùng `findLevel(levels, band, version)`, không `levels.find(l => l.band === …)`** (đã sửa ở home/learning-path/practice-hub; `practice-screen` chọn "bài kế" chỉ trong cùng phiên bản). `LearnerSettings.version` (tuỳ chọn, đọc qua `hskVersion()`; `setVersion` kéo band > 6 về 6 khi sang 2.0; tên computed là `hskVersion` vì `UserScopedStore` đã có `version` riêng); chọn ở Cài đặt (luôn hiện) và ở Lộ trình/Luyện tập (chỉ hiện khi mục lục có > 1 phiên bản). `ContentService.lessons(band, version?)`/`wordsOfBand(band, version?)` mặc định 3.0; URL `words?band=` KHÔNG đổi (gói offline giữ nguyên). Admin: lọc theo phiên bản ở `/admin/lessons`, tab Bài học của lớp ghi "(HSK 2.0)". **Chưa làm**: huy hiệu cấp (`app-hsk-badge`) ở trang bài/thi thử chưa ghi phiên bản; onboarding chỉ chọn band (phiên bản mặc định 3.0, đổi ở Cài đặt); thi thử còn là nội dung tĩnh 3.0; chưa thử trên trình duyệt thật.
- **Cache có hạn (30 s, `HttpContentService.CACHE_TTL_MS`)**: từng cache vĩnh viễn theo phiên — admin xoá/nhập bài rồi bấm vào Lộ trình trong cùng tab vẫn thấy mục lục cũ, bấm vào bài đã xoá → "Không tìm thấy nội dung này" (404 cả `?preview=true`). Nếu gặp lại: tải lại tab (F5) trước khi nghi lỗi API.
- **Hội thoại theo đoạn**: màn hội thoại chia lượt lời thành từng khối theo `passages[]` (`core/learning/dialogue-groups.ts`, hàm thuần có test): mỗi đoạn một thẻ có tiêu đề, khoảng câu và nút audio RIÊNG của đoạn ở đầu thẻ, các câu của đoạn ngay bên dưới — không gom audio thành danh sách riêng. Câu ngoài mọi đoạn giữ ở khối cuối; bài không có `passages` hiện một khối như cũ. `AudioButton` có output `started` để dừng "phát tất cả" (TTS) khi bấm audio của đoạn. **Ngữ âm/câu dùng trong lớp** (`media.audio[]`): mỗi bản ghi một dòng + nút phát riêng, chữ Hán của mục cỡ `md` làm dòng chính, `pinyin` (tuỳ chọn, ngoài schema) rồi bản dịch `title` làm chú thích — dữ liệu `docs/` hiện KHÔNG có pinyin cho các mục này nên chưa hiện phiên âm.
- **Bài từ API**: `lesson(id)` thử lại `?preview=true` khi 404 (admin xem được bài nháp). Từ vựng nạp theo band `1..maxBand` (`words?band=k`).
- **Offline**: `asset-refs.ts` nhận cả URL API (`isApiContentUrl`, `contentKey` giữ query khác `v`); `apiLessonAssetRefs` = mục lục + bài + từ các band ≤ band bài + nét chữ + mp3 Cloudinary (kể cả `media.audio[].url` và `passages[].audioUrl`; **mp3 không optional**); `DownloadManager.fetchInto` gắn `Authorization` cho URL API (fetch() không qua interceptor) và KHÔNG gắn `?v=` cho URL API (API cấm tham số lạ). PPTX/ảnh không vào gói offline. Gói "outdated" vẫn chỉ so `CONTENT_VERSION` — nội dung đổi ở CSDL thì gói đã tải cũ tới khi tải lại (online luôn mạng-trước nên vẫn thấy bản mới).
- **Giao diện học**: `lesson-overview` có thẻ "Tài liệu bài học" (PPTX + ảnh, `cloudinaryImage()` chèn `f_auto,q_auto,w_…`); `practice/` có `MatchingExerciseView` (chạm trái→phải, chỉ có đáp án khi nối hết, không điểm từng phần); cột phải xáo bằng `derange()` (`core/learning/derangement.ts`, lấy mẫu loại bỏ, có đường lùi dịch vòng) nên **không bao giờ có mục nằm ngang hàng với cặp đúng của nó** — xáo Fisher–Yates thường để lọt ít nhất một hàng trùng ~63% với 4 cặp; chỉ thoả được khi ≥ 2 cặp và `TrueFalseExerciseView`; `shared/ui/learning/mixed-text.ts` cho văn bản lẫn Hán/Việt (KHÔNG bọc cả câu vào `<app-hanzi>` — lệch dấu tiếng Việt); `writing/`: `trace` (nét mờ) · `copy` (chữ mẫu + khung trống) · `identify` (`WritingIdentify`: cho pinyin+nghĩa, chọn đúng chữ Hán; chỉ hỏi chữ trùng một **từ một chữ** trong vocabulary, `buildIdentifyQuestions`). **Ngữ nghĩa `copy`/`identify` là định nghĩa của tôi (schema chỉ có tên) — chưa xác nhận với người soạn.**
- **Bài tập theo phần + ảnh/âm thanh theo khoá (2026-10-04)**: định dạng ở `docs/dinh-dang-bai-soan.md`. `parseLesson` → `resolveExerciseMedia` (`core/content/content.validator.ts`) giải khoá thành URL: `imageUrl`/`imageAlt` ở câu và lựa chọn, `gallery`/`audio` ở `ExerciseSection` (khoá chưa có URL thì bỏ qua im lặng, bài vẫn làm được bằng chữ; khoá ảnh nhận cả từ `alt` dạng `"khoá: mô tả"`). `ExercisePlayer` có input `groups` (khác `sections` — vốn là nhãn phần thi thử theo từng câu): thẻ phần phía trên câu (tên + "Câu n/N của phần" + đề bài + bảng hình + `<audio controls>` cả phần), ảnh đề bài của câu dưới thẻ. `ChoiceExercise`: huy hiệu chữ cái A–F (tự lược "A. " ghi sẵn trong `text`), lựa chọn có ảnh xếp lưới 2–3 cột; huy hiệu trạng thái đúng/sai dùng viền + chữ (KHÔNG tô nền đặc: `--ok`/`--danger` sáng ở theme tối nên chữ trắng không đạt tương phản); văn bản đáp án/đề đi qua `app-mixed-text`, cỡ chữ Hán `lg` chỉ cho đáp án ≤ 4 ký tự. `PracticeScreen` có "Kết quả theo phần" khi bài có > 1 phần. `lesson-overview` bỏ ảnh `url` rỗng. Chưa làm: thi thử chưa dùng `groups`; chưa thử trên thiết bị thật; `<audio>` cả phần là điều khiển gốc của trình duyệt.
- **Mở bài học cho lớp (2026-09-26)**: bài `published` vẫn không tự hiện cho học sinh — API chỉ trả về (mục lục lẫn nội dung) khi lớp học sinh thuộc đã được admin MỞ bài đó (`apps/api/.claude/CLAUDE.md` § 10, bảng `lesson_openings`). Không có role "giáo viên" riêng, admin thực hiện việc mở/đóng. Quản lý ở tab **"Bài học"** (thứ 4) của `features/admin/class-detail`: liệt kê mọi bài đã đăng (`LessonsAdminService.classLessons(classId)` → `GET /content/admin/classes/:classId/lessons`) kèm nút mở/đóng từng bài (`openForClass`/`closeForClass` → `POST/DELETE .../lessons/:id/open[/:classId]`); chỉ khoá đúng dòng đang xử lý (`togglingLessonId`), không khoá cả bảng. Kiểu mới `ClassLessonRow`/`LessonOpeningRow`/`OpenLessonRequest` re-export từ `@attendx/shared-types` giống các model khác (`core/models/lesson-import.model.ts`, `core/models/requests/open-lesson.request.ts`). **Học sinh không cần đổi gì**: `learning-path`/`lesson-overview` đã tự rỗng/404 đúng cách khi bài chưa mở nhờ `StateBlock`/`contentErrorMessage` có sẵn.
- **Khu admin** (`features/admin/lessons-admin/`, chữ cứng tiếng Việt như các màn admin khác): `/admin/lessons` (danh sách, đăng/ẩn, xoá) và `/admin/lessons/import`. Import cả thư mục: `folder-reader.ts` (kéo-thả `webkitGetAsEntry` — phải lấy entry ĐỒNG BỘ trong handler `drop`; hoặc `<input webkitdirectory>`; ghi lại `lesson.json` qua File System Access chỉ Chromium), `folder-scanner.ts` (hàm thuần: phân loại JSON theo NỘI DUNG — chỉ còn `lesson`/`words`, KHÔNG còn phân loại "audio-map"; thư mục chứa `lesson.json` = một bài; gộp `words.json` + `all-words.json`; gửi nguyên mọi file dưới thư mục bài, server tự ghép audio theo tên), `import-session.ts` (quét → `plan` → tải file 3 luồng có thử lại → `commit`; bài này lỗi không kéo bài khác). Cấu trúc thư mục mong đợi (khớp `docs/hsk3-l01` — **đổi 2026-09-27, không còn `audio-map.json`**): `output/hsk1-lNN/{lesson.json, words.json, slides.pptx, audio/*.mp3}`, tuỳ chọn thêm `output/all-words.json`. Audio ghép theo TÊN FILE (`-p<N>` đoạn hội thoại, `-t<N>` bản ghi khác, xem `apps/api/.claude/CLAUDE.md` § 10) — không còn field `audioMap`/`audioMapDir` trong `ImportBundle`. Đích upload (`folder`/`name`) do server trả trong `plan` và client gửi lại đúng như vậy.
- **Đã kiểm chứng (2026-09-27)**: Chromium thật (Playwright) trên Postgres tạm + API giả Cloudinary — kéo thư mục `docs/hsk3-l01` THẬT (4 đoạn hội thoại + 1 bản ghi ngữ âm: 5/5 mp3 khớp đúng theo tên file, không cần audio-map; pptx điền đúng): plan đúng ra báo lỗi 2 từ vựng thật sự thiếu trong `words.json` của bài (dữ liệu mẫu chưa đủ, không phải lỗi code) → vá tạm ở tầng request (không sửa file thật) để đi tiếp: nhập → `media.audio[].url`/`passages[].audioUrl`/`media.pptxUrl` điền đúng → `lesson_assets` ghi đủ 5 audio + 1 pptx → đăng. Đợt trước (2026-09-26, `docs/hsk1-l01` với `audio-map.json` — nay đã xoá): 9/9 mp3, học sinh thấy bài + thẻ PowerPoint, đi hết 6 dạng bài tập, luyện viết copy/identify, tải gói offline rồi chặn mạng vẫn mở được từ vựng từ IndexedDB. **Chưa thử**: kéo-thả thật bằng chuột (mới thử đường `<input webkitdirectory>`), Safari/Firefox, Cloudinary thật (giới hạn 10 MB/file gói free có thể chặn pptx/mp3 lớn), CORS của Cloudinary khi tải mp3 vào IndexedDB.

## Việc còn dang dở / vấn đề đã biết

1. ~~`bun run lint` còn lỗi~~ — **đã sạch (2026-09-19)**: `eslint "src/**/*.{ts,html}"` = 0 lỗi (đã sửa 41 lỗi `label-has-associated-control` ở 11 template + import `Router` thừa; con số "≈ 49" ghi trước đó là sai). Script `lint` quét cả `.html` nên không tái phát.
2. **Chưa kiểm chứng**: micro thật và ngưỡng chấm phát âm (`WRONG_TONE_CAP`, 4 nửa cung, `MIN_RMS` — đã có chế độ `?debug=1` + `tone:calibrate` nhưng **chưa có mẫu giọng thật**); iOS Safari (TTS, mic, kéo-thả chạm, IndexedDB/blob audio, dọn dữ liệu sau 7 ngày); triển khai thật trên Vercel (SW mới chạy trên máy chủ tĩnh cục bộ — cần xác nhận `ngsw-worker.js`/`ngsw.json` không bị rewrite nuốt); luồng cập nhật `VERSION_READY`; khả năng cài PWA thật (biểu tượng là placeholder); lỗi hết dung lượng thật. Danh sách kiểm thử cho người thử: `../../docs/kiem-thu-thiet-bi-that.md`.
3. **Đồng bộ tiến độ mới được kiểm với API/DB cục bộ**, chưa với Render + Neon thật (migration `learning_states` chưa chạy trên Neon — xem `../api/.claude/CLAUDE.md` nợ #8). Chưa có màn giáo viên xem tiến độ học của học sinh. Dữ liệu chỉ nằm trên thiết bị nếu người dùng tắt đồng bộ hoặc chưa đăng nhập được.
4. **Nội dung HSK do AI soạn, chưa có giáo viên rà** (pinyin/nghĩa/ví dụ). `bun run content:review` đã xuất bảng CSV (213 dòng) để giáo viên đánh dấu — kết quả trả về sẽ được áp vào JSON. **Không soạn thêm HSK 2–9** cho tới khi HSK 1 được rà (tránh nhân đôi khối lượng cần rà). Dữ liệu nét chữ theo Arphic Public License cần rà pháp lý.
5. Dark mode màn cũ là remap (`legacy-dark.css`). Quét axe-core 2026-09-19 (34 màn × 3 độ rộng × 2 giao diện) cho **0 vi phạm tương phản** sau khi làm đậm token giao diện SÁNG (`--fg-muted` #475569, `--fg-subtle` #5b6b82, `--tone-5` #5b6b82 và vài class cũ `text-slate-400`, `text-amber-600`; dark mode không có lỗi nào từ đầu) — nhưng vẫn cần rà mắt khi sửa màn cũ.
6. Signal Forms (`@angular/forms/signals`) là API experimental; nâng Angular minor có thể breaking.
7. Phân trang server đã xác nhận cho: mọi màn admin, `exam-list`, `document-list` (lọc loại ở server). **Chưa xác nhận** các màn học sinh còn lại (`schedules`, lịch sử điểm danh…) có phân trang server hay tải hết rồi lọc client.
8. Khu lớp học/admin vẫn tiếng Việt cứng (chưa i18n); nhãn nút huỷ chưa thống nhất ("Huỷ" ở `ConfirmHost`, "Hủy" ở modal cũ).
9. CI có ở gốc repo (`.gitlab-ci.yml`, chưa chạy trên GitLab thật). Test màn hình (component) còn ít — có cho `exam-list`, `exam-take`, `exam-form-modal`, `exam-attempts-panel`, `question-import*`, `users-admin`, `calibration*`, nhưng phần lớn màn khu lớp học (check-in, roster, schedules-admin, documents-admin…) vẫn chưa có. Kịch bản trình duyệt thật chưa nằm trong repo (xem § Kiểm thử).
10. **Deploy**: API phải lên **trước** web (3 endpoint danh sách đổi hình dạng); FE cũ không xoá cưỡng bức được lớp/topic còn dữ liệu (không gửi `force`) cho tới khi FE mới lên.

## Bàn giao backend (phần học tiếng Trung — nội dung vẫn FE-first)

**Đã có**: đồng bộ tiến độ (`GET/PUT /learning/state`, kho JSON có phiên bản theo user — xem § "Đồng bộ tiến độ"). **Chưa có**: nội dung học trên backend/CMS, SRS/streak/huy hiệu dạng bảng riêng (hiện chỉ nằm trong khối JSON mờ), upload âm thanh, màn giáo viên xem tiến độ.

Khi làm nội dung học trên backend, entity phản chiếu đúng các block ở `models/learning/content.model.ts`: `Word`, `Lesson` + block, `Asset` (cần object storage — API hiện không có upload); đổi `StaticContentService` → `HttpContentService` (thêm provider ở `app.config.ts`). Nếu muốn truy vấn/thống kê tiến độ phía server thì phải tách khối JSON thành bảng thật (`SrsCard`/`ReviewLog`, `LessonProgress`…) — khi đó `learning_states` chỉ còn là bản sao lưu. **Không tái dùng module `Exam` nguyên trạng cho thi thử**: các lỗi toàn vẹn cũ của `submit()` đã vá (2026-09-19: transaction, đáp án phải thuộc đúng câu, không trùng câu, kiểm học sinh thuộc lớp, nhiều lượt), nhưng vẫn thiếu duration/skill/audio/`startedAt` và gắn cứng với lớp học. Migration mới phải ghi DEFAULT tường minh (`uuid_generate_v4()`, `now()`) và **không sửa migration đã chạy** (xem root CLAUDE.md).

## Đợt 2 — đã triển khai 2026-09-19 (thiết kế chốt 2026-07-30)

Phía API ở `../api/.claude/CLAUDE.md` § "Đợt 2 — đã triển khai". Phía FE, viết trên UI kit `shared/ui` (mẫu chuẩn là `classes-admin`):

1. **`exam-list`/`exam-take`** (học sinh): danh sách phân trang với nhãn theo `availability` ("Còn n lượt", "Chưa mở", "Đã đóng", "Hết lượt"); làm bài có **xác nhận trước khi nộp** (nêu số câu bỏ trống), chặn nộp khi `availability !== 'open'`, hiện lịch sử các lượt (`mySubmissions[]`) và nút **"Làm lại"** khi còn lượt.
2. **`exams-admin`** + **`exam-detail`** (route `/admin/exams/:id`, 3 tab Câu hỏi/Lượt làm bài/Chấm bài): danh sách có phân trang/tìm kiếm/lọc lớp; `exam-form-modal` tạo và **sửa** đề (tiêu đề, mô tả, topic, `maxAttempts`, `openAt`/`closeAt`); `exam-attempts-panel` (học sinh × đã dùng/tối đa/điểm cao nhất, nút **Mở lại** có xác nhận); `question-import-dialog` (chọn `.csv/.json/.xlsx` → phân tích ở trình duyệt bằng `import()` nạp lười → **bảng xem trước có lỗi từng dòng** → xác nhận → `POST …/questions/bulk`; có nút tải file mẫu). CSV: `type,content,points,optionA..optionF,correct` (`correct` là chữ cái A–F); tự nhận dấu `;` của Excel tiếng Việt, hiểu BOM/CRLF/ngoặc kép; JSON: mảng đúng hình `CreateExamQuestionDto`.
3. **`topics-admin`**: phân trang + tìm kiếm; xoá topic còn dữ liệu → xác nhận 2 bước kèm số liệu.
4. **`users-admin`** (`admin/users`): danh sách phân trang/tìm kiếm/lọc vai trò + modal tạo học sinh → hiện **mật khẩu tạm một lần** với nút sao chép và cảnh báo "không xem lại được".
5. **`class-detail`** (`/admin/classes/:id`): 3 tab Học sinh (thêm bằng UserPicker, gỡ, phân trang) · Lịch học (`schedules?classId=`, link tới roster) · Điểm (`points/all?classId=`); tab chỉ tải khi mở lần đầu. Thay modal "Quản lý học sinh" cũ của `classes-admin`.
6. **Nền dùng chung**: `pagedList`, `fetchAllPages`, `UserPicker`, `deleteWithCascadeConfirm`, `ConfirmFallback`, `apiErrorMessage` đọc `dependents`, `date.util`; `UsersService.list()` giờ trả `Paginated<User>` (và `listAll(role)` bọc `fetchAllPages` cho dropdown, vd giảng viên ở `schedules-admin`); `PointsService.topics()`/`allTopics()` và `ExamsService.list()` cũng phân trang. Mọi nơi gọi cũ đã được cập nhật theo.
7. **Nhãn input + lint**: sửa 41 lỗi label ở 11 template, script `lint` quét `.html`.

Quyết định đã chốt: reopen cấp thêm 1 lượt; mật khẩu học sinh tự sinh; trang chi tiết lớp dùng tab; import chỉ thêm câu hỏi vào đề có sẵn, đọc file ở trình duyệt (không upload lên API); điểm khi làm lại = lượt cao nhất.

## 6 tính năng lớp học — đã triển khai 2026-07-30

Phần FE của 6 tính năng backend (lớp học, lịch theo lớp, online/offline, roster, cron vắng mặt, đề kiểm tra). Vài điểm khi sửa các màn này:

- **`check-in.ts`**: chỉ hiện buổi `mode === 'online'`; `POST /attendance/check-in` **không kèm `status`**. Nếu BE trả 400 có chữ "lý do" → `reasonRequired = true`, tô đỏ ô ghi chú. Buổi có `meetingLink` có thêm nút "Tham gia lớp học" (mở tab mới) tách khỏi hành động điểm danh.
- **`schedules-admin`**: `classId`/`mode`; `meetingLink` chỉ hiện khi `mode === 'online'` (ví dụ đầu tiên trong repo của field ẩn/hiện theo field khác). Buổi offline có nút mở `admin/attendance-roster/:scheduleId`.
- **`attendance-roster`**: đọc `scheduleId` qua `route.snapshot.paramMap`; `GET /schedules/:id/roster`; mỗi dòng có status + note + Lưu → `PUT /attendance/:id` nếu đã có `attendance`, không thì `POST /attendance/manual`.
- **`classes-admin`**: list phân trang + `Modal` tạo/sửa, mỗi dòng có link vào `/admin/classes/:id` (thay modal "Quản lý học sinh" cũ — xem § "Đợt 2").
- **`exam-list` + `exam-take`** (học sinh): `GET /exams` (phân trang) kèm `mySubmission` (lượt gần nhất), số lượt và `availability`; `GET /exams/:id` kèm `mySubmissions[]` (mọi lượt, có `answers[]`) → `exam-take` quyết định hiện form làm bài (`availability === 'open'` và chưa có lượt nào) hay kết quả/lịch sử; "Làm lại" bật lại form khi còn lượt.
- **`exams-admin`**: danh sách + `exam-form-modal`; chi tiết đề là **route riêng** `/admin/exams/:id` (`exam-detail-admin` + 3 panel `exam-questions-panel`/`exam-attempts-panel`/`exam-grading-panel`) — trước đây là toggle list ↔ chi tiết bằng signal `selectedExam` trong một file ~350 dòng. Câu MC có mảng `options` động (radio chọn đáp án đúng — **đúng 1 đáp án**, server ép). Chấm bài: chọn submission → lọc câu essay → nhập điểm (≤ điểm tối đa của câu) → `PUT …/grade`; chấm lại được. `ExamQuestion.options` gõ kiểu union theo phần tử; dùng `isOptionCorrect()` để truy cập `isCorrect` an toàn kiểu.
- Mọi request model mới khớp DTO backend field-for-field (`forbidNonWhitelisted`) — đối chiếu `apps/api/src/{classes,exams,attendance,schedules}/dto/`.
