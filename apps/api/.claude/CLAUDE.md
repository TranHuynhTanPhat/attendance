# Attendance API — Hướng dẫn cho Claude Code

Backend REST API cho hệ thống điểm danh lớp học (NestJS 11 + TypeORM + PostgreSQL + JWT).
Đây là workspace `attendance-api` trong monorepo Turborepo — xem `../../.claude/CLAUDE.md` ở thư mục gốc.
Frontend đi kèm: `../web` (Angular 21 + SSR + Tailwind 4), tài liệu ở `../web/.claude/CLAUDE.md`.
Frontend đã nối toàn bộ endpoint đọc/ghi, **kể cả admin** (`features/admin/*`, route `admin/*`, gated bởi `adminGuard`). Địa chỉ API production mà frontend build ra trỏ tới là `environment.apiUrl` ở `../web/src/environments/environment.ts` (hiện `https://attendance-rzaq.onrender.com/api/v1/` — Render + DB Neon); bản dev là `http://localhost:3000/api/v1/`. Các tài liệu cũ ghi `attendance-api-mauve.vercel.app` là **địa chỉ đã bỏ**.

Lưu ý khi đổi API: frontend bám sát shape response hiện tại (entity thô, không envelope) và bật `forbidNonWhitelisted` nghĩa là mọi field thừa client gửi lên đều thành 400 — đổi DTO thì phải sửa `core/models/requests/` bên web. **Ba endpoint danh sách đã đổi từ mảng thô sang `PaginatedResult` (2026-09-19): `GET /users`, `GET /exams`, `GET /points/topics`** — phải deploy API trước web (FE cũ đọc mảng sẽ hỏng trong khoảng giữa hai lần deploy).

## Lệnh thường dùng

Package manager là **bun** (không dùng yarn nữa sau khi vào monorepo). Chạy từ `apps/api`:

```bash
bun run dev         # nest start --watch
bun run start:prod  # chạy bản build (node dist/main)
bun run build       # nest build
bun run lint        # eslint --fix trên src/, apps/, libs/, test/
bun run lint:check  # như trên nhưng không sửa file (CI)
bun run typecheck   # tsc --noEmit gồm cả spec — kiểm hợp đồng với @attendx/shared-types
bun run format      # prettier
bun run test        # jest (unit, testRegex *.spec.ts, rootDir=src)
bun run test:e2e    # jest --config ./test/jest-e2e.json
bun run migration:generate -- src/migrations/TenMoTa  # build rồi sinh migration từ diff entity vs DB
bun run migration:run       # build rồi chạy migration còn thiếu
bun run migration:revert    # rollback migration gần nhất
```

Hoặc từ thư mục gốc monorepo: `bun run dev:api`, `bunx turbo run build --filter=attendance-api`.

- Server mặc định: `http://localhost:3000`
- Swagger UI: `http://localhost:3000/api/docs` (có `persistAuthorization`, Bearer auth)
- Global prefix: **`api/v1`** → mọi route thật sự là `/api/v1/...`

## Cấu hình

Biến môi trường đọc từ `.env` (mẫu ở `.env.example`, `.env` bị gitignore):

| Biến | Mặc định | Ghi chú |
|---|---|---|
| `PORT` | 3000 | |
| `NODE_ENV` | development | chi phối `logging`, `ssl` của TypeORM và kiểm tra `JWT_SECRET` (bên dưới) |
| `DB_HOST` / `DB_PORT` / `DB_USERNAME` / `DB_PASSWORD` / `DB_DATABASE` | localhost / 5432 / postgres / postgres / attendance_db | |
| `JWT_SECRET` | `default_secret` (**chỉ dev/test**) | **Production bắt buộc đặt giá trị riêng**: thiếu hoặc còn là `default_secret` khi `NODE_ENV=production` thì **API không khởi động** (`resolveJwtSecret` ở `src/config/jwt-secret.ts`, dùng chung cho `JwtModule` và `JwtStrategy`). Đổi khoá làm mọi token hiện có mất hiệu lực → người dùng phải đăng nhập lại |
| `JWT_EXPIRES_IN` | `7d` | |
| `FRONTEND_URL` | `http://localhost:4200` | dùng để build link trong email đặt lại mật khẩu (`/reset-password?token=...`) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | trống / 587 / false / — / — / `AttendX <no-reply@attendx.local>` | `MailService` (`src/mail/`). Nếu `SMTP_HOST` trống thì **không gửi email thật**, chỉ log link ra console — tiện cho dev local không có SMTP |
| `CORS_ORIGIN` | trống → `'*'` | danh sách origin được phép, cách nhau bởi dấu phẩy (`main.ts`). Để trống giữ hành vi cũ (mở toàn bộ) và **ghi cảnh báo lúc khởi động** — **production nên set** để tránh mở CORS toàn cục |

Body JSON tối đa **2 MB** (`app.useBodyParser('json', { limit: '2mb' })` trong `main.ts`, app là `NestExpressApplication`) — mặc định của Express chỉ 100 kB, không đủ cho `PUT /learning/state`.

> **Môi trường dev local (máy hiện tại)**: `.env` (gitignore) đang trỏ Postgres tới container Docker có sẵn tên `postgres` (`localhost:5432`, user/pass `postgres`, db `attendance_db` — container này còn có `flashcard_db` của app khác, **không phải docker-compose của repo này**, đừng tạo docker-compose mới). Trước đây `.env` trỏ tới Neon (cloud) yêu cầu SSL nhưng `ssl` trong `app.module.ts` chỉ bật khi `NODE_ENV === 'production'` → chạy `bun run dev` với Neon ở chế độ dev sẽ báo lỗi `connection is insecure (try using sslmode=require)`. Đây là hạn chế có thật của code (không tự bật SSL cho dev khi cần) — cân nhắc sửa điều kiện `ssl` nếu sau này quay lại dùng DB cloud yêu cầu SSL trong lúc dev.

TypeORM được cấu hình inline trong [app.module.ts](src/app.module.ts) bằng `forRootAsync`.
**Không còn `synchronize`** — đã chuyển sang migration TypeORM thật (2026-07-30), `migrationsRun: true` nên app tự chạy migration còn thiếu mỗi lần khởi động (dev lẫn prod). CLI dùng [src/data-source.ts](src/data-source.ts), trỏ vào `dist/` đã build (không phải `src/*.ts`) vì entity dùng import tuyệt đối `src/...` mà `ts-node` không tự resolve được — script `migration:*` đã tự `bun run build` trước khi chạy CLI, xem § "Lệnh thường dùng". Migration nằm ở `src/migrations/`, mỗi file build tương ứng ra `dist/migrations/`.
File [database.config.ts](src/config/database.config.ts) là một `registerAs('database')` **hiện không được import ở đâu cả** (dead code, giữ lại như bản dự phòng).

## Cấu trúc thư mục

