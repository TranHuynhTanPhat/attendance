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
bun run lint:check       # như `lint` nhưng KHÔNG sửa file — dùng cho CI và trước khi commit
bun run typecheck        # tsc --noEmit (api, gồm cả spec — nơi `contract.spec.ts` kiểm hợp đồng với shared-types); shared-types tự build trước
bun run clean            # xoá dist/.turbo/node_modules
```

Chạy lệnh cho riêng một app: `bunx turbo run <task> --filter=attendance-web`, hoặc `cd apps/web && bun run <script>`.

## Cấu trúc

```
attendance/
├── package.json          # workspaces ["apps/*", "packages/*"], scripts turbo, trustedDependencies
├── turbo.json            # định nghĩa task build/dev/test/lint/lint:check/typecheck/format/clean
├── .gitlab-ci.yml        # CI: lint:check + typecheck + test + build qua turbo
├── bun.lock              # lockfile DUY NHẤT của cả repo
├── .nvmrc                # 20.19.5
├── .gitignore
├── packages/
│   └── shared-types/     # @attendx/shared-types — kiểu dùng chung API ↔ Web (chỉ kiểu, build ra dist/*.d.ts)
└── apps/
    ├── api/              # NestJS — có .claude/CLAUDE.md riêng
    └── web/              # Angular — có .claude/CLAUDE.md riêng
