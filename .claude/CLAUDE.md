# Attendance — Monorepo (Turborepo + Bun)

Monorepo **AttendX**: hệ thống lớp học/điểm danh (api + khu quản trị) và — từ 2026-09 — web **học tiếng Trung theo HSK 3.0** dành cho học sinh. Gồm hai app:

| Workspace | Thư mục | Công nghệ | Cổng |
|---|---|---|---|
| `attendance-api` | [apps/api/](apps/api/) | NestJS 11 + TypeORM + PostgreSQL + JWT | 3000 |
| `attendance-web` | [apps/web/](apps/web/) | Angular 21 + SSR + Tailwind 4 (zoneless) + PWA/offline | 4200 |

Tài liệu chi tiết từng app nằm ở `apps/api/.claude/CLAUDE.md` và `apps/web/.claude/CLAUDE.md`.

> **Yêu cầu Node ≥ 20.19** (Angular CLI từ chối Node 18). Có `.nvmrc` ghi `20.19.5` — chạy `nvm use` trước khi làm việc.
> Package manager là **bun 1.3.14**, không dùng npm/yarn trong repo này.

## Lệnh thường dùng (chạy ở thư mục gốc)

```bash
bun install              # cài dependency cho toàn bộ workspace
bun run dev              # chạy song song cả api (3000) và web (4200)
bun run dev:api          # chỉ backend
bun run dev:web          # chỉ frontend
bun run build            # build cả hai, có cache của turbo
bun run test             # test cả hai
bun run lint             # lint api và web (cả hai đều có script `lint` chạy `--fix` → SỬA FILE THẬT)
bun run clean            # xoá dist/.turbo/node_modules
```

Chạy lệnh cho riêng một app: `bunx turbo run <task> --filter=attendance-web`, hoặc `cd apps/web && bun run <script>`.

## Cấu trúc

```
attendance/
├── package.json          # workspaces ["apps/*"], scripts turbo, trustedDependencies
├── turbo.json            # định nghĩa task build/dev/test/lint/format/clean
├── bun.lock              # lockfile DUY NHẤT của cả repo
├── .nvmrc                # 20.19.5
├── .gitignore
└── apps/
    ├── api/              # NestJS — có .claude/CLAUDE.md riêng
    └── web/              # Angular — có .claude/CLAUDE.md riêng
```

## Turborepo

Task định nghĩa trong [turbo.json](turbo.json):

| Task | Cache | Ghi chú |
|---|---|---|
| `build` | có, `outputs: dist/**` | `dependsOn: ["^build"]` — sẵn sàng cho package dùng chung sau này |
| `dev` | không | `persistent: true` |
| `start` | không | `dependsOn: ["build"]`, persistent |
| `test` | có | không khai báo outputs (test không sinh artifact) |
| `test:cov` | có, `outputs: coverage/**` | |
| `lint` / `format` / `clean` | | |

Hai app **chưa phụ thuộc nhau** nên `^build` hiện chưa kích hoạt gì; nó có sẵn để khi tách package dùng chung (ví dụ `packages/shared-types` chứa model dùng chung giữa API và Web) thì thứ tự build tự đúng.

Turbo cache nằm ở `.turbo/`. Build lần hai không đổi code sẽ ra `>>> FULL TURBO`.

## Đặc thù của bun ở repo này

- **Bun 1.3 dùng isolated install mặc định** (giống pnpm): `node_modules/.bun/` là store, mỗi workspace chỉ thấy dependency mà nó **khai báo tường minh**. Không còn hoisting như yarn/npm.
  → Hệ quả: **phantom dependency sẽ báo lỗi build**. Đúng vấn đề này đã xảy ra khi gộp: `apps/api/src/auth/auth.module.ts` import `StringValue` từ `ms`, nhưng api không khai báo `ms`/`@types/ms` — trước đây yarn hoist sẵn nên chạy được. Đã sửa bằng cách thêm `@types/ms` vào devDependencies của api.
  → Khi thêm import mới mà báo "Cannot find module", hãy khai báo nó vào `package.json` của chính app đó thay vì tìm cách hoist.