```
src/
├── main.ts                  # bootstrap (NestExpressApplication): prefix api/v1, body JSON 2 MB, CORS (CORS_ORIGIN, mặc định '*' + cảnh báo), ValidationPipe, ClassSerializerInterceptor, Swagger (tag Auth/Users/Attendance/Points/Schedules/Documents/Classes/Exams/Learning)
├── app.module.ts            # ConfigModule (global) + TypeOrmModule.forRootAsync + ScheduleModule.forRoot() + 9 feature module
├── app.controller.ts        # GET / → "Hello World!" (health check thô)
├── app.service.ts
├── data-source.ts           # DataSource riêng cho TypeORM CLI (migration:generate/run/revert), trỏ vào dist/
│
├── migrations/               # migration TypeORM (build ra dist/migrations/) — 12 file, KHÔNG sửa file đã chạy
│   ├── 1785339168718-CatchUpAttendanceScheduleFkAndDocumentUuid.ts   # catch-up cho Neon: attendances.schedule FK thật + documents.id → uuid
│   ├── 1785340045100-AddClassesSchedulesExtensionsAndExams.ts        # bảng/cột cho 6 tính năng lớp học (classes, class_students, exams…, schedules.mode/class_id…)
│   ├── 1785340900000-FixUsersRoleDefault.ts                          # vá DEFAULT của users.role
│   ├── 1785419260528-RestoreLegacyTableDefaults.ts                   # vá DEFAULT còn thiếu ở các bảng đời đầu trên Neon
│   ├── 1785500000000-AddUniqueAttendancePerScheduleAndCleanOrphanSubmissions.ts  # UNIQUE (user, schedule) ở attendances; dọn bản nộp mồ côi — header có 2 câu SELECT kiểm tra trước khi chạy trên Neon
│   ├── 1789818500515-AddExamAttemptsAndPointExam.ts                  # exams.max_attempts, exam_submissions.attempt_number + UNIQUE, exam_attempt_grants, points.exam_id (+ backfill)
│   ├── 1789823363209-CreateLearningStates.ts                         # bảng learning_states
│   ├── 1789900000000-AddDocumentFileStorage.ts                       # documents: hash SHA-256 + public_id + resource_type (chống trùng, xoá asset)
│   ├── 1790410779435-CreateHskContentTables.ts                       # bảng words/lessons/lesson_assets (nội dung HSK, xem § 10)
│   ├── 1790500000000-AddWordsRadicals.ts                             # words.radicals (bộ thủ, ngoài schema gốc)
│   ├── 1790600000000-CreateLessonOpenings.ts                         # bảng lesson_openings — "mở bài học cho lớp" (xem § 10)
│   └── 1790700000000-AddHskVersionToLessonsAndWords.ts               # lessons/words.version (HSK 3.0|2.0), UNIQUE(version, band, order)
│
├── config/
│   ├── database.config.ts   # registerAs('database') — chưa dùng
│   └── jwt-secret.ts        # resolveJwtSecret(): production mà thiếu/`default_secret` thì ném lỗi lúc khởi động (+ jwt-secret.spec.ts)
│
├── common/                  # dùng chung, không phải module
│   ├── decorators/
│   │   ├── current-user.decorator.ts   # @CurrentUser() → request.user
│   │   └── roles.decorator.ts          # @Roles(UserRole...) + ROLES_KEY
│   ├── guards/
│   │   └── roles.guard.ts              # đọc metadata roles, so với user.role
│   ├── dto/
│   │   ├── pagination-query.dto.ts     # { page=1, limit=20 (max 100), search? } — gốc của mọi *QueryDto (users/exams/points/schedules/documents kế thừa, thêm role/classId/type)
│   │   └── paginated-result.ts         # interface PaginatedResult<T> { items, total, page, limit }
│   ├── utils/pg-error.util.ts          # isUniqueViolation(): nhận diện lỗi Postgres 23505 (bọc trong QueryFailedError.driverError) để đổi cuộc đua "hai request cùng lọt qua kiểm tra trùng" thành 409 thay vì 500
│   └── update-dto-validation.spec.ts   # chạy ValidationPipe THẬT trên mọi Update*Dto (hồi quy của lỗi `Partial<>` mất validate)
│
├── users/
│   ├── user.entity.ts       # + enum UserRole { ADMIN, STUDENT }
│   ├── users.service.ts     # create / createStudent (mật khẩu tạm) / update / findByEmail / findById / findAll (phân trang + search + role) / reset-token helpers / clearExpiredResetTokens
│   ├── users.controller.ts  # GET /users (phân trang), POST /users — [Admin]
│   ├── temporary-password.ts        # sinh mật khẩu 12 ký tự bằng crypto.randomInt, bảng ký tự bỏ nhầm lẫn (0/O, 1/l/I)
│   ├── reset-token-cleanup.service.ts  # @Cron(EVERY_DAY_AT_3AM) xoá token quên mật khẩu đã hết hạn
│   ├── dto/create-student.dto.ts, users-query.dto.ts
│   └── users.module.ts
│
├── auth/
│   ├── auth.controller.ts   # /auth
│   ├── auth.controller.spec.ts / auth.service.spec.ts   # unit test (Jest, mock UsersService/JwtService/...)
│   ├── auth.service.ts      # register / login / changePassword / forgotPassword / resetPassword / generateToken
│   ├── auth.module.ts       # JwtModule.registerAsync + PassportModule + MailModule
│   ├── dto/                 # register, login, update (UpdateUserDto), forgot-password, reset-password
│   ├── guards/jwt-auth.guard.ts        # AuthGuard('jwt')
│   └── strategies/jwt.strategy.ts      # payload { sub, email, role } → load user từ DB
│
├── mail/                    # không phải feature module (không entity/controller) — chỉ export MailService
│   ├── mail.service.ts      # sendPasswordResetEmail() qua nodemailer; log console nếu SMTP_HOST trống
│   └── mail.module.ts
│
├── attendance/              # điểm danh + cron quét vắng mặt
│   ├── attendance.entity.ts # + enum AttendanceStatus { PRESENT, ABSENT, LATE }
│   ├── attendance.service.ts        # checkIn (online, tự tính present/late theo giờ) / createManual / update / findMyAttendance / findAll / getStats
│   ├── attendance.controller.ts
│   ├── attendance-sweep.service.ts  # @Cron(EVERY_5_MINUTES) — quét buổi đã kết thúc, `insert().orIgnore()` Attendance ABSENT cho học sinh chưa điểm danh (idempotent nhờ UNIQUE)
│   ├── attendance-time.util.ts      # combineDateTime() dùng chung — tính bằng JS (timezone Node) thay vì SQL thô (tránh lệch giờ với DB server)
│   └── dto/create-attendance.dto.ts, manual-attendance.dto.ts, update-attendance.dto.ts
│
├── points/                  # điểm số + topic (2 entity trong 1 module) — CRUD đầy đủ cả hai
│   ├── topic.entity.ts
│   ├── point.entity.ts      # + `exam` (nullable, SET NULL): dòng điểm sinh từ đề nào
│   ├── points.service.ts    # topics: createTopic/findAllTopics (phân trang)/findTopicById/updateTopic/removeTopic (409 + dependents trừ khi force); points: addPoint/findOne/updatePoint/removePoint/findMyPoints/findAll (search + classId)/getMyPointsByTopic
│   ├── points.controller.ts
│   └── dto/create-point.dto.ts, create-topic.dto.ts, update-point.dto.ts, update-topic.dto.ts, points-query.dto.ts
│
├── classes/                 # lớp học — quan hệ nhiều-nhiều với học sinh
│   ├── class.entity.ts      # ManyToMany(User) qua JoinTable class_students
│   ├── classes.service.ts   # CRUD + addStudents/removeStudent + findStudentIds/findClassIdsForUser (dùng bởi schedules/attendance/exams); remove(): 409 + dependents trừ khi force
│   ├── classes.controller.ts
│   └── dto/create-class.dto.ts, update-class.dto.ts, manage-students.dto.ts
│
├── schedules/               # lịch học (CRUD đầy đủ) — gắn lớp, online/offline, roster
│   ├── schedule.entity.ts   # + enum ScheduleMode { ONLINE, OFFLINE }; `class` khai báo ManyToOne nhưng cột `class_id` ở DB **cho phép NULL** (buổi học tạo trước khi có lớp), meetingLink, absentSweptAt
│   ├── schedules.service.ts # findAll lọc theo lớp của user (query builder join class_students) nếu không phải admin, thêm `classId`; update() kiểm bất biến SAU KHI gộp (online ⇒ có meetingLink); getRoster()
│   ├── schedules.controller.ts  # + GET /:id/roster [Admin]
│   └── dto/create-schedule.dto.ts, update-schedule.dto.ts, schedules-query.dto.ts
│
├── exams/                   # đề kiểm tra — trắc nghiệm + tự luận, nhiều lượt làm bài
│   ├── exam.entity.ts, exam-question.entity.ts, exam-question-option.entity.ts, exam-submission.entity.ts, exam-answer.entity.ts
│   ├── exam-attempt-grant.entity.ts  # lượt admin cấp thêm cho từng học sinh (reopen)
│   ├── exam-scoring.ts      # hàm thuần: kiểm bài làm (mọi option phải thuộc ĐÚNG câu đó, không trùng câu) + chấm MC — test riêng, không đụng DB
│   ├── exam-attempts.ts     # hàm thuần: computeAvailability / summarizeAttempts / isValidWindow
│   ├── exams.service.ts     # create/update/remove, addQuestion + addQuestionsBulk (transaction), findAll (phân trang, kèm tóm tắt lượt cho học sinh)/findOne (ẩn isCorrect), submit (transaction + advisory lock), reopen, findAttempts, grade (cho chấm lại), syncBestPoints
│   ├── exams.controller.ts
│   └── dto/create-exam.dto.ts, update-exam.dto.ts, exams-query.dto.ts, create-exam-question.dto.ts, import-questions.dto.ts, submit-exam.dto.ts, grade-exam.dto.ts
│
├── learning/                # đồng bộ tiến độ học tiếng Trung giữa các thiết bị — kho JSON có phiên bản theo user
│   ├── learning-state.entity.ts     # PK = user_id (1-1 với users), data jsonb, version int, updated_at
│   ├── learning.service.ts          # get / put (compare-and-swap theo baseVersion); validate hình dạng + ≤ 1 MB
│   ├── learning.controller.ts       # GET/PUT /learning/state — chỉ của chính mình, không có endpoint admin
│   ├── learning.module.ts
│   └── dto/put-learning-state.dto.ts
│
└── documents/               # tài liệu học tập (CRUD đầy đủ)
    ├── document.entity.ts   # + enum DocumentType { SLIDE, VIDEO, PDF, LINK, OTHER }; id là uuid (controller dùng ParseUUIDPipe)
    ├── documents.service.ts
    ├── documents.controller.ts
    └── dto/create-document.dto.ts, update-document.dto.ts, documents-query.dto.ts
```

Tài liệu bổ sung ở root: [ERD.md](ERD.md) (sơ đồ Mermaid — **viết lại 2026-09-19 từ schema Postgres thật**: 16 bảng/26 FK/7 migration ban đầu; **mục riêng bổ sung 2026-09-26** cho `words`/`lessons`/`lesson_assets`/`lesson_openings`, nay 20 bảng/31 FK/11 migration — số của mục bổ sung tính tay từ entity + đối chiếu `synchronize`/`migration:generate` trên Postgres tạm, KHÔNG phải `pg_dump` từ DB thật như sơ đồ chính), [LIBRARIES.md](LIBRARIES.md) (giải thích thư viện dùng trong dự án).

## Kiến trúc module & luồng request (đối chiếu mã 2026-09-19)

- `AppModule` = `ConfigModule` (global, `.env`) + `TypeOrmModule.forRootAsync` (postgres, `autoLoadEntities`, `migrationsRun: true`, SSL `rejectUnauthorized:false` khi `NODE_ENV=production`) + `ScheduleModule.forRoot()` + 9 feature module: Auth, Users, Attendance, Points, Schedules, Documents, Classes, Exams, Learning. `MailModule` **không** nằm trong `AppModule` — chỉ `AuthModule` import nó.
- Phụ thuộc giữa module: `Auth → Users, Mail`; `Attendance → Classes`, `Schedules → Classes`, `Exams → Classes` (để gọi `ClassesService.findStudentIds/findClassIdsForUser`). Các module còn lại chỉ dùng repository của chính mình. `SchedulesModule` cũng đăng ký repository `Attendance` (dựng roster); `AttendanceModule` đăng ký `Schedule` và `User`.
- Luồng một request: CORS → `ValidationPipe` (whitelist + forbidNonWhitelisted + transform) → `JwtAuthGuard` (`JwtStrategy.validate` query DB lấy user tươi) → `RolesGuard` (`@Roles(admin)`) → controller → service → repository TypeORM → PostgreSQL; response qua `ClassSerializerInterceptor` (ẩn field `@Exclude()` như `password`).
- Guard: `register`, `login`, `forgot-password`, `reset-password` là công khai; mọi endpoint còn lại cần JWT (guard đặt ở cấp controller, trừ `auth` đặt theo route). Tổng **56 endpoint** nghiệp vụ (+ `GET /` health check thô ở `AppController`): auth 6 · attendance 6 · classes 7 · documents 5 · exams 13 · learning 2 · points 9 · schedules 6 · users 2.
- Cron: `AttendanceSweepService` (5 phút/lần; đọc `Schedule`, ghi `Attendance`) và `ResetTokenCleanupService` (3 giờ sáng mỗi ngày; xoá token quên mật khẩu hết hạn).
- Swagger ở `/api/docs` (`persistAuthorization`); `main.ts` khai báo tag cho cả 9 nhóm (Auth/Users/Attendance/Points/Schedules/Documents/Classes/Exams/Learning).