```

## Turborepo

Task định nghĩa trong [turbo.json](turbo.json):

| Task | Cache | Ghi chú |
|---|---|---|
| `build` | có, `outputs: dist/**` | `dependsOn: ["^build"]` — `shared-types` build trước mọi app |
| `dev` | không | `persistent: true` |
| `start` | không | `dependsOn: ["build"]`, persistent |
| `test` | có | không khai báo outputs (test không sinh artifact) |
| `test:cov` | có, `outputs: coverage/**` | |
| `lint:check` / `typecheck` | có | `dependsOn: ["^build"]` (cần `dist/*.d.ts` của shared-types) |
| `lint` / `format` / `clean` | | `lint` `dependsOn: ["^build"]`; `lint` chạy `--fix` nên **không dùng cho CI** |

`dev`, `test`, `test:cov` cũng `dependsOn: ["^build"]` vì mọi app import kiểu từ `@attendx/shared-types` qua `dist/`. Chạy lệnh trực tiếp trong một app (`cd apps/web && bun run dev`) mà chưa build package chung thì lỗi "Cannot find module '@attendx/shared-types'" — chạy `bun run build --filter=@attendx/shared-types` (hoặc `cd packages/shared-types && bun run build`) trước.

Hai app **không phụ thuộc nhau** nhưng cùng phụ thuộc `packages/shared-types` (xem mục riêng ở dưới), nên `^build` có việc thật để làm.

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

Remote `origin` = `git@gitlab.com:tranhuynhtanphat/attendance.git`; CI ở [.gitlab-ci.yml](.gitlab-ci.yml).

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

> **Ba migration của đợt hoàn thiện 2026-09-19 — CHƯA chạy trên Neon** (Render tự chạy khi deploy; migration lỗi ⇒ API không lên):
> - `1785500000000-AddUniqueAttendancePerScheduleAndCleanOrphanSubmissions`: thêm `UNIQUE (user_id, schedule_id)` cho `attendances` — **xoá bản điểm danh trùng** (giữ dòng sớm nhất) và xoá bản nộp bài mồ côi (`submitted` mà không có câu trả lời nào). `down` chỉ gỡ ràng buộc, **dòng đã xoá không khôi phục được**. Trước khi deploy chạy 2 câu SELECT ở header file để biết nó sẽ xoá bao nhiêu.
> - `1789818500515-AddExamAttemptsAndPointExam`: `exams.max_attempts`, `exam_submissions.attempt_number` (đánh số lại các bản nộp trùng theo `submitted_at` rồi thêm UNIQUE — không xoá bản nộp nào), bảng `exam_attempt_grants`, `points.exam_id` (+ backfill best-effort). Mọi cột mới có DEFAULT tường minh.
> - `1789823363209-CreateLearningStates`: bảng `learning_states`.
>
> Khuyến nghị: `pg_dump` Neon → khôi phục vào Postgres local → `bun run migration:run` thử trước. Sau deploy xác minh `SELECT name FROM migrations ORDER BY id` (phải đủ 7 dòng). Đã thử up/down/up trên Postgres tạm (migration `1789818500515` còn được thử trên bản sao có bản nộp trùng cố ý) và `migration:generate` báo "No changes" (không lệch schema).

## Tra cứu nhanh hiện trạng (đối chiếu mã 2026-09-19, sau đợt hoàn thiện)

> Cả khối này là ảnh chụp tại 2026-09-19; các đợt sau (nội dung HSK trong CSDL, "mở bài học cho lớp") không cập nhật lại toàn bộ số liệu bên dưới, chỉ dòng **Backend** ngay sau đây đã được sửa lại cho khớp mã 2026-09-26 (bảng/migration/module) — endpoint nghiệp vụ và số liệu kiểm chứng khác vẫn giữ nguyên mốc cũ, xem `apps/api/.claude/CLAUDE.md` để có số thật hiện tại.

- **Backend**: 10 module NestJS (9 feature + Mail), **56 endpoint** nghiệp vụ tính tới 2026-09-19 (chưa gồm nội dung HSK/`lesson_openings` thêm sau — chi tiết endpoint từng module ở `apps/api/.claude/CLAUDE.md`), **20 bảng** (18 entity + 2 bảng nối `class_students`, `exam_topics`; gồm `words`/`lessons`/`lesson_assets`/`lesson_openings` thêm 2026-09-26), **11 migration**, 2 cron (quét vắng mặt mỗi 5 phút, dọn token quên mật khẩu 3h sáng). Quan hệ, luật xoá, bảng endpoint và quy ước chống đua: `apps/api/.claude/CLAUDE.md`; sơ đồ ERD dựng từ schema thật: `apps/api/ERD.md`.
- **Frontend**: hai khu — học tiếng Trung (nội dung tĩnh; tiến độ ở máy **và đồng bộ lên tài khoản** qua `/learning/state`) và lớp học/quản trị (gọi API). Use case theo tác nhân: `apps/web/.claude/CLAUDE.md` § "Use case theo tác nhân".
- **Số liệu kiểm chứng**: API 129 unit test / 12 suite (2 test mới là `contract.spec.ts`, đối chiếu 2026-09-26); web 519 test / 57 file, `eslint "src/**/*.{ts,html}"` = 0 lỗi, initial bundle 402,20 kB. Kiểm tra trên API + Postgres thật: 43 (vá toàn vẹn) + 71 (đợt 2) + 22 (đồng bộ) + script đua chấm điểm 80 request song song; Chromium thật: 71 (luồng admin) + 12 (thi thử offline) + 6 (hiệu chỉnh phát âm) + 25 (đồng bộ hai máy); axe-core tương phản 0 vi phạm ở cả hai giao diện.
- **Bẫy ở mức dữ liệu (đã xác minh)**: schema vẫn `CASCADE` — xoá `topics` xoá luôn `schedules` + `points` gắn với nó, xoá `classes` xoá luôn `schedules` + `exams` (và bài nộp); **API chặn bằng 409 kèm `dependents` trừ khi `?force=true`**. UNIQUE đã có cho `(user_id, schedule_id)` ở `attendances` và `(exam_id, student_id, attempt_number)` ở `exam_submissions`; **`points` vẫn không có UNIQUE** (một dòng điểm mỗi (học sinh, đề, topic) chỉ được giữ bằng advisory lock trong `syncBestPoints`). `documents.topic` là chuỗi tự do (không FK); `schedules.class_id` nullable (buổi học cũ).
- **Đã sửa cho khớp mã**: `Document.id` là uuid; đủ 7 migration tính tới 2026-09-19 (11 migration tính tới `lesson_openings`, 2026-09-26 — xem `apps/api/.claude/CLAUDE.md`); `apps/api/ERD.md` viết lại 2026-09-19, mục bổ sung nội dung HSK + mở bài học 2026-09-26; `exams-admin` đã có sửa đề; địa chỉ API production là `attendance-rzaq.onrender.com` (theo `environment.ts`), `attendance-api-mauve.vercel.app` ở tài liệu cũ là địa chỉ đã bỏ.

## Đợt làm lại giao diện học sinh — HSK 3.0 (2026-09-18 → 2026-09-19)

Phía học sinh của `apps/web` đã đổi từ công cụ điểm danh thành web học tiếng Trung; khu lớp học/admin **giữ nguyên** (nav "Lớp học của tôi" cho học sinh). Chi tiết kiến trúc, quy ước và cảm quan kỹ thuật ở `apps/web/.claude/CLAUDE.md` § "Kiến trúc học tập"; kế hoạch + nhật ký từng phase ở `~/.claude/plans/y-l-y-u-c-u-quizzical-frog.md` (file cá nhân).