- **Bun chặn postinstall script mặc định.** Các package cần chạy script cài đặt phải liệt kê trong `trustedDependencies` ở `package.json` gốc. Hiện có: `bcrypt` (native addon của api), `esbuild`, `@nestjs/core`, `@parcel/watcher`, `lmdb`, `msgpackr-extract`, `unrs-resolver`. Thêm dependency native mới mà cài xong không chạy được thì kiểm tra danh sách này trước.
- Lockfile duy nhất là `bun.lock` ở gốc. **Không** tạo lại `yarn.lock` hay `package-lock.json` trong `apps/*` — chúng đã bị xoá khi gộp.
- `bun run <script>` tôn trọng shebang `#!/usr/bin/env node`, nên Angular CLI và Nest CLI vẫn chạy bằng Node chứ không phải runtime của bun. Đây là lý do vẫn cần Node ≥ 20.19.

## Lịch sử git & quan hệ với hai repo cũ

Repo này được tạo mới rồi kéo hai repo cũ vào bằng `git subtree`, **giữ nguyên toàn bộ lịch sử** (22 commit):

```
7fcae79 chore: khởi tạo monorepo turborepo với bun workspaces
ca2dd7d Add 'apps/api/' from commit '6d7fc29...'   ← 18 commit của attendance-api
00ff17d Add 'apps/web/' from commit 'be0483a...'   ←  2 commit của attendance-fe
```

Hai repo cũ vẫn còn nguyên tại `../attendance-api` và `../attendance-web` với remote GitLab riêng, **không bị đụng tới**. Chúng giờ là bản đóng băng — mọi thay đổi mới làm ở monorepo này.

Nếu cần đồng bộ ngược về repo cũ:

```bash
git subtree push --prefix=apps/api git@gitlab.com:tranhuynhtanphat/attendance-api.git main
git subtree push --prefix=apps/web git@gitlab.com:tranhuynhtanphat/attendance-fe.git main
```

Repo monorepo **chưa có remote** — cần tạo repo GitLab mới rồi `git remote add origin <url>`.

## Lộ trình tính năng mới — 6 tính năng, đã triển khai 2026-07-30

Chốt thiết kế cùng người dùng ngày 2026-07-27, **đã viết code** ngày 2026-07-30 (backend + frontend đầy đủ, chạy thử qua Swagger/curl và build FE thành công):