## Mô hình dữ liệu

| Bảng | Khóa chính | Quan hệ | Ghi chú |
|---|---|---|---|
| `users` | uuid | — | `email` unique, `phone` unique nullable, `password` `@Exclude()`, `role` enum default `student`, `resetPasswordTokenHash`/`resetPasswordExpiresAt` nullable + `@Exclude()` (SHA-256 hash của token quên mật khẩu, TTL 30 phút) |
| `attendances` | uuid | `user_id` → users (eager, CASCADE), `schedule_id` → schedules (eager, **SET NULL** — local only, xem nợ kỹ thuật #4) | `status` enum default `present` |
| `topics` | uuid | — | `name` unique |
| `points` | uuid | `user_id` → users, `topic_id` → topics (đều eager, CASCADE), `exam_id` → exams (nullable, **SET NULL** — xoá đề không xoá điểm) | `score` decimal(5,2); `exam_id` cho biết dòng điểm sinh từ đề nào (chính sách "lượt cao nhất", xem § 7) |
| `classes` | uuid | `students` ManyToMany `users` qua bảng trung gian `class_students` | `name` unique |
| `schedules` | uuid | `instructor_id` → users, `topic_id` → topics, `class_id` → classes (đều eager, CASCADE) | `session_date` date, `start_time`/`end_time` time, `mode` enum (`online`/`offline`), `meeting_link` nullable, `absent_swept_at` nullable (cờ đã bị cron quét); `class_id` **nullable ở DB** (buổi học tạo trước khi có lớp) |
| `exams` | uuid | `class_id` → classes (eager, CASCADE), `created_by` → users (eager, SET NULL), `topics` ManyToMany qua `exam_topics` | `open_at`/`close_at` nullable (cửa sổ làm bài, **được kiểm ở `submit`**), `max_attempts` int default 1 (1–10 ở DTO) |
| `exam_questions` | uuid | `exam_id` → exams (CASCADE) | `type` enum (`multiple_choice`/`essay`), `points` decimal(5,2), `order` int |
| `exam_question_options` | uuid | `question_id` → exam_questions (CASCADE) | `is_correct` bool — **chỉ trả về cho admin**, học sinh gọi `GET /exams/:id` bị lọc field này |
| `exam_submissions` | uuid | `exam_id` → exams, `student_id` → users (eager, CASCADE), `graded_by` → users (eager, SET NULL) | `status` enum (`submitted`/`grading`/`graded`), `auto_score`/`manual_score`/`total_score` decimal, `attempt_number` int default 1; **UNIQUE `(exam_id, student_id, attempt_number)`** |
| `exam_attempt_grants` | uuid | `exam_id` → exams, `student_id` → users (CASCADE) | `extra_attempts` int default 0 — số lượt admin cấp thêm ("mở lại"); **UNIQUE `(exam_id, student_id)`**, mỗi lần mở lại cộng 1 |
| `exam_answers` | uuid | `submission_id` → exam_submissions (CASCADE), `question_id` → exam_questions (eager, CASCADE), `selected_option_id` → exam_question_options (eager, SET NULL) | `essay_text` text nullable, `score` decimal nullable tới khi chấm |
| `documents` | uuid | `created_by` → users (eager, SET NULL) | `type` enum default `other`, `topic` là string tự do |
| `learning_states` | `user_id` (uuid, 1-1 với users, CASCADE) | — | `data` jsonb (tệp sao lưu tiến độ học tiếng Trung), `version` int default 1 (khoá compare-and-swap), `updated_at` timestamptz |
| `words` | `id` varchar (khoá `w-…` do người soạn đặt) | — | Từ vựng HSK; `meaning`/`example` jsonb, `audio_url`/`audio_public_id`/`audio_resource_type` (mp3 Cloudinary), `radicals` jsonb (bộ thủ, ngoài schema gốc) — xem § 10 |
| `lessons` | `id` varchar (khoá `hsk<band>-l<nn>`) | `created_by` → users (SET NULL) | `content` jsonb = nguyên `lesson.json`; `status` draft\|published; `UNIQUE(band, "order")` — xem § 10 |
| `lesson_assets` | uuid | `lesson_id` → lessons (CASCADE) | pptx/ảnh/mp3 trên Cloudinary; `UNIQUE(lesson_id, kind, ref)` — xem § 10 |
| `lesson_openings` | uuid | `lesson_id` → lessons (CASCADE), `class_id` → classes (CASCADE), `opened_by` → users (SET NULL) | Một lớp đã được MỞ một bài (tính năng "mở bài học cho lớp", admin thực hiện); `UNIQUE(lesson_id, class_id)` — xem § 10 |

Quy ước cột: entity dùng camelCase, DB dùng snake_case qua `@Column({ name: '...' })`; timestamps là `created_at` / `updated_at`. **Mọi cột/bảng mới phải có DEFAULT tường minh** (xem root CLAUDE.md § "Bảng đời đầu trên Neon thiếu DEFAULT").

### Bảng nối, quan hệ và luật xoá (20 bảng)

Ngoài 18 bảng ở trên còn 2 **bảng nối** do `@JoinTable` sinh ra, khoá chính kép: `class_students(class_id, user_id)` và `exam_topics(exam_id, topic_id)` — mọi FK của chúng đều `CASCADE`. Bảng `migrations` của TypeORM không tính. Khoá chính là `uuid` (`uuid_generate_v4()`), trừ `learning_states` (`user_id`) và `lessons`/`words` (`id` varchar tự đặt).

> Số bảng/FK ở đây từng lệch với [ERD.md](ERD.md) (đứng ở "16 bảng, 26 FK" — mốc trước khi thêm `words`/`lessons`/`lesson_assets` ngày 2026-09-26). Cả hai đã tính lại khớp nhau: 20 bảng / 31 FK tính tới `lesson_openings` — xem nợ kỹ thuật #6.

| Luật xoá | Quan hệ |
|---|---|
| `SET NULL` (FK nullable có chủ đích) | `attendances.schedule_id`, `points.exam_id`, `documents.created_by`, `exams.created_by`, `exam_submissions.graded_by`, `exam_answers.selected_option_id`, `lessons.created_by`, `lesson_openings.opened_by` |
| `CASCADE` | **mọi FK còn lại** (31 FK tổng cộng) — xoá user/lớp/topic/đề/câu hỏi/bài học kéo theo bản ghi con |

- TypeORM tạo hầu hết cột FK là **nullable ở DB** dù entity coi là bắt buộc (vd `schedules.class_id`, `exam_question_options.question_id`); tính bắt buộc nằm ở DTO/service, không ở schema.
- **Xoá dây chuyền — schema không chặn, API chặn bằng 409**: xoá một `topic` xoá luôn mọi `schedules` và `points` gắn với nó (và gỡ khỏi `exam_topics`); xoá một `class` xoá luôn `schedules`, `exams` của lớp và qua đó cả `exam_submissions`/`exam_answers`/`exam_attempt_grants`. `DELETE /points/topics/:id` và `DELETE /classes/:id` trả **409 `{ message, dependents }`** nếu còn dữ liệu con, chỉ xoá khi gửi `?force=true` (FE hiện số liệu trong hộp xác nhận rồi gọi lại). Lịch sử `attendances` của buổi bị xoá được giữ lại nhưng `schedule` thành `null`.
- `documents.topic` là **chuỗi tự do**, không phải FK tới `topics` (khác `schedules`, `points`, `exams`).
- Sơ đồ ERD đầy đủ cột: [ERD.md](ERD.md) (dựng từ schema Postgres thật, 2026-09-19).

## Chức năng đã xây dựng

### 1. Auth & phân quyền (`/api/v1/auth`)
| Method | Route | Guard | Mô tả |
|---|---|---|---|
| POST | `/auth/register` | — | Đăng ký, hash bcrypt (10 rounds), trả `{ user, token }`. 409 nếu trùng email/phone |
| POST | `/auth/login` | — | Đăng nhập bằng email + password, trả `{ user, token }`. 401 nếu sai |
| POST | `/auth/change-password/:id` | JWT | Đổi mật khẩu/thông tin theo `UpdateUserDto`; chỉ chính chủ hoặc admin (403 nếu không) |
| POST | `/auth/forgot-password` | — | Nhận `{ email }`, luôn trả **thông báo chung** (không tiết lộ email có tồn tại); nếu có user thì tạo token ngẫu nhiên 32 byte, lưu hash SHA-256 + hạn 30 phút, gửi email chứa `{FRONTEND_URL}/reset-password?token=...` qua `MailService` |
| POST | `/auth/reset-password` | — | Nhận `{ token, password }`; hash token rồi tìm user khớp `resetPasswordTokenHash` còn hạn → đổi mật khẩu (bcrypt) + xoá token. 400 nếu token sai/hết hạn |
| GET | `/auth/me` | JWT | Trả user hiện tại |

- JWT payload: `{ sub: user.id, email, role }`, hết hạn theo `JWT_EXPIRES_IN`.
- `JwtStrategy.validate` **query DB mỗi request** để lấy user tươi → `request.user` luôn là `User` entity đầy đủ.
- Phân quyền: `@UseGuards(JwtAuthGuard, RolesGuard)` ở cấp controller + `@Roles(UserRole.ADMIN)` ở cấp route. Không có `@Roles` = mọi user đã đăng nhập đều vào được.
- `RegisterDto` không nhận `role` → mọi tài khoản đăng ký đều là `student`; muốn có admin phải sửa trực tiếp trong DB (hoặc qua `/auth/change-password/:id`).

### 2. Người dùng (`/api/v1/users`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| GET | `/users` | **admin** | Danh sách **phân trang** (`UsersQueryDto` = `PaginationQueryDto` + `role?`); `search` là `ILIKE` theo `fullName`/`email` → `PaginatedResult<User>`. (Trước 2026-09-19 trả mảng thô) |
| POST | `/users` | **admin** | Tạo tài khoản học sinh: body chỉ `{ fullName, email, phone? }` (gửi `role`/`password` → 400). Vai trò luôn `student`; mật khẩu 12 ký tự sinh ngẫu nhiên (`crypto.randomInt`), trả `{ user, temporaryPassword }` **một lần duy nhất** — không lưu bản rõ, không log, không gửi email. 409 nếu trùng email/phone |

### 3. Điểm danh (`/api/v1/attendance`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| POST | `/attendance/check-in` | user | Chỉ áp dụng buổi **online** (403 nếu offline); server tự tính `present`/`late` theo giờ (5 phút đầu = present, sau đó tới hết giờ = late — bắt buộc `note` là lý do, 400 nếu thiếu; quá giờ kết thúc → 400 từ chối). 404 nếu `scheduleId` không tồn tại, 409 nếu đã điểm danh buổi đó rồi (kể cả hai request đồng thời: UNIQUE `(user_id, schedule_id)` ở DB, vi phạm → 409 thay vì 500) |
| POST | `/attendance/manual` | **admin** | Điểm danh tay cho 1 học sinh + 1 buổi (dùng cho buổi offline qua roster); không áp rule giờ giấc |
| PUT | `/attendance/:id` | **admin** | Sửa `status`/`note` của 1 bản ghi đã có |
| GET | `/attendance` | user | Lịch sử điểm danh của chính mình (không phân trang) |
| GET | `/attendance/stats` | user | Thống kê `{ total, present, absent, late }` (tính trong service, không phải SQL aggregate) |
| GET | `/attendance/all` | **admin** | Toàn bộ bản ghi điểm danh, nhận `PaginationQueryDto` (`page`, `limit`, `search`) → `PaginatedResult<Attendance>` |

`AttendanceSweepService` (`@Cron(EVERY_5_MINUTES)`): quét `Schedule` đã kết thúc (so bằng JS `combineDateTime`, không phải SQL thô — DB server có thể lệch timezone với app) và chưa `absentSweptAt`, với mỗi buổi lấy học sinh của lớp trừ đi ai đã có `Attendance` → insert `Attendance { status: ABSENT }` cho phần còn lại, rồi set `absentSweptAt`. Idempotent: vừa lọc "chưa có attendance" vừa ghi bằng `insert().orIgnore()` trên UNIQUE `(user_id, schedule_id)`, nên cron chạy đè lên check-in/roster cũng không sinh bản ghi trùng.

### 4. Điểm số & Topic (`/api/v1/points`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| GET | `/points/topics` | user | Danh sách topic **phân trang** (`PaginationQueryDto`, `search` = `ILIKE` theo name, sort theo name) → `PaginatedResult<Topic>`. (Trước 2026-09-19 trả mảng thô) |
| POST | `/points/topics` | **admin** | Tạo topic; 409 nếu trùng tên |
| PUT | `/points/topics/:id` | **admin** | Cập nhật topic (`UpdateTopicDto`); 409 nếu đổi sang tên đã tồn tại |
| DELETE | `/points/topics/:id` | **admin** | Xoá topic. Còn buổi học/điểm/đề gắn với topic mà không có `?force=true` → **409 `{ message, dependents: { schedules, points, exams } }`**; có `force=true` mới xoá (kéo theo `schedules` + `points`, gỡ khỏi `exam_topics`) |
| GET | `/points` | user | Điểm của mình **gom nhóm theo topic**, kèm `scores[]` và `average` (làm tròn 2 chữ số) |
| GET | `/points/all` | **admin** | Toàn bộ điểm của mọi user, phân trang (`PointsQueryDto` = `PaginationQueryDto` + `classId?`); `search` khớp tên/email học sinh hoặc tên topic (trước đây bị bỏ qua); `classId` chỉ lấy điểm của học sinh thuộc lớp đó |
| POST | `/points` | **admin** | Chấm điểm cho user (score 0–100); set đúng FK `user`/`topic` qua `{ id: ... }`; 404 nếu topic không tồn tại |
| PUT | `/points/:id` | **admin** | Cập nhật điểm/note, có thể đổi `userId`/`topicId` (`UpdatePointDto`). Lưu ý: dòng điểm sinh từ đề kiểm tra (`exam_id` ≠ null) sẽ bị ghi đè ở lần chấm/nộp kế tiếp của đề đó |
| DELETE | `/points/:id` | **admin** | Xoá một điểm số |

### 5. Lịch học (`/api/v1/schedules`) — toàn bộ cần JWT
| Method | Route | Quyền |
|---|---|---|
| GET | `/schedules` | user — phân trang (`SchedulesQueryDto` = `PaginationQueryDto` + `classId?`; `search` khớp title/location), sort `sessionDate` rồi `startTime`; **không phải admin** thì tự lọc theo lớp user thuộc (query builder join `class_students`), `classId` giao thêm với tập đó |
| GET | `/schedules/:id` | user |
| GET | `/schedules/:id/roster` | **admin** — danh sách toàn bộ học sinh của lớp thuộc buổi học đó, kèm `Attendance` hiện có (`null` nếu chưa điểm danh); dùng cho màn roster (bắt buộc cho buổi offline) |
| POST | `/schedules` | **admin** — validate topic + lớp tồn tại trước khi tạo; body thêm `classId` (bắt buộc), `mode` (`online`/`offline`), `meetingLink` (bắt buộc nếu online) |
| PUT | `/schedules/:id` | **admin** — `UpdateScheduleDto` (một phần, **có validate**); bất biến "online ⇒ có `meetingLink`" được kiểm SAU KHI gộp với bản ghi đang lưu |
| DELETE | `/schedules/:id` | **admin** |

### 6. Lớp học (`/api/v1/classes`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| GET | `/classes` | user — chỉ lớp mình thuộc; **admin** — tất cả, cả hai đều phân trang (`PaginationQueryDto`) |
| GET | `/classes/:id` | user | Kèm `students[]` |
| POST | `/classes` | **admin** | Tạo lớp; 409 nếu trùng tên |
| PUT | `/classes/:id` | **admin** | `UpdateClassDto` |
| DELETE | `/classes/:id` | **admin** | Còn buổi học/đề mà không có `?force=true` → **409 `{ message, dependents: { schedules, exams, submissions } }`**; `force=true` mới xoá (kéo theo buổi học, đề, bài nộp; lịch sử điểm danh được giữ, `schedule` → null) |
| POST | `/classes/:id/students` | **admin** | Thêm học sinh, body `{ userIds: string[] }`; 404 nếu có id không tồn tại |
| DELETE | `/classes/:id/students/:userId` | **admin** | Gỡ 1 học sinh khỏi lớp |

`ClassesService` export `findStudentIds(classId)` và `findClassIdsForUser(userId)` — dùng nội bộ bởi `schedules`/`attendance`/`exams` để lọc theo lớp, không phải endpoint HTTP.

### 7. Đề kiểm tra (`/api/v1/exams`) — toàn bộ cần JWT
Mọi `:id`/`:studentId`/`:submissionId` đi qua `ParseUUIDPipe` (id sai định dạng → 400, không còn 500).

| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| GET | `/exams` | user | **Phân trang** (`ExamsQueryDto` = `PaginationQueryDto` + `classId?`) → `PaginatedResult`. Học sinh: chỉ đề của lớp mình, mỗi đề kèm `mySubmission` (lượt gần nhất, null nếu chưa nộp), `attemptsUsed`, `attemptsAllowed`, `bestScore` (cao nhất trong các lượt ĐÃ CHẤM, null nếu chưa có) và `availability`. Admin: tất cả, không gắn trạng thái lượt. (Trước 2026-09-19 trả mảng thô) |
| GET | `/exams/:id` | user | Kèm `questions[].options` (học sinh **không** thấy `isCorrect`). Học sinh: thêm `mySubmissions[]` (mọi lượt, kèm `answers[]`), `availability`, tóm tắt lượt; **403 nếu không thuộc lớp của đề** (không lộ nội dung đề) |
| POST | `/exams` | **admin** | `classId` + `topicIds[]` (≥1), `maxAttempts` (1–10, mặc định 1), `openAt`/`closeAt` tuỳ chọn (nullable; `closeAt` phải sau `openAt` → 400) |
| PUT | `/exams/:id` | **admin** | `UpdateExamDto` (một phần, có validate; gửi `null` để bỏ giới hạn thời gian). Đổi `classId` khi đề đã có bản nộp → 409 |
| DELETE | `/exams/:id` | **admin** | Kéo theo câu hỏi/bài nộp/đáp án/lượt cấp thêm; **điểm đã ghi được giữ** (`points.exam_id` → NULL) |
| POST | `/exams/:id/questions` | **admin** | Thêm 1 câu hỏi trong transaction; MC bắt buộc **đúng 1** option `isCorrect: true` (400 nếu 0 hoặc ≥ 2) |
| POST | `/exams/:id/questions/bulk` | **admin** | Nhập hàng loạt `{ questions: [...] }` (1–200 câu, `order` tuỳ chọn — bỏ trống thì nối tiếp sau câu cuối), **tất cả-hoặc-không**. Có câu sai → 400 `{ statusCode, error, message, errors: [{ index, message }] }` với `index` đếm từ 1 để FE tô đúng dòng, không ghi câu nào. FE đọc CSV/JSON/Excel **ở trình duyệt** rồi gửi JSON tới đây (API không nhận file) |
| POST | `/exams/:id/submit` | student | Nộp 1 lượt. Chỉ `student` thuộc lớp của đề (admin → 403; ngoài lớp → 403). Kiểm TOÀN BỘ bài làm trước khi ghi gì: `questionId` phải thuộc đề và không trùng, `selectedOptionId` phải thuộc **đúng câu đó** (400) — bài sai không để lại bản nộp rỗng. Toàn bộ nằm trong một transaction có `pg_advisory_xact_lock` theo (đề, học sinh). Hết lượt (`used >= maxAttempts + extra`) → 409; ngoài cửa sổ `openAt`–`closeAt` → 403 (trừ khi học sinh đã được cấp thêm lượt). MC tự chấm ngay; đề không có câu essay → `status = graded` và ghi điểm luôn, ngược lại `grading` chờ admin |
| POST | `/exams/:id/students/:studentId/reopen` | **admin** | "Mở lại": cộng **đúng 1** vào `extraAttempts` của học sinh (upsert nguyên tử), giữ nguyên lịch sử bản nộp; trả `{ attemptsUsed, attemptsAllowed }`. 400 nếu học sinh không thuộc lớp của đề |
| GET | `/exams/:id/attempts` | **admin** | Phân trang: mỗi học sinh của lớp → `{ student: { id, fullName, email }, attemptsUsed, attemptsAllowed, bestScore, availability, lastStatus, lastSubmittedAt }` |
| GET | `/exams/:id/submissions` | **admin** | Danh sách bài đang `grading` |
| GET | `/exams/:id/submissions/:submissionId` | **admin** | Chi tiết 1 bài nộp kèm `answers[]` — dùng để hiện form chấm tự luận |
| PUT | `/exams/:id/submissions/:submissionId/grade` | **admin** | Nhập `scores: { answerId, score }[]` cho câu essay. Chỉ chấm câu **essay** (MC → 400), `0 ≤ score ≤ điểm tối đa của câu` (vượt → 400), không chấm 2 lần cùng một câu, phải chấm đủ mọi câu essay. Được **chấm lại** bài đã `graded` (sửa điểm). `totalScore = autoScore + manualScore`; xong thì `status = graded` và cập nhật bảng điểm (xem dưới) |

**Quy tắc lượt làm bài** (`exam-attempts.ts`, hàm thuần — server tính, client không tự so đồng hồ):
- `attemptsAllowed = maxAttempts + extraAttempts`. `availability`: `no_attempts_left` (kiểm TRƯỚC) → nếu `extra > 0` thì `open` (bỏ qua cửa sổ thời gian, kể cả khi học sinh chưa dùng lượt thường nào — tránh lỗi lệch một) → `not_open` / `closed` theo `openAt`/`closeAt` → `open`.
- Chỉ admin mới cấp thêm lượt (`reopen`); mỗi lần đúng 1 lượt; không có thao tác "xoá lịch sử".
- Khoá chống đua ở hai tầng: advisory lock theo (đề, học sinh) **và** UNIQUE `(exam_id, student_id, attempt_number)`; vi phạm UNIQUE → 409.

**Chính sách điểm = LƯỢT CAO NHẤT** (`ExamsService.syncBestPoints`): với mỗi topic gắn với đề, mỗi (học sinh, đề, topic) giữ **đúng một** dòng `points` (liên kết bằng `points.exam_id`) bằng `MAX(total_score)` của các lượt đã chấm. Lượt mới cao hơn → dòng được cập nhật; chấm lại hạ điểm → dòng hạ theo; không bao giờ sinh thêm dòng. Điểm dùng nguyên `totalScore` cho mọi topic (không tách theo câu hỏi — đơn giản hoá v1). `syncBestPoints` **lấy `pg_advisory_xact_lock` theo (đề, học sinh) trước khi đọc** vì bảng `points` không có UNIQUE: từng có lỗi thật khi hai admin chấm đồng thời hai lượt của một học sinh → dòng điểm trùng và có khi sai điểm cao nhất (đã vá 2026-09-19, có test hồi quy).

### 8. Tài liệu (`/api/v1/documents`) — toàn bộ cần JWT
| Method | Route | Quyền |
|---|---|---|
| GET | `/documents` | user — phân trang (`DocumentsQueryDto` = `PaginationQueryDto` + `type?`; `search` khớp title; `type` lọc **ở server**), sort `createdAt` DESC |
| GET | `/documents/:id` | user (`ParseUUIDPipe`) |
| POST | `/documents` | **admin** — tự gán `createdBy` từ `@CurrentUser()` |
| PUT | `/documents/:id` | **admin** — `UpdateDocumentDto` |
| DELETE | `/documents/:id` | **admin** |

### 9. Tiến độ học tiếng Trung (`/api/v1/learning`) — cần JWT, chỉ của chính mình
| Method | Route | Mô tả |
|---|---|---|
| GET | `/learning/state` | `{ data, version, updatedAt }`; chưa có gì → `{ data: null, version: 0, updatedAt: null }` |
| PUT | `/learning/state` | Body `{ baseVersion, data }` — **compare-and-swap**. `baseVersion = 0` → `INSERT … ON CONFLICT (user_id) DO NOTHING RETURNING`; ngược lại `UPDATE … WHERE user_id = $1 AND version = $3 RETURNING` (version + 1). Không có dòng nào được ghi → **409 `{ statusCode, message, current }`** (`current` = bản hiện có, để client gộp rồi thử lại ngay). Trả `{ version, updatedAt }` |

- Server chỉ là **kho JSON có phiên bản theo user**; toàn bộ logic gộp nằm ở FE (`apps/web/src/app/core/learning/sync/`). Server không hiểu nội dung, chỉ kiểm: `data.format === 'attendx-learning-backup'`, `data.version` là số, `data.data.{settings,progress,srs}` là object (sai → 400), tổng ≤ **1 MB** (413). Body parser toàn cục 2 MB.
- Không có endpoint cho admin xem tiến độ học của học sinh (chưa thiết kế).

### 10. Nội dung học HSK (`/api/v1/content`) — cần JWT; ghi = admin (2026-09-26)

Bài học (`lesson.json`) + từ vựng (`words.json`) của skill `soan-giao-trinh-hsk-website` lưu ở Postgres, file pptx/ảnh/mp3 ở Cloudinary. Module `src/lessons/`.

- **Bảng (migration `1790410779435-CreateHskContentTables`)**: `words` (khoá `w-…` do người soạn đặt, `meaning`/`example` jsonb, `audio_url` + `audio_public_id`), `lessons` (khoá `hsk1-l01`, **`content` jsonb = nguyên lesson.json**, `status` draft|published, `UNIQUE(version, band, "order")` từ 2026-10-05 — xem bullet "Phiên bản HSK"), `lesson_assets` (uuid, FK CASCADE tới `lessons`, `kind` pptx|image|audio, `ref` = vị trí ghi trong `lesson.json` — xem `audio-target.ts`, `UNIQUE(lesson_id, kind, ref)`). Cột phẳng của `lessons` (title, word_count, block_types, est_minutes…) chỉ để lập mục lục.
- **Đọc**: `GET /content/index` (chỉ bài `published`, gom theo band), `GET /content/lessons/:id` (ghép mp3 từ `lesson_assets` vào `audio.url`, GIỮ `tts` làm dự phòng; admin thêm `?preview=true` để xem nháp), `GET /content/words?ids=&band=`. Từ 2026-09-26, **học sinh còn phải thuộc một lớp đã được MỞ bài đó** (xem bullet "Mở bài học cho lớp" bên dưới) — admin không bị lọc, luôn thấy mọi bài `published`.
- **Quản trị**: `GET /content/admin/lessons` (cả nháp, phân trang), `PATCH …/:id/status`, `DELETE …/:id` (bài đã đăng cần `?force=true` → 409 kèm `dependents`; xoá asset Cloudinary không còn ai dùng).
- **Mở bài học cho lớp (2026-09-26, bảng `lesson_openings`, migration `1790600000000-CreateLessonOpenings`)**: kiểm soát truy cập THẬT (không phải chỉ nhãn) — một bài `published` vẫn ẨN khỏi học sinh cho tới khi admin "mở" nó cho (các) lớp cụ thể; học sinh trong lớp đó mới thấy bài trong `index`/`lessons/:id`, ngoài lớp thì 404 y như bài chưa đăng (không lộ bài tồn tại). Không có role "giáo viên" riêng — admin thực hiện việc mở/đóng (hệ thống hiện chỉ có `admin`/`student`, xem `UserRole`). Endpoint: `POST /content/admin/lessons/:id/open` (`{ classId }`, mở lại lớp đã mở sẵn là no-op — không lỗi, không sinh dòng mới), `DELETE /content/admin/lessons/:id/open/:classId` (đóng — 404 nếu chưa từng mở), `GET /content/admin/lessons/:id/openings` (các lớp đang thấy được một bài — cho màn quản trị bài học), `GET /content/admin/classes/:classId/lessons` (mọi bài đã đăng kèm đã mở cho MỘT lớp cụ thể chưa — cho tab "Bài học" ở `apps/web/.claude/CLAUDE.md`, `features/admin/class-detail`). `LessonsService.index`/`getLesson` lọc bằng inner join `lesson_openings` × `ClassesService.findClassIdsForUser` (học sinh không thuộc lớp nào → mục lục rỗng, không truy vấn bảng `lessons`). Unit test ở `lessons.service.spec.ts` (repository giả). Đã kiểm tay đủ luồng thật (đăng ký admin/học sinh, tạo lớp, thêm học sinh, mở/đóng/mở-lại idempotent, RBAC 403 khi học sinh gọi endpoint admin, 404 lớp/bài không tồn tại, 400 classId sai định dạng UUID) bằng `curl` trên Postgres 16 tạm (khởi tạo bằng `initdb`/`pg_ctl`, không phải Docker) + app build thật khởi động cục bộ trong phiên viết tính năng này — không để lại trong repo, chưa có e2e-spec riêng (`test/lessons-import.e2e-spec.ts` chỉ phủ luồng import, chưa phủ `lesson_openings`).
- **Import 3 pha** (không dùng một multipart khổng lồ): `POST /content/admin/import/plan` (phân tích, KHÔNG ghi) → `POST …/import/files` (MỘT file, băm SHA-256 → tái dùng asset trùng, idempotent) → `POST …/import/commit` (một transaction; server kiểm lại mọi thứ và chỉ nhận URL asset của chính cloud mình — `CloudinaryService.isOwnAsset`). Client chỉ gửi danh sách file + JSON; **server** tự ghép audio theo TÊN FILE, không cần cấu hình gì thêm (`import-resolver.ts` + `audio-filename.ts`, hàm thuần có test).
- **`media` được ghi thẳng vào `lessons.content`** lúc commit (`pptxUrl` từ file trong thư mục thắng giá trị tác giả điền sẵn; không có file mới thì giữ giá trị cũ) rồi validate Ajv lại; commit trả về `lesson.json` đã điền để tác giả tải/ghi đè vào thư mục soạn. Audio từng câu KHÔNG nằm trong `content` (schema không có chỗ) mà ghép lúc đọc.
- **Phiên bản HSK 3.0/2.0 (2026-10-05, migration `1790700000000-AddHskVersionToLessonsAndWords`, CHƯA chạy trên Neon)**: `lessons.version` + `words.version` (varchar(8) DEFAULT '3.0' + CHECK ∈ {3.0, 2.0}; không dùng enum để thêm phiên bản sau khỏi `ALTER TYPE`), ràng buộc đổi `UNIQUE(band, order)` → `UNIQUE(version, band, order)`. Dữ liệu cũ tự là 3.0 (DEFAULT backfill), id bài 3.0 giữ `hsk1-l01`; 2.0 là `hsk1-v2-l01` (`hsk-version.ts`: `lessonIdOf`/`parseLessonId`/`MAX_BAND`). `down` XOÁ mọi bài không phải 3.0 (CASCADE `lesson_assets`/`lesson_openings`). `GET /content/index` trả `levels[]` theo (version, band), 3.0 trước; `LessonSummary`/`LevelSummary`/`ClassLessonRow`/`Word` có `version`; `GET /content/words` và `GET /content/admin/lessons` nhận `?version=`. Import: `crossCheckLesson` kiểm id↔version↔band↔order và band ≤ 6 cho 2.0; từ không khai version thừa hưởng bài, id từ đã thuộc phiên bản khác trong CSDL ⇒ lỗi (id từ là khoá toàn cục). Định dạng cho người soạn: `docs/dinh-dang-bai-soan.md` § 7. Kiểm: unit test (`lesson-validation.spec`, `lessons.service.spec`, `lesson-import.service.spec` mới), migration up/down/up + vi phạm UNIQUE/CHECK trên Postgres tạm, `synchronize` diff không lệch ở phần `version`; chưa chạy e2e import với Postgres thật.
- **Kiểm tra**: Ajv (draft-07, `schemas/*.ts` sinh từ 2 schema của skill — sửa ở nguồn rồi sinh lại) + `crossCheckLesson` (id khớp band/order, block trùng, answerId ∈ options, order là hoán vị tokens, matching không trùng cặp, speaker tồn tại…). Bài **đã đăng** mà bản mới làm mất id block/điểm ngữ pháp/bài tập bị chặn trừ `force` (tiến độ học sinh khoá theo `blockId`).
- **Ghép audio theo TÊN FILE, KHÔNG còn `audio-map.json`** (đổi 2026-09-27, đối chiếu `docs/hsk3-l01` — bản soạn trước đó ở `docs/hsk1-l01` có `audio-map.json` đã bị xoá khi đổi quy ước; `audio-map.parser.ts` cũ đã xoá hẳn). Quy ước ở `audio-filename.ts`: bài có một danh sách "khe" audio theo thứ tự cố định — mọi đoạn hội thoại trước (`dialogueBlock.passages[]`, đặt tên `…-p<N>.mp3`, N đếm từ 1 trong phạm vi đoạn hội thoại, khớp đúng số có sẵn trong `id` đoạn `l01-dialogue-p<N>`), rồi tới `media.audio[]` (đặt tên `…-t<N>.mp3`, N đếm TOÀN CỤC tiếp nối ngay sau đoạn hội thoại cuối — ví dụ 4 đoạn hội thoại thì bản ghi `media.audio[]` đầu tiên là `t5`). `import-resolver.ts` quét mọi file âm thanh trong thư mục bài (đệ quy, thường ở `<bài>/audio/`) và thử khớp từng file theo tên: đúng quy ước nhưng số/chữ cái sai khe ⇒ **lỗi** (không đoán bừa, xem `matchAudioFilename`); không theo quy ước (không có đuôi `-p<N>`/`-t<N>`) ⇒ chỉ cảnh báo "không dùng", không tải lên — file thiếu hoàn toàn với một khe cũng KHÔNG còn là lỗi (khác audio-map cũ: giờ không có "khai báo rồi thiếu", chỉ có "khớp được hay không"). Đích Cloudinary luôn `hsk-lessons/<id>/audio/<tên file bỏ đuôi>` (không còn tuỳ biến qua `cloudinaryFolder`); pptx → `hsk-lessons/<id>/slides.pptx`; ảnh → `hsk-lessons/<id>/images/`. `audio-target.ts` (giữ nguyên, không đổi) phân tích/kiểm/ghi `target` sinh ra từ bước ghép (`blocks[dialogue].passages[0].audioUrl`, `media.audio[3].url`…; chỉ nhận trường `audioUrl|url|fileUrl` của phần tử ĐÃ CÓ trong bài). `lesson_assets.ref` của audio = `target`. `ImportBundle` không còn field `audioMap`/`audioMapDir` (đã xoá khỏi `@attendx/shared-types`, DTO, `folder-scanner.ts` phía web).
- **Nhóm bản ghi cùng tên gợi ý (2026-10-05)**: `<alias>-t<k>` (hoặc `-p<k>`) = bản thứ k cùng alias (`matchAliasGroup`, chạy TRƯỚC đánh số toàn cục nên `workbook-listening-t1..t3` của HSK4 không bị đọc thành khe 1–3 = đoạn hội thoại); tên trần khi có > 1 bản cùng alias ⇒ không ghép. **Tên gợi ý suy ra (2026-10-05)**: `media.audio` không khai `key` vẫn nhận `…-pronunciation|workbook-listening|workbook-pronunciation|reading|writing|classroom.mp3` (`deriveAudioAlias` ở `audio-filename.ts`, suy từ `kind`+`hanzi`+`title`; phần sau `<id>-` phải đúng bằng alias; trùng alias ⇒ bỏ; không phân biệt hoa/thường, `_`≡`-`); thông báo "không dùng" kèm `describeSlotNames`. **Câu nghe sách bài tập ghép theo số câu (2026-10-05, `docs/hsk3-l01`: `…-workbook-q01…q20.mp3` ↔ câu nghe có nhãn `[BT 听力 N]`/`[WB Listening N]` ở đầu lời giải; không cần khai gì trong lesson.json — `workbookListeningNo` ở `audio-filename.ts`; hoặc khai `listen.audio.key`)**: khe `exercise` (target `blocks[exercises].items[i].audio.fileUrl`) không nằm trong đánh số p/t; `-q<N>` không có câu nhãn N ⇒ lỗi, bài không có câu nhãn nào ⇒ cảnh báo; hai câu cùng nhãn ⇒ lỗi (`crossCheckLesson`). `real-data.spec` giờ yêu cầu mọi FILE âm thanh ghép được, không còn đòi mọi khe đều có file. Chưa có quy ước cho nhãn `[BT 语音 N]`. **Mở rộng định dạng bài soạn (2026-10-04, tuỳ chọn — bài cũ vẫn hợp lệ; mô tả đầy đủ ở `docs/dinh-dang-bai-soan.md`)**: (1) `media.images[].key` + file `<id>-<key>.jpg` trong thư mục bài tự ghép (`imageKeyFromFileName` ở `lesson-media.ts`; khoá cũng nhận được từ `alt` dạng `"khoá: mô tả"`; `mergeImages` ở `lesson-import.service.ts` giữ `alt`/`key` của tác giả, điền URL theo file mới > URL tác giả > URL bản đã lưu cùng khoá — trước đây commit ghi đè cả mảng chỉ còn `{url}`); (2) `media.audio[].key` ghép file `…-<key>.mp3` KHÔNG cần `-t<N>` (`matchByKey` ở `audio-filename.ts`, khoá dài nhất thắng); (3) `image` ở bài tập và lựa chọn (`mc`/`listen`), `exercises.sections[]` (`id l<NN>-s<N>`, `title`, `instructions`, `skill`, `itemIds`, `images`, `audioKey`). `items` vẫn là danh sách phẳng (id bền vững cho tiến độ). `crossCheckLesson` bắt: khoá ảnh/âm thanh trùng hoặc được tham chiếu mà chưa khai, `itemIds` không có thật/lặp/thuộc hai phần, trùng id phần (lỗi); bài tập chưa thuộc phần nào và ảnh tham chiếu mà chưa có file/URL (cảnh báo, ở `import-resolver.ts`). Schema TS đã sửa tay (`KEY_PATTERN`) — **bản JSON Schema của skill `soan-giao-trinh-hsk-website` chưa có các trường này**, sinh lại từ skill sẽ làm mất. `Localized` trong schema bắt buộc cả `vi` lẫn `en` (kể cả `sections[].title`). Thử trên `docs/hsk2-l01`: `import/plan` ghép 7/7 audio + 18 ảnh; còn bị chặn vì `words.json` thiếu `w-ye`, `w-yiqi`.
- **Từ giống hệt phải nhận là giống hệt**: `jsonb` của Postgres đổi thứ tự khoá nên so `JSON.stringify` giữa DB và file luôn lệch (từng báo "6 từ khác bản cũ" ở mỗi lần import lại) — `lesson-import.service.ts` so bằng `canonical()` (khoá đã sắp xếp).
- **Quyền xem của học sinh** (commit `3144c5b`): bài `published` chỉ hiện với học sinh khi admin đã MỞ cho lớp của họ (`lesson_openings`); admin thấy mọi bài đã đăng. Luồng đầy đủ: import (nháp) → đăng → mở cho lớp.
- **`radicals`**: bản soạn thật có thêm `radicals: ["亻","尔"]` (mảng chuỗi, ngoài schema) → cột `words.radicals` jsonb (migration riêng `1790500000000-AddWordsRadicals`, KHÔNG nằm trong `CreateHskContentTables` vì bản đó đã chạy trên Neon); FE chuẩn hoá về `{char, meaning}`.
- **Cloudinary**: `CloudinaryService` tự tách `CLOUDINARY_URL` (`parseCloudinaryUrl`) hoặc dùng 3 biến rời, rồi `cloudinary.config({...})` tường minh. **Không** dựa vào việc SDK tự đọc `CLOUDINARY_URL`: SDK chỉ đọc `process.env` một lần lúc `require`, trước khi `ConfigModule` nạp `.env` → mọi upload lỗi `Must supply api_key` (lỗi thật 2026-09-26, làm hỏng cả `POST /documents/upload`). SDK cũng **bỏ mất nội dung phản hồi khi Cloudinary trả 403** (chỉ còn `unexpected status code - 403`) → `describeUploadError` diễn giải thành "API key thiếu quyền create". 2026-09-26: key trong `.env` local là khoá **chỉ đọc** (ping/Admin API đọc được, mọi upload 403) — cần khoá có quyền upload, ở cả `.env` lẫn Render.
- **Kiểm chứng**: `test/lessons-import.e2e-spec.ts` (Postgres thật, Cloudinary giả; bỏ qua nếu không đặt `E2E_DATABASE_URL` trỏ localhost) — chạy `E2E_DATABASE_URL=postgresql://… bunx jest --config ./test/jest-e2e.json lessons-import`. Jest e2e cần `test/setup-e2e.ts` (polyfill `crypto` vì sandbox vm của Jest không thấy global của Node).

## Quy ước code (giữ nguyên khi thêm feature mới)

- **Cấu trúc module**: mỗi feature = 1 thư mục chứa `*.entity.ts`, `*.service.ts`, `*.controller.ts`, `*.module.ts`, `dto/`. Module import `TypeOrmModule.forFeature([...])`, export service.
- **Validation**: mọi input là DTO class với `class-validator`. `ValidationPipe` global bật `whitelist`, `forbidNonWhitelisted` (gửi thừa field → **400**), `transform`.
- **Swagger**: mọi field entity/DTO có `@ApiProperty` / `@ApiPropertyOptional` kèm `example`; controller có `@ApiTags`, `@ApiOperation({ summary })`, `@ApiResponse`, `@ApiBearerAuth()` cho route cần token.
- **Ngôn ngữ**: message lỗi và mô tả Swagger viết **tiếng Việt**; tên biến/hàm/class viết tiếng Anh. Route admin có prefix `[Admin]` trong `summary`.
- **Ẩn field nhạy cảm**: `password` dùng `@Exclude()` + `ClassSerializerInterceptor` (đăng ký global ở `main.ts`, một số controller còn khai báo lại `@UseInterceptors(ClassSerializerInterceptor)`).
- **Lỗi**: dùng exception có sẵn của Nest — `ConflictException` (trùng), `NotFoundException` (không tìm thấy), `UnauthorizedException` (auth), `ForbiddenException`, `PayloadTooLargeException`. Không có exception filter tùy chỉnh. Lỗi kèm dữ liệu cho FE (`dependents`, `errors[]`, `current`) đặt trong body của `ConflictException`/`BadRequestException({ statusCode, message, ... })`.
- **DTO cập nhật (PUT)**: dùng `Update*Dto extends PartialType(Create*Dto)` với `PartialType` của **`@nestjs/swagger`** (giữ cả decorator validate lẫn Swagger). **KHÔNG** khai báo tham số controller là `Partial<CreateXDto>`: `Partial<>` biên dịch ra metatype `Object`, mà `ValidationPipe` bỏ qua `Object` → mất `whitelist`/`forbidNonWhitelisted`/kiểm kiểu, rồi `Object.assign(entity, dto)` ghi mọi field client gửi. Đây từng là lỗi thật ở 7 endpoint PUT; `common/update-dto-validation.spec.ts` chạy `ValidationPipe` thật trên từng `Update*Dto` để chặn tái phát. Ràng buộc chéo field (vd online ⇒ có `meetingLink`) phải kiểm ở service **sau khi gộp** với bản ghi hiện có.
- **Ghi nhiều bước / chống đua**: `DataSource.transaction(em => …)` cho mọi thao tác ghi nhiều dòng (`submit`, `grade`, `addQuestion*`) và **kiểm hết đầu vào trong bộ nhớ TRƯỚC khi ghi** (từng có lỗi: ghi bản nộp trước, kiểm bài sau → bài sai để lại bản nộp rỗng làm học sinh mất lượt). Mẫu "đọc rồi ghi" trên bảng không có UNIQUE phải tuần tự hoá bằng `SELECT pg_advisory_xact_lock(hashtext($1))` với khoá dạng `exam-submit:{examId}:{studentId}` / `exam-points:{examId}:{studentId}` (lấy TRƯỚC lần đọc). Nơi có UNIQUE thì bắt `isUniqueViolation()` (`common/utils/pg-error.util.ts`) → `ConflictException`; cron dùng `insert().orIgnore()`; ghi có phiên bản dùng compare-and-swap (`UPDATE … WHERE version = $n RETURNING`, xem `LearningService.put`). Thứ tự lấy khoá phải nhất quán để tránh deadlock (`submit`: exam-submit → exam-points; `grade`: chỉ exam-points).
- **Mọi `:id` là uuid** → `ParseUUIDPipe` (id sai định dạng → 400 thay vì 500 từ Postgres).
- **Danh sách**: kế thừa `PaginationQueryDto` (thêm field lọc nếu cần) và trả `PaginatedResult<T>`; không thêm endpoint danh sách trả mảng thô mới.
- **Relation** đều để `eager: true` → service không cần `relations: [...]` khi find.
- Import nội bộ: **luôn dùng đường dẫn tương đối** (`../users/user.entity`). Import tuyệt đối `src/...` chạy được khi build (`tsc` viết lại) nhưng **jest không resolve được** (`Cannot find module 'src/users/user.entity'`) — 5 chỗ còn sót đã được đổi sang tương đối khi viết test cho `exams`/`users`.
- **Lọc theo quan hệ trong `where`: luôn truyền `{ id: x.id }`, KHÔNG truyền cả entity đầy đủ.** `where: { user: fullUserEntity }` khiến TypeORM so khớp **mọi cột** của bảng liên quan (kể cả `created_at`/`updated_at`) thay vì chỉ khóa chính — trong thực tế từng khiến `AttendanceService.checkIn`/`findMyAttendance` không bao giờ khớp được bản ghi nào (lệch độ chính xác mili-giây giữa object JS và giá trị lưu trong Postgres), lặng lẽ làm hỏng cả việc chặn điểm danh trùng lẫn `GET /attendance`. Đã sửa bằng `where: { user: { id: user.id } }`.

## Lưu ý / nợ kỹ thuật đã biết

Những điểm dưới đây là sai lệch có thật trong code hiện tại — cân nhắc khi sửa, đừng vô tình "chuẩn hóa" nhầm:

1. ~~`POST /auth/change-password/:id` không có guard nào~~ — **đã vá**: route hiện có `@UseGuards(JwtAuthGuard)` + kiểm tra `currentUser.id !== id && role !== ADMIN` → 403, và `UpdateUserDto` không còn field `role`.
2. ~~`UsersService.update` kiểm tra trùng email/phone kể cả chính user đang sửa~~ — **đã vá**: truy vấn dùng `{ email: dto.email, id: Not(id) }` (tương tự cho `phone`) nên loại trừ đúng user hiện tại.
3. ~~`PointsService.addPoint` không set FK `user`/`topic`~~ — **đã vá**: giờ map đúng `{ user: { id: dto.userId }, topic: { id: dto.topicId } }` (`points.service.ts`). Module `points` hiện có CRUD đầy đủ cho cả `points` và `topics` (update/remove trước đây chưa tồn tại khi note này được viết).
4. ~~`Attendance.scheduleId` là cột string thường, không có FK tới `schedules`~~ — **đã vá trên local**: `Attendance.schedule` giờ là `ManyToOne(() => Schedule, { eager: true, onDelete: 'SET NULL', nullable: true })`. Cố ý dùng `SET NULL` chứ không `CASCADE` — xoá một buổi học **không** xoá lịch sử điểm danh đã ghi nhận, chỉ khiến `schedule` thành `null`. `checkIn()` validate schedule tồn tại trước (404 nếu không). FE cũng đã cập nhật tương ứng. **Migration đưa lên Neon** (`migrations/1785339168718-CatchUpAttendanceScheduleFkAndDocumentUuid.ts`, dọn orphan `schedule_id` trước khi thêm FK) **đã chạy trên Neon** — tự động qua `migrationsRun` khi deploy, không qua backup/review tay (xem mục #8).
5. ~~`Document.id` vẫn là int, khác các entity khác đã UUID~~ — **đã vá trên local**: `@PrimaryGeneratedColumn('uuid')`, controller đổi `ParseIntPipe` → `ParseUUIDPipe`. FE cũng đã cập nhật. **Migration đưa lên Neon** (cùng file catch-up ở mục #4 — thêm cột uuid mới, backfill, đổi PK) **đã chạy trên Neon**; vì bảng `documents` trên prod có dữ liệu thật với PK int (không map int → uuid giữ nguyên ý nghĩa cũ được) nên **xác minh lại dữ liệu `documents` trên Neon bằng tay**.
6. ~~[ERD.md](ERD.md) lỗi thời~~ — **đã viết lại (2026-09-19)** từ schema Postgres thật sau khi chạy đủ 7 migration (16 bảng, 26 FK, UNIQUE, luật xoá). **Đã cập nhật lại (2026-09-26)** cho `words`/`lessons`/`lesson_assets`/`lesson_openings` (nay 20 bảng, 31 FK) — số liệu tính tay từ entity + đối chiếu bằng `synchronize: true` trên Postgres tạm (không phải `pg_dump` từ Neon thật như lần viết đầu, vì phiên này không có Neon). `dependents` của `DELETE /classes/:id` **chưa đếm** `lesson_openings` bị xoá theo (xem ERD.md § "Luật xoá") — hậu quả nhỏ (chỉ mất trạng thái "đã mở", mở lại được ngay) nên chưa vá.
7. ~~CORS mở `origin: '*'`~~ — **đã vá**: cấu hình được qua env `CORS_ORIGIN` (danh sách origin cách nhau dấu phẩy), mặc định vẫn `'*'` nếu không set để không phá vỡ deploy hiện tại — **production nên set `CORS_ORIGIN` tường minh**. `JWT_SECRET` ~~còn fallback `'default_secret'`~~ — **đã vá (2026-09-19)**: production mà thiếu/còn giá trị mặc định thì API **không khởi động** (xem § Cấu hình). `main.ts` ghi cảnh báo khi production mà `CORS_ORIGIN` trống.
8. ~~Không có migration (`synchronize: true`)~~ — **đã vá (2026-07-30)**: chuyển sang TypeORM migration thật, `migrationsRun: true` tự chạy khi khởi động. Xem `../../.claude/CLAUDE.md` § "Migration TypeORM". Hiện có **11** migration (danh sách đủ ở § "Cấu trúc thư mục" và `ERD.md`). Ghi nhận cũ: 3 cái đầu (catch-up, 6 tính năng, `users.role` default) đã chạy trên Neon prod — tự động khi deploy Render chứ không qua review tay; cái thứ 4 (`RestoreLegacyTableDefaults`) từng ghi là "chờ deploy". Theo `apps/web/.claude/CLAUDE.md` § "Nội dung HSK trong CSDL", `1789818500515`/`1789823363209`/`1790410779435`/`1790500000000` (#6, #7, #9, #10) **nhiều khả năng đã chạy trên Neon** vì `bun run dev` local từng trỏ `.env` vào Neon — xác minh bằng `SELECT name FROM migrations ORDER BY id`. **`1790600000000-CreateLessonOpenings` (#11, "mở bài học cho lớp") CHƯA từng chạy ở bất kỳ đâu ngoài Postgres tạm của phiên này** — không có seed data cần lo, an toàn deploy thẳng; Render tự chạy khi khởi động, migration lỗi ⇒ API không lên.
12. **Bảng đời đầu trên Neon thiếu DEFAULT** → insert không truyền cột sẽ `23502`. Đã làm `/auth/register` chết 2 lần (`users.role`, `users.created_at`). Chi tiết + quy tắc "không sửa migration đã chạy" ở `../../.claude/CLAUDE.md` § "Migration TypeORM".
9. ~~`AuthService.changePassword` trả `Promise<void>` → response rỗng~~ — **đã vá**: giờ trả `{ message: 'Cập nhật thông tin thành công' }`.
10. **Test** (129 test / 12 suite, `bun run test`): có cho auth, `exams` (service + `exam-scoring` + `exam-attempts`), `users` (+ `temporary-password`), `learning`, `jwt-secret`, `update-dto-validation` (ValidationPipe thật) và `contract.spec.ts` (kiểm hợp đồng entity/DTO ↔ `@attendx/shared-types` — **chỉ có tác dụng khi chạy `bun run typecheck`**: jest chạy `isolatedModules` nên không kiểm kiểu, còn `nest build` loại file spec; đã thử phá hợp đồng cố ý: `jest` và `nest build` vẫn xanh, `tsc --noEmit` mới đỏ). Service test dùng `DataSource.transaction` giả chạy callback với EntityManager giả — **chứng minh logic và thứ tự lấy khoá, KHÔNG chứng minh hành vi đua thật**; các lỗi đua đã được kiểm bằng script chạy trên API + Postgres thật (bắn request song song). **Chưa có test cho** attendance/points/schedules/documents/classes.
11. ~~Token quên mật khẩu không có cơ chế dọn~~ — **đã vá**: `ResetTokenCleanupService` (`@Cron(EVERY_DAY_AT_3AM)`) gọi `UsersService.clearExpiredResetTokens()`.
13. ~~Không có UNIQUE ở DB cho điểm danh / bài nộp~~ — **đã vá**: `attendances (user_id, schedule_id)` và `exam_submissions (exam_id, student_id, attempt_number)`, cộng advisory lock ở `submit`. **Vẫn không có UNIQUE** cho `points (user_id, exam_id, topic_id)`: "một dòng điểm mỗi (học sinh, đề, topic)" chỉ được đảm bảo bằng transaction + advisory lock trong `syncBestPoints`, nên **ghi thẳng vào `points` bằng đường khác (SQL tay, `POST /points` cho cùng topic) vẫn có thể tạo dòng trùng** mà DB không chặn.
14. ~~Xoá dây chuyền không có chốt chặn~~ — **đã vá ở tầng API** (409 + `dependents` trừ khi `?force=true`); schema vẫn `CASCADE` nên xoá thẳng trong DB vẫn dây chuyền.
15. **Mật khẩu tạm của học sinh do admin tạo không buộc đổi ở lần đăng nhập đầu** (chưa có cờ `mustChangePassword`) — học sinh vẫn dùng mật khẩu tạm được cho tới khi tự đổi qua `POST /auth/change-password/:id`.
16. **Điểm sửa tay (`PUT /points/:id`) cho dòng điểm sinh từ đề kiểm tra sẽ bị ghi đè** ở lần chấm/nộp kế tiếp của đề đó (chính sách "lượt cao nhất").
17. ~~Lint còn 7 lỗi + 2 cảnh báo~~ — **đã sạch (2026-09-26)**: `eslint` 0 lỗi / 0 cảnh báo. `bun run lint` vẫn có `--fix`; dùng `bun run lint:check` khi chỉ muốn kiểm tra (CI dùng cái này).

## Đợt 2 — đã triển khai 2026-09-19 (thiết kế chốt 2026-07-30)

Sáu hạng mục của kế hoạch đợt 2 đã code xong ở cả API lẫn web; hành vi thật nằm ở § "Chức năng đã xây dựng" (mục 2, 4–9) — không lặp lại ở đây. Chỉ ghi những chỗ **khác kế hoạch ban đầu** hoặc **quyết định đáng nhớ**:

- **Lượt làm bài**: reopen cấp thêm **đúng 1 lượt** (không reset, không xoá lịch sử). Lượt cấp thêm (`extraAttempts > 0`) **bỏ qua toàn bộ cửa sổ `openAt`/`closeAt`** (kế hoạch cũ chỉ nói bỏ qua cho "lượt cấp thêm" — nhưng học sinh chưa dùng lượt thường nào mà đề đã đóng sẽ bị khoá dù admin đã mở lại). `no_attempts_left` được xét trước cửa sổ thời gian.
- **Điểm khi làm lại đề = lượt cao nhất** (chốt với người dùng 2026-09-19): một dòng `points` cho mỗi (học sinh, đề, topic), liên kết bằng cột mới `points.exam_id`.
- **Nhập câu hỏi từ file — KHÁC kế hoạch**: kế hoạch cũ định thêm `xlsx` + `POST /exams/:id/questions/import` nhận file (`FileInterceptor`). **Không làm vậy**: `xlsx` trên npm dừng ở 0.18.5 (bản có vá bảo mật chỉ phát hành ngoài npm) và API không có hạ tầng upload nhị phân. Thay vào đó FE đọc CSV/JSON/Excel **ở trình duyệt** (`read-excel-file`, chunk nạp lười) rồi gửi JSON tới `POST /exams/:id/questions/bulk` (tất cả-hoặc-không, ≤ 200 câu). Import **chỉ thêm câu hỏi vào đề đã có**, không tạo đề mới.
- **Mật khẩu học sinh**: do hệ thống sinh, trả một lần trong response, không gửi email, chưa buộc đổi khi đăng nhập lần đầu (nợ #15).
- **Lọc theo lớp**: `classId` cho `GET /schedules`, `GET /points/all`, `GET /exams`; `type` cho `GET /documents`.
- **Ba endpoint danh sách đổi hình dạng (breaking)**: `GET /users`, `GET /exams`, `GET /points/topics` — mảng → `PaginatedResult`. Deploy API trước web.
- **Đợt vá toàn vẹn dữ liệu / bảo mật đi kèm** (làm trước đợt 2, cùng ngày): `submit()` transaction + kiểm đáp án thuộc đúng câu + kiểm học sinh thuộc lớp; `grade()` chặn điểm vượt trần/chấm câu MC/nhân đôi điểm; 7 endpoint PUT bật validate; UNIQUE điểm danh; 409 + `force` khi xoá dây chuyền; `JWT_SECRET` bắt buộc ở production; cron dọn token.

## Lộ trình 6 tính năng — đã triển khai 2026-07-30

Từng là bản thiết kế chốt cùng người dùng ngày 2026-07-27; đã viết code đầy đủ (backend + frontend) ngày 2026-07-30. Toàn bộ entity/endpoint đã lên ở § "Mô hình dữ liệu" và § "Chức năng đã xây dựng" (mục 3, 5, 6, 7) phía trên — không lặp lại ở đây. Vài quyết định v1 giữ nguyên như thiết kế ban đầu, đáng nhớ khi đọc code:

- Mỗi câu trắc nghiệm **chỉ có đúng 1 đáp án đúng** (không hỗ trợ multi-select) — giờ được **ép ở service** (0 hoặc ≥ 2 → 400), không chỉ là giả định.
- Chấm đề kiểm tra dùng nguyên `totalScore` cho **mọi** topic gắn với đề (không tách điểm theo từng câu hỏi/topic) — đơn giản hoá v1.
- ~~`Exam.openAt`/`closeAt` chưa validate ở service~~ — **đã có (đợt 2)**: `submit` kiểm cửa sổ, DTO kiểm `closeAt` sau `openAt`; xem § 7.
- Cron quét vắng mặt so sánh giờ bằng JS (`combineDateTime`) chứ không phải SQL thô — bug thật đã gặp khi test: DB server (Postgres container) và app chạy khác timezone khiến so sánh SQL trực tiếp `(session_date + end_time) < NOW()` lệch giờ.
- Xem `../../.claude/CLAUDE.md` § "Migration TypeORM" — các migration đã chạy trên Neon (tự động khi deploy); không bao giờ sửa migration đã chạy.
  - `GET /exams/:id` — học sinh xem đề (KHÔNG trả `isCorrect` của option, tránh lộ đáp án qua API); admin xem đầy đủ.