**Đã làm (Phase 0–5):** design tokens + dark mode + i18n vi/en; lộ trình, từ vựng, ngữ pháp, hội thoại, luyện viết (hanzi-writer), 4 dạng bài tập, ôn tập SRS, dashboard/thống kê/huy hiệu, thi thử, luyện phát âm (phân tích cao độ trên trình duyệt), PWA + học offline (tải theo bài).

**Quyết định đã chốt với người dùng:** (1) màn cũ của học sinh giữ URL, gom nhóm phụ; (2) **FE-first, dữ liệu mẫu, không đụng backend** — nội dung là JSON tĩnh sau `ContentService`, tiến độ/SRS/cài đặt ở `localStorage`; (3) phát hành đầu gồm cả bốn nhóm (nền tảng+bài học · ôn tập/luyện tập · dashboard+thi thử · phát âm+offline); (4) chấm phát âm bằng phân tích cao độ trên trình duyệt (Web Speech API không có cao độ).

**Backend cho phần này (cập nhật 2026-09-19):** phần *nội dung* học vẫn chưa có backend (không có entity nội dung HSK, upload âm thanh); riêng **tiến độ/SRS/cài đặt đã đồng bộ lên tài khoản** qua module `learning` mới (`GET/PUT /learning/state`, kho JSON có phiên bản theo user, gộp ở FE). Danh sách còn lại cần làm và cảnh báo về module `Exam` ở `apps/web/.claude/CLAUDE.md` § "Bàn giao backend". Lúc làm lại giao diện (2026-09-18/19) `git diff` từng xác nhận **không có thay đổi nào trong `apps/api`**; đợt hoàn thiện sau đó mới thêm `learning`.

**Điều phải biết trước khi phát hành thật:** nội dung mẫu do AI soạn (cần giáo viên tiếng Trung rà pinyin/nghĩa/ví dụ); dữ liệu nét chữ theo **Arphic Public License** (cần rà pháp lý); điểm phát âm chỉ là tham khảo và **ngưỡng chấm chưa hiệu chỉnh trên giọng người thật**; chưa thử trên iOS Safari, chưa xác nhận service worker trên Vercel thật; biểu tượng PWA (汉) và tên "AttendX" là placeholder. Danh sách đầy đủ ở `apps/web/.claude/CLAUDE.md` § "Việc còn dang dở".

**Đợt 2 đã làm SAU đợt này (2026-09-19)** trên UI kit `shared/ui` — xem mục ngay dưới. Đợt làm lại đã thêm dependency `@angular/cdk`, `hanzi-writer`, `@angular/service-worker`, devDependency `hanzi-writer-data`; đợt hoàn thiện thêm `read-excel-file` (đọc `.xlsx` ở trình duyệt).

## Đợt hoàn thiện 2026-09-19 (A vá dữ liệu · B đợt 2 · C học tiếng Trung · D đồng bộ tiến độ) — đã triển khai

Chốt cùng người dùng: làm cả bốn nhóm; điểm khi làm lại đề = **lượt cao nhất**. Kế hoạch + nhật ký từng phase: `~/.claude/plans/y-l-y-u-c-u-quizzical-frog.md`. Chi tiết hành vi ở `apps/api/.claude/CLAUDE.md` (§ "Chức năng đã xây dựng", § "Đợt 2") và `apps/web/.claude/CLAUDE.md` (§ "Đồng bộ tiến độ", § "Đợt 2").