1. Lớp học (`Class`) — học sinh có thể thuộc **nhiều** lớp (quan hệ nhiều-nhiều, bảng `class_students`).
2. Lịch học gắn với 1 lớp cụ thể; học sinh chỉ thấy lịch của (các) lớp mình thuộc.
3. Lịch học có 2 loại **online**/**offline**. Online có link, học sinh tự bấm "Tham gia" — trong 5 phút đầu tính đúng giờ, sau đó tính đi trễ (bắt buộc nhập lý do), quá giờ kết thúc buổi thì từ chối điểm danh.
4. Offline **không có nút tự điểm danh** — admin điểm danh tay qua màn danh sách lớp (roster) cho từng buổi học.
5. Học sinh không điểm danh (cả online lẫn offline) được 1 **cron job** (`@nestjs/schedule`, mỗi 5 phút) quét sau khi buổi học kết thúc, tự tạo bản ghi điểm danh trạng thái "vắng mặt" thật trong DB.
6. Đề kiểm tra (`Exam`) — trắc nghiệm (chấm tự động) và tự luận (admin chấm tay), 1 đề gắn nhiều topic và ngược lại; chấm xong tự tạo bản ghi vào bảng điểm (`points`).

Chi tiết entity/endpoint/màn hình ở `apps/api/.claude/CLAUDE.md` § "Chức năng đã xây dựng" và `apps/web/.claude/CLAUDE.md`. Đã dựng **hệ thống migration TypeORM thật** kèm theo (xem mục dưới) thay cho `synchronize: true` cũ.

### Migration TypeORM — thay thế `synchronize: true`

`apps/api` giờ dùng migration thật thay vì tự động đồng bộ schema:

```bash
cd apps/api
bun run migration:generate -- src/migrations/TenMoTa   # sinh migration từ diff entity vs DB (tự build trước)
bun run migration:run                                   # build + chạy migration còn thiếu
bun run migration:revert                                # rollback migration gần nhất
```

`app.module.ts` đặt `migrationsRun: true` — app tự chạy migration còn thiếu mỗi lần khởi động (dev lẫn prod), không còn cảnh "quên đồng bộ" như sự cố quên mật khẩu trước đây. CLI (`migration:generate`/`run`/`revert`) chạy trên `dist/` đã build (xem `src/data-source.ts`) vì một số entity dùng import tuyệt đối `src/...` mà `ts-node` không tự resolve được (chỉ `tsc` mới viết lại thành relative khi build) — luôn `bun run build` trước, script đã tự làm việc này.

**Migration đầu tiên** (`1785339168718-CatchUpAttendanceScheduleFkAndDocumentUuid`) là catch-up: đưa Neon prod bắt kịp 2 thay đổi đã có sẵn ở local (`Attendance.schedule` FK thật, `Document.id` uuid) — cần backup + review tay trước khi áp dụng (xem comment đầu file migration). **Migration thứ hai** (`1785340045100-AddClassesSchedulesExtensionsAndExams`) tạo toàn bộ bảng/cột cho 6 tính năng mới.

> **QUY TẮC: không bao giờ sửa một migration đã chạy.** TypeORM ghi tên class migration vào bảng `migrations` và từ đó **bỏ qua vĩnh viễn** — sửa nội dung file cũ là no-op thầm lặng, deploy xong tưởng đã vá nhưng DB không đổi gì. Đã mất một vòng deploy prod vì sửa tại chỗ `1785340900000-FixUsersRoleDefault` thay vì viết migration mới. Luôn tạo file mới với timestamp lớn hơn.
>
> **Bảng "đời đầu" trên Neon thiếu DEFAULT (2026-07-30)**: các bảng sinh ra từ thời `synchronize: true` (`users`, `attendances`, `topics`, `points`, `schedules`, `documents`) trên Neon **không có** DEFAULT ở nhiều cột dù entity khai báo (local thì có). TypeORM gửi literal SQL `DEFAULT` cho mọi cột nó không set → Postgres không có gì thay → `23502 not-null violation`. Đã làm `/auth/register` chết 2 lần liên tiếp trên prod (`users.role`, rồi `users.created_at`). Vá gọn một lần ở migration `1785419260528-RestoreLegacyTableDefaults` (quét toàn bộ default của các bảng đời đầu). Lưu ý `@CreateDateColumn`/`@UpdateDateColumn` **phụ thuộc thật sự** vào default của DB — không có cách vá phía code cho hai cột này (khác với `role`, đã set tường minh trong `UsersService.create`). Gặp `23502` mới ở bảng đời đầu thì nghi thiếu DEFAULT trước khi nghi lỗi app.
>
> **Sự cố đã xảy ra (2026-07-30) khi deploy lên Render/Neon**: `ALTER TABLE schedules ADD "mode" ... NOT NULL` fail với lỗi `23502` vì bảng `schedules` trên Neon đã có dữ liệu (không có DEFAULT cho cột mới). Vì `migration:run` mặc định chạy tất cả migration đang chờ trong 1 transaction, migration fail đã tự rollback — Neon không bị kẹt ở trạng thái nửa vời. **Đã vá**: migration giờ thêm cột `mode` nullable trước, `UPDATE ... SET mode = 'offline' WHERE mode IS NULL` backfill cho các buổi học có sẵn, rồi mới `ALTER COLUMN mode SET NOT NULL`. Đồng thời phát hiện thêm: `schedule.class` có thể `null` với các buổi học tạo trước khi có tính năng lớp học (cột `class_id` chỉ nullable, không backfill được vì không biết gán lớp nào) — cron quét vắng mặt (`attendance-sweep.service.ts`) và endpoint roster (`GET /schedules/:id/roster`) đã được thêm guard bỏ qua/báo lỗi rõ ràng thay vì crash khi gặp buổi học không có lớp.

## Tra cứu nhanh hiện trạng (đối chiếu mã 2026-09-19)

- **Backend**: 9 module NestJS (8 feature + Mail), **50 endpoint** nghiệp vụ, **14 bảng** (12 entity + 2 bảng nối `class_students`, `exam_topics`), 4 migration. Quan hệ, luật xoá và luồng request: `apps/api/.claude/CLAUDE.md` § "Kiến trúc module & luồng request" và § "Bảng nối, quan hệ và luật xoá".
- **Frontend**: hai khu — học tiếng Trung (cục bộ, không gọi API) và lớp học/quản trị (gọi API). Use case theo tác nhân: `apps/web/.claude/CLAUDE.md` § "Use case theo tác nhân".
- **Bẫy ở mức dữ liệu (đã xác minh)**: xoá `topics` xoá luôn `schedules` + `points` gắn với nó, xoá `classes` xoá luôn `schedules` + `exams` (và bài nộp) — service không chặn; DB **không có UNIQUE** cho (học sinh, buổi học) và (đề, học sinh), chống trùng chỉ ở service; `documents.topic` là chuỗi tự do (không FK); `schedules.class_id` nullable (buổi học cũ).
- **Đã sửa cho khớp mã**: `Document.id` là uuid (không còn int); danh sách migration đủ 4 file; `apps/api/ERD.md` **vẫn lỗi thời**; `exams-admin` chưa có nút sửa đề.

## Đợt làm lại giao diện học sinh — HSK 3.0 (2026-09-18 → 2026-09-19)

Phía học sinh của `apps/web` đã đổi từ công cụ điểm danh thành web học tiếng Trung; khu lớp học/admin **giữ nguyên** (nav "Lớp học của tôi" cho học sinh). Chi tiết kiến trúc, quy ước và cảm quan kỹ thuật ở `apps/web/.claude/CLAUDE.md` § "Kiến trúc học tập"; kế hoạch + nhật ký từng phase ở `~/.claude/plans/y-l-y-u-c-u-quizzical-frog.md` (file cá nhân).

**Đã làm (Phase 0–5):** design tokens + dark mode + i18n vi/en; lộ trình, từ vựng, ngữ pháp, hội thoại, luyện viết (hanzi-writer), 4 dạng bài tập, ôn tập SRS, dashboard/thống kê/huy hiệu, thi thử, luyện phát âm (phân tích cao độ trên trình duyệt), PWA + học offline (tải theo bài).

**Quyết định đã chốt với người dùng:** (1) màn cũ của học sinh giữ URL, gom nhóm phụ; (2) **FE-first, dữ liệu mẫu, không đụng backend** — nội dung là JSON tĩnh sau `ContentService`, tiến độ/SRS/cài đặt ở `localStorage`; (3) phát hành đầu gồm cả bốn nhóm (nền tảng+bài học · ôn tập/luyện tập · dashboard+thi thử · phát âm+offline); (4) chấm phát âm bằng phân tích cao độ trên trình duyệt (Web Speech API không có cao độ).

**Backend chưa làm gì cho phần này** — API hiện không có entity nội dung HSK, SRS, streak, upload. Danh sách cần làm và cảnh báo về module `Exam` ở `apps/web/.claude/CLAUDE.md` § "Bàn giao backend". `git diff` xác nhận đợt này **không có thay đổi nào trong `apps/api`**.

**Điều phải biết trước khi phát hành thật:** nội dung mẫu do AI soạn (cần giáo viên tiếng Trung rà pinyin/nghĩa/ví dụ); dữ liệu nét chữ theo **Arphic Public License** (cần rà pháp lý); điểm phát âm chỉ là tham khảo và **ngưỡng chấm chưa hiệu chỉnh trên giọng người thật**; chưa thử trên iOS Safari, chưa xác nhận service worker trên Vercel thật; biểu tượng PWA (汉) và tên "AttendX" là placeholder. Danh sách đầy đủ ở `apps/web/.claude/CLAUDE.md` § "Việc còn dang dở".

**Tương tác với đợt 2 bên dưới:** các hạng mục FE của đợt 2 (`users-admin`, `class-detail`, phân trang…) chưa code — làm SAU khi commit đợt làm lại này và viết trên UI kit mới `shared/ui`. Đợt làm lại đã thêm dependency `@angular/cdk`, `hanzi-writer`, `@angular/service-worker`, devDependency `hanzi-writer-data` (và cập nhật `bun.lock`).

## Kế hoạch mở rộng đợt 2 — chốt thiết kế 2026-07-30, CHƯA viết code

Chốt cùng người dùng ngày 2026-07-30 (sau khi 6 tính năng đợt 1 đã deploy), gồm 6 hạng mục tiếp theo. Chi tiết kỹ thuật đầy đủ ở `apps/api/.claude/CLAUDE.md` § "Kế hoạch mở rộng đợt 2" và `apps/web/.claude/CLAUDE.md` § "Kế hoạch mở rộng đợt 2".

1. Đề kiểm tra hỗ trợ **nhiều lượt làm bài** (`maxAttempts` do giáo viên đặt khi tạo đề) — hết lượt hoặc quá `closeAt` sẽ khóa; chỉ admin mới "mở lại" được (cấp thêm đúng 1 lượt, không xoá lịch sử nộp bài cũ); lượt được cấp thêm bỏ qua check `openAt`/`closeAt`. UI đánh dấu rõ đã làm/còn lượt.
2. Mọi input bắt buộc phải có `<label>` hoặc `placeholder` rõ nghĩa — vá nợ cũ ở phần tạo câu hỏi trong `exams-admin.html` (hiện chỉ có placeholder).
3. Filter/search/pagination cho **toàn bộ** màn danh sách — bổ sung cho `exams-admin`, `topics-admin` (hiện tải hết không phân trang) và màn `users-admin` mới (mục 4).
4. Admin (giáo viên) tạo được tài khoản cho học sinh — `POST /users` mới, hệ thống tự sinh mật khẩu ngẫu nhiên, trả về 1 lần trong response (không gửi email).
5. Câu hỏi đề kiểm tra nhập được bằng file CSV/JSON/Excel (thư viện `xlsx`) — **chỉ dùng để thêm câu hỏi vào 1 đề đã tạo sẵn**, không tạo đề mới từ file.
6. Trang chi tiết lớp học (`/admin/classes/:id`, 3 tab: Học sinh/Lịch học/Điểm) — thay modal "Quản lý học sinh" hiện tại; cần thêm filter `classId` cho `GET /schedules` và `GET /points/all` ở backend (hiện chưa lọc được theo lớp).

Quyết định đã chốt: reopen cấp thêm 1 lượt (không reset); mật khẩu học sinh do hệ thống tự sinh; trang chi tiết lớp dùng tab thay vì modal; import chỉ thêm câu hỏi vào đề có sẵn, không tạo đề mới.

## Vấn đề đã biết

1. ~~`bun run lint` fail — 11 lỗi + 2 cảnh báo~~ — vẫn còn nguyên trạng (không phải do 6 tính năng mới; các file mới đều lint sạch). Chi tiết ở `apps/api/.claude/CLAUDE.md`.
2. **`apps/web` CÓ ESLint** (`eslint.config.mjs`) và script `lint` (`eslint "src/**/*.ts" --fix`, chỉ quét `.ts`). Hiện còn **1 lỗi có sẵn từ trước** (`Router` thừa ở `attendance-roster.ts`); chạy `npx eslint src/app` để kiểm cả template a11y (≈ 49 lỗi `label-has-associated-control` ở template admin/auth cũ). Ghi chú cũ "chưa có ESLint" là **sai**.
3. **`apps/api/.env` không nằm trong git** (bị `.gitignore`), đã được copy tay từ repo cũ sang khi gộp. Máy khác clone về phải tự tạo từ `apps/api/.env.example`.
4. Chưa có `packages/` dùng chung. Model của API và interface của Web đang định nghĩa trùng nhau hai nơi — ứng viên tốt nhất để tách thành `packages/shared-types` sau này.
5. Chưa cấu hình remote cache của Turborepo (đang `Remote caching disabled`), chưa có CI.
6. ~~2 migration mới (catch-up + 6 tính năng) chưa chạy trên Neon prod~~ — **đã chạy trên Neon** (2026-07-30), nhưng **tự động qua `migrationsRun: true` khi deploy Render**, không qua quy trình backup + review tay như kế hoạch. Suy ra gián tiếp: app boot và phục vụ request được, mà `migrationsRun` chạy migration còn thiếu ngay trong `DataSource.initialize` → nếu migration lỗi thì boot đã fail. **Nên xác minh lại bằng tay** trên Neon (`SELECT * FROM migrations`), đặc biệt là migration catch-up đổi `documents.id` từ int sang uuid trên bảng có dữ liệu thật.