- **A — vá toàn vẹn dữ liệu & bảo mật (API)**: `submit()` viết lại (transaction, kiểm hết bài làm trước khi ghi, đáp án phải thuộc đúng câu, học sinh phải thuộc lớp; trước đây bài sai để lại bản nộp rỗng làm học sinh mất lượt); `grade()` chặn điểm vượt trần/chấm câu MC/nhân đôi điểm; **7 endpoint PUT bật lại validate** (`Partial<Dto>` bị `ValidationPipe` bỏ qua); UNIQUE điểm danh; 409 + `?force=true` khi xoá topic/lớp còn dữ liệu con; `JWT_SECRET` bắt buộc ở production; cron dọn token quên mật khẩu.
- **B — đợt 2 (lớp học/quản trị)**: nhiều lượt làm bài + mở lại; admin tạo tài khoản học sinh (mật khẩu tạm một lần); phân trang/tìm kiếm/lọc cho mọi danh sách; trang chi tiết lớp (3 tab); nhập câu hỏi từ CSV/JSON/Excel (đọc **ở trình duyệt**, không dùng `xlsx` npm; gửi `POST /exams/:id/questions/bulk`); sửa đề; nhãn input + lint template (41 lỗi label, không phải "≈ 49").
- **C — học tiếng Trung**: thi thử dùng được offline; chế độ hiệu chỉnh phát âm (`?debug=1` + `bun run tone:calibrate`); bảng rà nội dung cho giáo viên (`bun run content:review`); làm đậm token màu giao diện sáng (0 vi phạm tương phản); `docs/kiem-thu-thiet-bi-that.md`.
- **D — đồng bộ tiến độ**: `GET/PUT /learning/state` (compare-and-swap) + `LearningSyncService` ở FE với hàm gộp thuần giao hoán/kết hợp/lũy đẳng.
- **Lỗi thật tìm ra khi kiểm chứng** (đều đã vá + có test): hai admin chấm đồng thời hai lượt của một học sinh → dòng điểm trùng/sai điểm (nay có advisory lock trong `syncBestPoints`); PUT không validate; chữ phụ giao diện sáng dưới 4,5:1; `ConfirmHost` lỗi nạp làm mọi hộp xác nhận treo (nay có `ConfirmFallback`).

### Checklist trước khi deploy (việc của bạn — tôi không truy cập được Render/Neon)
1. **Sao lưu Neon** (`pg_dump`) và chạy 2 câu SELECT ở header migration `1785500000000` (điểm danh trùng, bản nộp mồ côi); lý tưởng là khôi phục dump vào Postgres local rồi `bun run migration:run` thử.
2. **Đặt `JWT_SECRET` thật trên Render** — thiếu hoặc còn `default_secret` khi `NODE_ENV=production` thì API **không khởi động**; đổi khoá làm mọi token hiện có mất hiệu lực (người dùng phải đăng nhập lại). Đặt `CORS_ORIGIN` (để trống chỉ ghi cảnh báo).
3. **Deploy API trước, web ngay sau**: `GET /users`, `GET /exams`, `GET /points/topics` đổi từ mảng sang `PaginatedResult` — FE cũ hỏng trong khoảng giữa; FE cũ cũng không xoá cưỡng bức được lớp/topic còn dữ liệu (không gửi `force`).
4. Render tự chạy 3 migration khi khởi động; sau đó `SELECT name FROM migrations ORDER BY id` phải đủ 7 dòng.
5. Việc cần con người: giáo viên rà nội dung HSK 1 (bảng CSV), rà pháp lý Arphic, thu mẫu giọng để hiệu chỉnh phát âm, thử iOS/thiết bị thật, âm thanh thật, tên và biểu tượng PWA thật.

## Kiểu dùng chung — `packages/shared-types` (2026-09-26)

`@attendx/shared-types` là hợp đồng kiểu giữa API và Web: model response (`User`, `Exam`, `Schedule`…), request (`CreateExamRequest`…), `Paginated<T>`, và helper `Serialized<T>` (Date → string). Cả hai app khai báo `"@attendx/shared-types": "workspace:*"`.

- **Chỉ có kiểu, không có mã chạy** (mọi thứ `export type`). Package build bằng `tsc` ra `dist/*.d.ts` chứ **không** trỏ thẳng vào `src/*.ts`: API là CommonJS build bằng `tsc`, nếu resolve vào source `.ts` ngoài `rootDir` thì `nest build` kéo file đó vào chương trình và đổi cấu trúc `dist/`. Vì `dist/` bị gitignore nên bản checkout mới không có nó; **ba lớp bảo đảm nó tồn tại**: (1) turbo `^build`; (2) script `prepare` của package (chạy khi `bun install` cài mới); (3) hook `prebuild`/`predev`/`prestart`/`pretest`/`pretypecheck` ở `apps/api` và `apps/web` tự build package trước — lớp này cần cho **Render**, nơi build command chỉ là `bun install` (dùng lại `node_modules` cũ nên `prepare` không chạy) và `bun start` = `nest start` biên dịch ngay lúc khởi động (sự cố 2026-09-26: `TS2307 Cannot find module '@attendx/shared-types'`, API không lên). Sửa kiểu xong phải build lại package; `bun run dev` ở gốc còn chạy `tsc --watch` cho package. Hằng số/hàm cần lúc chạy (nhãn, `MAX_IMPORT_QUESTIONS`…) **không** đặt ở đây.
- **Web** giữ nguyên đường import cũ: `core/models/**` chỉ re-export từ package (kèm hằng số riêng của web). Thêm/đổi kiểu → sửa ở `packages/shared-types/src/{models,requests}.ts`.
- **API kiểm hợp đồng bằng `apps/api/src/contract.spec.ts`** — entity (qua `Serialized<>`) phải gán được cho kiểu chung, và mỗi `XxxRequest` phải có **cùng tập key** với `XxxDto` (API bật `forbidNonWhitelisted`). **Spec này chỉ đỏ khi chạy `bun run typecheck`** (jest `isolatedModules` không kiểm kiểu; `nest build` loại spec) — CI chạy nó. Thêm DTO/entity mới có đối ứng trong package thì thêm một dòng vào spec.
- **Lệch thật mà spec đã lộ ra khi dựng (đã sửa kiểu chung theo API)**: `User.phone` là `string | null` (web khai `string | undefined`); `answers[].question` là entity thô **không có `options`** (chỉ `GET /exams/:id` ghép `options` vào `questions[]`) — web từng khai là có.
- Chưa chuyển: `core/models/learning/*` (không có đối ứng ở API — học tiếng Trung là dữ liệu tĩnh + JSON đồng bộ), `PutLearningStateDto`, các `*QueryDto`, `UploadDocumentDto` (upload Cloudinary), `PaginationParams`-dạng query.

## Nội dung HSK trong CSDL + nhập từ thư mục (2026-09-26) — đã viết, CHƯA commit, CHƯA chạy migration trên Neon

Bài soạn của skill `soan-giao-trinh-hsk-website` (`lesson.json` + `words.json` + `slides.pptx` + mp3, mẫu thật ở `docs/`; **KHÔNG còn `audio-map.json`** từ 2026-09-27 — audio ghép theo tên file `-p<N>`/`-t<N>`, xem `apps/api/.claude/CLAUDE.md` § 10) giờ lưu ở Postgres (bảng `lessons`/`words`/`lesson_assets`, migration **`1790410779435-CreateHskContentTables`** + **`1790500000000-AddWordsRadicals`** — tổng 10 migration) và Cloudinary; web đọc qua `HttpContentService`; admin kéo cả thư mục vào `/admin/lessons/import`. Chi tiết: `apps/api/.claude/CLAUDE.md` § 10, `apps/web/.claude/CLAUDE.md` § "Nội dung học từ API + nhập bài từ thư mục", `apps/api/ERD.md`. Kiểu chung ở `packages/shared-types/src/content.ts`.

- **Việc còn treo**: (1) `docs/` chỉ có bài `hsk3-l01` (bản `hsk1-l01` + `audio-map.json` cũ đã bị xoá khi đổi quy ước 2026-09-27) — chưa nhập thử bài nào khác band 1; `words.json` của `hsk3-l01` thật sự thiếu 2 từ (`w-a`, `w-yizhi`) mà `lesson.json` tham chiếu — plan đúng ra chặn, đây là việc của người soạn, không phải lỗi code; `real-data.spec.ts` tự kiểm mọi thư mục có `lesson.json` trong `docs/`. (2) 3 bài mẫu tĩnh `public/content/hsk1/l01–l03` trùng id với bộ mới `hsk1-l01…l15` — trước khi xoá phải so sánh tập `w-…` id/`blockId` (tiến độ + SRS khoá theo các id này); (3) Neon: dev server local (`.env` trỏ Neon, `migrationsRun: true`) đã tự chạy `CreateHskContentTables` bản đầu lên Neon trước khi tôi sửa tại chỗ file đó để thêm `radicals` → Neon thiếu cột, `/content/admin/import/plan` lỗi `42703` (2026-09-26). Đã trả file về nguyên bản và thêm `AddWordsRadicals` (`ADD COLUMN IF NOT EXISTS`) — lại một lần vi phạm quy tắc "không sửa migration đã chạy"; nhớ rằng **chạy `bun run dev` ở máy này = chạy migration lên Neon**. Việc này cũng có nghĩa 3 migration 2026-09-19 nhiều khả năng đã chạy trên Neon — xác minh bằng `SELECT name FROM migrations ORDER BY id`; (4) Cloudinary thật chưa thử (giới hạn 10 MB/file gói free).
- **Phiên bản HSK 3.0/2.0 (2026-10-05, CHƯA commit, migration `1790700000000-AddHskVersionToLessonsAndWords` CHƯA chạy trên Neon)**: bài/từ có `version` (`"3.0"` mặc định | `"2.0"`, 2.0 chỉ band 1–6); id 3.0 giữ `hsk1-l01`, 2.0 là `hsk1-v2-l01`; `UNIQUE(version, band, order)`; id từ `w-…` vẫn duy nhất toàn hệ thống nên nhập từ trùng id khác phiên bản bị chặn. Học sinh chọn phiên bản ở Lộ trình/Luyện tập/Cài đặt. Chi tiết: `docs/dinh-dang-bai-soan.md` § 7, `apps/api/.claude/CLAUDE.md` § 10, `apps/web/.claude/CLAUDE.md` § "Nội dung học từ API". Tổng 12 migration; **chạy `bun run dev` ở máy này sẽ áp migration này lên Neon** (`.env` → Neon) — chủ ý thì mới chạy.
- **Môi trường**: shell mặc định của máy này là Node 18 — Angular CLI cần `nvm use 20.19.5` trước (`bun run build/test` ở `apps/web`). Cổng 3000/4200 thường đã bị dev server của người dùng chiếm — khi kiểm chứng dùng cổng khác + Postgres tạm, **không bao giờ** chạy API test trỏ vào `.env` (đang trỏ Neon).

## Vấn đề đã biết

1. ~~`bun run lint` (api) còn 7 lỗi + 2 cảnh báo~~ — **đã sạch (2026-09-26)**: `eslint` = 0 lỗi, 0 cảnh báo (kiểu hoá `request` ở `current-user.decorator.ts`/`roles.guard.ts`, `Error` thật cho `reject` ở `cloudinary.service.ts`, bỏ import thừa, `void bootstrap()`, prettier `postgres-options.ts`). Script `lint` vẫn chạy `--fix`; CI dùng `lint:check`.
2. **`apps/web` lint sạch (0 lỗi)**: script `lint` giờ là `eslint "src/**/*.{ts,html}" --fix` — quét cả template nên lỗi a11y `label-has-associated-control` không tái phát. (Các ghi chú cũ "≈ 49 lỗi label" và "1 lỗi `Router` thừa" đã lỗi thời; số thật từng là 41 lỗi ở 11 template + 1 lỗi TS, đã sửa hết.)
3. **`apps/api/.env` không nằm trong git** (bị `.gitignore`), đã được copy tay từ repo cũ sang khi gộp. Máy khác clone về phải tự tạo từ `apps/api/.env.example`.
4. ~~Chưa có `packages/` dùng chung~~ — **đã có `packages/shared-types` (2026-09-26)**, xem mục "Kiểu dùng chung" bên dưới. Còn thiếu: kiểu của `learning`/`content` phía web (`core/models/learning/*`) chưa chuyển sang (không có đối ứng ở API), và đối chiếu response chỉ ở mức kiểu — không kiểm gì lúc chạy.
5. ~~Chưa có CI / remote cache~~ — **đã có `.gitlab-ci.yml` (2026-09-26)**, chưa từng chạy trên GitLab thật (đã chạy đúng các lệnh đó ở máy local: xanh, lần hai `FULL TURBO`). **Remote cache của Turborepo chưa bật**: cần `TURBO_TOKEN` + `TURBO_TEAM` (Vercel Remote Cache) đặt ở GitLab → Settings → CI/CD → Variables — việc của bạn vì cần đăng nhập tài khoản. Trong lúc đó CI dùng cache cục bộ `.turbo/cache` theo nhánh. Kịch bản kiểm tra trình duyệt thật/API thật của đợt hoàn thiện nằm ở scratchpad của phiên làm việc, **chưa nằm trong repo**.
6. **Migration trên Neon**: 4 migration đầu đã chạy (2026-07-30, tự động qua `migrationsRun: true` khi deploy Render, không qua backup + review tay; nên xác minh bằng `SELECT * FROM migrations`, đặc biệt catch-up đổi `documents.id` int → uuid trên bảng có dữ liệu thật). **3 migration mới của đợt 2026-09-19 chưa chạy** — xem khối cảnh báo ở § "Migration TypeORM" và checklist ở § "Đợt hoàn thiện".
7. **Chưa commit / chưa deploy (đối chiếu 2026-09-19)**: toàn bộ đợt hoàn thiện (api + web + docs) đang nằm trong working tree, chưa có commit nào và chưa lên Render/Vercel. Xoá dòng này khi đã commit.
