# Attendance API — Hướng dẫn cho Claude Code

Backend REST API cho hệ thống điểm danh lớp học (NestJS 11 + TypeORM + PostgreSQL + JWT).
Đây là workspace `attendance-api` trong monorepo Turborepo — xem `../../.claude/CLAUDE.md` ở thư mục gốc.
Frontend đi kèm: `../web` (Angular 21 + SSR + Tailwind 4), tài liệu ở `../web/.claude/CLAUDE.md`.
Frontend đã nối toàn bộ endpoint đọc/ghi, **kể cả admin** (CRUD lịch học/tài liệu/topic, chấm điểm — 4 màn `features/admin/*`, route `admin/*`, gated bởi `adminGuard`). Bản API frontend production đang trỏ tới `https://attendance-api-mauve.vercel.app/api/v1/`; frontend production ở `https://attendance-hsk.vercel.app/`.

Lưu ý khi đổi API: frontend bám sát shape response hiện tại (entity thô, không envelope) và bật `forbidNonWhitelisted` nghĩa là mọi field thừa client gửi lên đều thành 400 — đổi DTO thì phải sửa `core/models/requests/` bên web.

## Lệnh thường dùng

Package manager là **bun** (không dùng yarn nữa sau khi vào monorepo). Chạy từ `apps/api`:

```bash
bun run dev         # nest start --watch
bun run start:prod  # chạy bản build (node dist/main)
bun run build       # nest build
bun run lint        # eslint --fix trên src/, apps/, libs/, test/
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
| `NODE_ENV` | development | chi phối `synchronize`, `logging`, `ssl` của TypeORM |
| `DB_HOST` / `DB_PORT` / `DB_USERNAME` / `DB_PASSWORD` / `DB_DATABASE` | localhost / 5432 / postgres / postgres / attendance_db | |
| `JWT_SECRET` | `default_secret` | |
| `JWT_EXPIRES_IN` | `7d` | |
| `FRONTEND_URL` | `http://localhost:4200` | dùng để build link trong email đặt lại mật khẩu (`/reset-password?token=...`) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | trống / 587 / false / — / — / `AttendX <no-reply@attendx.local>` | `MailService` (`src/mail/`). Nếu `SMTP_HOST` trống thì **không gửi email thật**, chỉ log link ra console — tiện cho dev local không có SMTP |
| `CORS_ORIGIN` | trống → `'*'` | danh sách origin được phép, cách nhau bởi dấu phẩy (`main.ts`). Để trống giữ hành vi cũ (mở toàn bộ) — **production nên set** để tránh mở CORS toàn cục |

> **Môi trường dev local (máy hiện tại)**: `.env` (gitignore) đang trỏ Postgres tới container Docker có sẵn tên `postgres` (`localhost:5432`, user/pass `postgres`, db `attendance_db` — container này còn có `flashcard_db` của app khác, **không phải docker-compose của repo này**, đừng tạo docker-compose mới). Trước đây `.env` trỏ tới Neon (cloud) yêu cầu SSL nhưng `ssl` trong `app.module.ts` chỉ bật khi `NODE_ENV === 'production'` → chạy `bun run dev` với Neon ở chế độ dev sẽ báo lỗi `connection is insecure (try using sslmode=require)`. Đây là hạn chế có thật của code (không tự bật SSL cho dev khi cần) — cân nhắc sửa điều kiện `ssl` nếu sau này quay lại dùng DB cloud yêu cầu SSL trong lúc dev.

TypeORM được cấu hình inline trong [app.module.ts](src/app.module.ts) bằng `forRootAsync`.
**Không còn `synchronize`** — đã chuyển sang migration TypeORM thật (2026-07-30), `migrationsRun: true` nên app tự chạy migration còn thiếu mỗi lần khởi động (dev lẫn prod). CLI dùng [src/data-source.ts](src/data-source.ts), trỏ vào `dist/` đã build (không phải `src/*.ts`) vì entity dùng import tuyệt đối `src/...` mà `ts-node` không tự resolve được — script `migration:*` đã tự `bun run build` trước khi chạy CLI, xem § "Lệnh thường dùng". Migration nằm ở `src/migrations/`, mỗi file build tương ứng ra `dist/migrations/`.
File [database.config.ts](src/config/database.config.ts) là một `registerAs('database')` **hiện không được import ở đâu cả** (dead code, giữ lại như bản dự phòng).

## Cấu trúc thư mục

```
src/
├── main.ts                  # bootstrap: prefix api/v1, CORS (CORS_ORIGIN, mặc định '*'), ValidationPipe, ClassSerializerInterceptor, Swagger
├── app.module.ts            # ConfigModule (global) + TypeOrmModule.forRootAsync + ScheduleModule.forRoot() + 8 feature module
├── app.controller.ts        # GET / → "Hello World!" (health check thô)
├── app.service.ts
├── data-source.ts           # DataSource riêng cho TypeORM CLI (migration:generate/run/revert), trỏ vào dist/
│
├── migrations/               # migration TypeORM (build ra dist/migrations/) — 4 file, KHÔNG sửa file đã chạy
│   ├── 1785339168718-CatchUpAttendanceScheduleFkAndDocumentUuid.ts   # catch-up cho Neon: attendances.schedule FK thật + documents.id → uuid
│   ├── 1785340045100-AddClassesSchedulesExtensionsAndExams.ts        # bảng/cột cho 6 tính năng lớp học (classes, class_students, exams…, schedules.mode/class_id…)
│   ├── 1785340900000-FixUsersRoleDefault.ts                          # vá DEFAULT của users.role
│   └── 1785419260528-RestoreLegacyTableDefaults.ts                   # vá DEFAULT còn thiếu ở các bảng đời đầu trên Neon
│
├── config/
│   └── database.config.ts   # registerAs('database') — chưa dùng
│
├── common/                  # dùng chung, không phải module
│   ├── decorators/
│   │   ├── current-user.decorator.ts   # @CurrentUser() → request.user
│   │   └── roles.decorator.ts          # @Roles(UserRole...) + ROLES_KEY
│   ├── guards/
│   │   └── roles.guard.ts              # đọc metadata roles, so với user.role
│   └── dto/
│       ├── pagination-query.dto.ts     # { page=1, limit=20 (max 100), search? } — dùng chung cho findAll của attendance/points/schedules/documents
│       └── paginated-result.ts         # interface PaginatedResult<T> { items, total, page, limit }
│
├── users/
│   ├── user.entity.ts       # + enum UserRole { ADMIN, STUDENT }
│   ├── users.service.ts     # create / update / findByEmail / findById / findAll / reset-token helpers
│   ├── users.controller.ts  # GET /users — [Admin] danh sách user (dùng cho dropdown instructor/student ở FE)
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
│   ├── attendance-sweep.service.ts  # @Cron(EVERY_5_MINUTES) — quét buổi đã kết thúc, insert Attendance ABSENT cho học sinh chưa điểm danh
│   ├── attendance-time.util.ts      # combineDateTime() dùng chung — tính bằng JS (timezone Node) thay vì SQL thô (tránh lệch giờ với DB server)
│   └── dto/create-attendance.dto.ts, manual-attendance.dto.ts, update-attendance.dto.ts
│
├── points/                  # điểm số + topic (2 entity trong 1 module) — CRUD đầy đủ cả hai
│   ├── topic.entity.ts
│   ├── point.entity.ts
│   ├── points.service.ts    # topics: createTopic/findAllTopics/findTopicById/updateTopic/removeTopic; points: addPoint/findOne/updatePoint/removePoint/findMyPoints/findAll/getMyPointsByTopic
│   ├── points.controller.ts
│   └── dto/create-point.dto.ts, create-topic.dto.ts
│
├── classes/                 # lớp học — quan hệ nhiều-nhiều với học sinh
│   ├── class.entity.ts      # ManyToMany(User) qua JoinTable class_students
│   ├── classes.service.ts   # CRUD + addStudents/removeStudent + findStudentIds/findClassIdsForUser (dùng bởi schedules/attendance/exams)
│   ├── classes.controller.ts
│   └── dto/create-class.dto.ts, manage-students.dto.ts
│
├── schedules/               # lịch học (CRUD đầy đủ) — gắn lớp, online/offline, roster
│   ├── schedule.entity.ts   # + enum ScheduleMode { ONLINE, OFFLINE }; `class` khai báo ManyToOne nhưng cột `class_id` ở DB **cho phép NULL** (buổi học tạo trước khi có lớp), meetingLink, absentSweptAt
│   ├── schedules.service.ts # findAll lọc theo lớp của user (query builder join class_students) nếu không phải admin; getRoster()
│   ├── schedules.controller.ts  # + GET /:id/roster [Admin]
│   └── dto/create-schedule.dto.ts
│
├── exams/                   # đề kiểm tra — trắc nghiệm + tự luận
│   ├── exam.entity.ts, exam-question.entity.ts, exam-question-option.entity.ts, exam-submission.entity.ts, exam-answer.entity.ts
│   ├── exams.service.ts     # create/update/remove, addQuestion, findAll/findOne (ẩn isCorrect với học sinh), submit (tự chấm MC), grade (chấm tay essay) → tạo Point khi graded
│   ├── exams.controller.ts
│   └── dto/create-exam.dto.ts, create-exam-question.dto.ts, submit-exam.dto.ts, grade-exam.dto.ts
│
└── documents/               # tài liệu học tập (CRUD đầy đủ)
    ├── document.entity.ts   # + enum DocumentType { SLIDE, VIDEO, PDF, LINK, OTHER }; id là uuid (controller dùng ParseUUIDPipe)
    ├── documents.service.ts
    ├── documents.controller.ts
    └── dto/create-document.dto.ts
```

Tài liệu bổ sung ở root: [ERD.md](ERD.md) (sơ đồ Mermaid — **đã lệch so với code hiện tại**, xem mục Lưu ý), [LIBRARIES.md](LIBRARIES.md) (giải thích thư viện dùng trong dự án).

## Kiến trúc module & luồng request (đối chiếu mã 2026-09-19)

- `AppModule` = `ConfigModule` (global, `.env`) + `TypeOrmModule.forRootAsync` (postgres, `autoLoadEntities`, `migrationsRun: true`, SSL `rejectUnauthorized:false` khi `NODE_ENV=production`) + `ScheduleModule.forRoot()` + 8 feature module: Auth, Users, Attendance, Points, Schedules, Documents, Classes, Exams. `MailModule` **không** nằm trong `AppModule` — chỉ `AuthModule` import nó.
- Phụ thuộc giữa module: `Auth → Users, Mail`; `Attendance → Classes`, `Schedules → Classes`, `Exams → Classes` (để gọi `ClassesService.findStudentIds/findClassIdsForUser`). Các module còn lại chỉ dùng repository của chính mình. `SchedulesModule` cũng đăng ký repository `Attendance` (dựng roster); `AttendanceModule` đăng ký `Schedule` và `User`.
- Luồng một request: CORS → `ValidationPipe` (whitelist + forbidNonWhitelisted + transform) → `JwtAuthGuard` (`JwtStrategy.validate` query DB lấy user tươi) → `RolesGuard` (`@Roles(admin)`) → controller → service → repository TypeORM → PostgreSQL; response qua `ClassSerializerInterceptor` (ẩn field `@Exclude()` như `password`).
- Guard: `register`, `login`, `forgot-password`, `reset-password` là công khai; mọi endpoint còn lại cần JWT (guard đặt ở cấp controller, trừ `auth` đặt theo route). Tổng **50 endpoint** nghiệp vụ (+ `GET /` health check thô ở `AppController`).
- Cron: chỉ có `AttendanceSweepService` (5 phút/lần; đọc `Schedule`, ghi `Attendance`).
- Swagger ở `/api/docs` (`persistAuthorization`); `main.ts` chỉ khai báo tag cho Auth/Users/Attendance/Points/Schedules/Documents — Classes và Exams chưa có mô tả tag.

## Mô hình dữ liệu

| Bảng | Khóa chính | Quan hệ | Ghi chú |
|---|---|---|---|
| `users` | uuid | — | `email` unique, `phone` unique nullable, `password` `@Exclude()`, `role` enum default `student`, `resetPasswordTokenHash`/`resetPasswordExpiresAt` nullable + `@Exclude()` (SHA-256 hash của token quên mật khẩu, TTL 30 phút) |
| `attendances` | uuid | `user_id` → users (eager, CASCADE), `schedule_id` → schedules (eager, **SET NULL** — local only, xem nợ kỹ thuật #4) | `status` enum default `present` |
| `topics` | uuid | — | `name` unique |
| `points` | uuid | `user_id` → users, `topic_id` → topics (đều eager, CASCADE) | `score` decimal(5,2) |
| `classes` | uuid | `students` ManyToMany `users` qua bảng trung gian `class_students` | `name` unique |
| `schedules` | uuid | `instructor_id` → users, `topic_id` → topics, `class_id` → classes (đều eager, CASCADE) | `session_date` date, `start_time`/`end_time` time, `mode` enum (`online`/`offline`), `meeting_link` nullable, `absent_swept_at` nullable (cờ đã bị cron quét); `class_id` **nullable ở DB** (buổi học tạo trước khi có lớp) |
| `exams` | uuid | `class_id` → classes (eager, CASCADE), `created_by` → users (eager, SET NULL), `topics` ManyToMany qua `exam_topics` | `open_at`/`close_at` nullable (chưa chốt giới hạn thời gian làm bài) |
| `exam_questions` | uuid | `exam_id` → exams (CASCADE) | `type` enum (`multiple_choice`/`essay`), `points` decimal(5,2), `order` int |
| `exam_question_options` | uuid | `question_id` → exam_questions (CASCADE) | `is_correct` bool — **chỉ trả về cho admin**, học sinh gọi `GET /exams/:id` bị lọc field này |
| `exam_submissions` | uuid | `exam_id` → exams, `student_id` → users (eager, CASCADE), `graded_by` → users (eager, SET NULL) | `status` enum (`submitted`/`grading`/`graded`), `auto_score`/`manual_score`/`total_score` decimal |
| `exam_answers` | uuid | `submission_id` → exam_submissions (CASCADE), `question_id` → exam_questions (eager, CASCADE), `selected_option_id` → exam_question_options (eager, SET NULL) | `essay_text` text nullable, `score` decimal nullable tới khi chấm |
| `documents` | uuid | `created_by` → users (eager, SET NULL) | `type` enum default `other`, `topic` là string tự do |

Quy ước cột: entity dùng camelCase, DB dùng snake_case qua `@Column({ name: '...' })`; timestamps là `created_at` / `updated_at`.

### Bảng nối, quan hệ và luật xoá (14 bảng)

Ngoài 12 bảng ở trên còn 2 **bảng nối** do `@JoinTable` sinh ra, khoá chính kép: `class_students(class_id, user_id)` và `exam_topics(exam_id, topic_id)` — mọi FK của chúng đều `CASCADE`. Bảng `migrations` của TypeORM không tính. Mọi khoá chính là `uuid` (`uuid_generate_v4()`).

| Luật xoá | Quan hệ |
|---|---|
| `SET NULL` (FK nullable có chủ đích) | `attendances.schedule_id`, `documents.created_by`, `exams.created_by`, `exam_submissions.graded_by`, `exam_answers.selected_option_id` |
| `CASCADE` | **mọi FK còn lại** — xoá user/lớp/topic/đề/câu hỏi kéo theo bản ghi con |

- TypeORM tạo hầu hết cột FK là **nullable ở DB** dù entity coi là bắt buộc (vd `schedules.class_id`, `exam_question_options.question_id`); tính bắt buộc nằm ở DTO/service, không ở schema.
- **Bẫy xoá dây chuyền** (service không chặn, `removeTopic`/`remove` chỉ gọi `repository.remove`): xoá một `topic` xoá luôn mọi `schedules` và `points` gắn với nó; xoá một `class` xoá luôn `schedules`, `exams` của lớp và qua đó cả `exam_submissions`/`exam_answers`. Lịch sử `attendances` của buổi bị xoá được giữ lại nhưng `schedule` thành `null`.
- `documents.topic` là **chuỗi tự do**, không phải FK tới `topics` (khác `schedules`, `points`, `exams`).
- Sơ đồ ERD trực quan đầy đủ cột: xem mục Lưu ý #6 (ERD.md lỗi thời) — đã có bản vẽ lại từ entity/migration ngày 2026-09-19.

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
| GET | `/users` | **admin** | Danh sách toàn bộ user — FE dùng để đổ dropdown instructor/student ở các màn admin |

### 3. Điểm danh (`/api/v1/attendance`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| POST | `/attendance/check-in` | user | Chỉ áp dụng buổi **online** (403 nếu offline); server tự tính `present`/`late` theo giờ (5 phút đầu = present, sau đó tới hết giờ = late — bắt buộc `note` là lý do, 400 nếu thiếu; quá giờ kết thúc → 400 từ chối). 404 nếu `scheduleId` không tồn tại, 409 nếu đã điểm danh buổi đó rồi |
| POST | `/attendance/manual` | **admin** | Điểm danh tay cho 1 học sinh + 1 buổi (dùng cho buổi offline qua roster); không áp rule giờ giấc |
| PUT | `/attendance/:id` | **admin** | Sửa `status`/`note` của 1 bản ghi đã có |
| GET | `/attendance` | user | Lịch sử điểm danh của chính mình (không phân trang) |
| GET | `/attendance/stats` | user | Thống kê `{ total, present, absent, late }` (tính trong service, không phải SQL aggregate) |
| GET | `/attendance/all` | **admin** | Toàn bộ bản ghi điểm danh, nhận `PaginationQueryDto` (`page`, `limit`, `search`) → `PaginatedResult<Attendance>` |

`AttendanceSweepService` (`@Cron(EVERY_5_MINUTES)`): quét `Schedule` đã kết thúc (so bằng JS `combineDateTime`, không phải SQL thô — DB server có thể lệch timezone với app) và chưa `absentSweptAt`, với mỗi buổi lấy học sinh của lớp trừ đi ai đã có `Attendance` → insert `Attendance { status: ABSENT }` cho phần còn lại, rồi set `absentSweptAt`. Idempotent tự nhiên (dựa vào điều kiện "chưa có attendance").

### 4. Điểm số & Topic (`/api/v1/points`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| GET | `/points/topics` | user | Danh sách topic (sort theo name) |
| POST | `/points/topics` | **admin** | Tạo topic; 409 nếu trùng tên |
| PUT | `/points/topics/:id` | **admin** | Cập nhật topic (`Partial<CreateTopicDto>`); 409 nếu đổi sang tên đã tồn tại |
| DELETE | `/points/topics/:id` | **admin** | Xoá topic |
| GET | `/points` | user | Điểm của mình **gom nhóm theo topic**, kèm `scores[]` và `average` (làm tròn 2 chữ số) |
| GET | `/points/all` | **admin** | Toàn bộ điểm của mọi user, phân trang (`PaginationQueryDto`) |
| POST | `/points` | **admin** | Chấm điểm cho user (score 0–100); set đúng FK `user`/`topic` qua `{ id: ... }`; 404 nếu topic không tồn tại |
| PUT | `/points/:id` | **admin** | Cập nhật điểm/note, có thể đổi `userId`/`topicId` |
| DELETE | `/points/:id` | **admin** | Xoá một điểm số |

### 5. Lịch học (`/api/v1/schedules`) — toàn bộ cần JWT
| Method | Route | Quyền |
|---|---|---|
| GET | `/schedules` | user — phân trang (`PaginationQueryDto`, `search` khớp title/location), sort `sessionDate` rồi `startTime`; **không phải admin** thì tự lọc theo lớp user thuộc (query builder join `class_students`) |
| GET | `/schedules/:id` | user |
| GET | `/schedules/:id/roster` | **admin** — danh sách toàn bộ học sinh của lớp thuộc buổi học đó, kèm `Attendance` hiện có (`null` nếu chưa điểm danh); dùng cho màn roster (bắt buộc cho buổi offline) |
| POST | `/schedules` | **admin** — validate topic + lớp tồn tại trước khi tạo; body thêm `classId` (bắt buộc), `mode` (`online`/`offline`), `meetingLink` (bắt buộc nếu online) |
| PUT | `/schedules/:id` | **admin** — nhận `Partial<CreateScheduleDto>` |
| DELETE | `/schedules/:id` | **admin** |

### 6. Lớp học (`/api/v1/classes`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| GET | `/classes` | user — chỉ lớp mình thuộc; **admin** — tất cả, cả hai đều phân trang (`PaginationQueryDto`) |
| GET | `/classes/:id` | user | Kèm `students[]` |
| POST | `/classes` | **admin** | Tạo lớp; 409 nếu trùng tên |
| PUT | `/classes/:id` | **admin** | |
| DELETE | `/classes/:id` | **admin** | |
| POST | `/classes/:id/students` | **admin** | Thêm học sinh, body `{ userIds: string[] }`; 404 nếu có id không tồn tại |
| DELETE | `/classes/:id/students/:userId` | **admin** | Gỡ 1 học sinh khỏi lớp |

`ClassesService` export `findStudentIds(classId)` và `findClassIdsForUser(userId)` — dùng nội bộ bởi `schedules`/`attendance`/`exams` để lọc theo lớp, không phải endpoint HTTP.

### 7. Đề kiểm tra (`/api/v1/exams`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| GET | `/exams` | user — đề của lớp mình, kèm `mySubmission` (null nếu chưa nộp); **admin** — tất cả |
| GET | `/exams/:id` | user | Kèm `questions[].options` (học sinh **không** thấy `isCorrect`) và `mySubmission` (kèm `answers[]` nếu đã nộp) |
| POST | `/exams` | **admin** | `classId` + `topicIds[]` (≥1), `openAt`/`closeAt` tuỳ chọn |
| PUT | `/exams/:id` | **admin** | |
| DELETE | `/exams/:id` | **admin** | |
| POST | `/exams/:id/questions` | **admin** | Thêm câu hỏi; MC bắt buộc ≥1 option `isCorrect: true` (400 nếu không) |
| POST | `/exams/:id/submit` | user | 409 nếu đã nộp; MC tự chấm ngay; nếu đề không có câu essay nào → `status = graded` ngay và tạo `Point` luôn, ngược lại `status = grading` chờ admin |
| GET | `/exams/:id/submissions` | **admin** | Danh sách bài đang `grading` |
| GET | `/exams/:id/submissions/:submissionId` | **admin** | Chi tiết 1 bài nộp kèm `answers[]` — dùng để hiện form chấm tự luận |
| PUT | `/exams/:id/submissions/:submissionId/grade` | **admin** | Nhập `scores: { answerId, score }[]` cho câu essay → tính `totalScore = autoScore + manualScore`, `status = graded`, tạo `Point` cho mỗi topic gắn với đề (dùng nguyên `totalScore`, không tách theo câu hỏi — đơn giản hoá v1) |

### 8. Tài liệu (`/api/v1/documents`) — toàn bộ cần JWT
| Method | Route | Quyền |
|---|---|---|
| GET | `/documents` | user — phân trang (`PaginationQueryDto`, `search` khớp title), sort `createdAt` DESC |
| GET | `/documents/:id` | user (`ParseUUIDPipe`) |
| POST | `/documents` | **admin** — tự gán `createdBy` từ `@CurrentUser()` |
| PUT | `/documents/:id` | **admin** |
| DELETE | `/documents/:id` | **admin** |

## Quy ước code (giữ nguyên khi thêm feature mới)

- **Cấu trúc module**: mỗi feature = 1 thư mục chứa `*.entity.ts`, `*.service.ts`, `*.controller.ts`, `*.module.ts`, `dto/`. Module import `TypeOrmModule.forFeature([...])`, export service.
- **Validation**: mọi input là DTO class với `class-validator`. `ValidationPipe` global bật `whitelist`, `forbidNonWhitelisted` (gửi thừa field → **400**), `transform`.
- **Swagger**: mọi field entity/DTO có `@ApiProperty` / `@ApiPropertyOptional` kèm `example`; controller có `@ApiTags`, `@ApiOperation({ summary })`, `@ApiResponse`, `@ApiBearerAuth()` cho route cần token.
- **Ngôn ngữ**: message lỗi và mô tả Swagger viết **tiếng Việt**; tên biến/hàm/class viết tiếng Anh. Route admin có prefix `[Admin]` trong `summary`.
- **Ẩn field nhạy cảm**: `password` dùng `@Exclude()` + `ClassSerializerInterceptor` (đăng ký global ở `main.ts`, một số controller còn khai báo lại `@UseInterceptors(ClassSerializerInterceptor)`).
- **Lỗi**: dùng exception có sẵn của Nest — `ConflictException` (trùng), `NotFoundException` (không tìm thấy), `UnauthorizedException` (auth). Không có exception filter tùy chỉnh.
- **Relation** đều để `eager: true` → service không cần `relations: [...]` khi find.
- Import nội bộ: phần lớn dùng đường dẫn tương đối (`../users/user.entity`), nhưng một số file dùng `src/...` tuyệt đối (schedules, users.service). Ưu tiên **tương đối** cho code mới.
- **Lọc theo quan hệ trong `where`: luôn truyền `{ id: x.id }`, KHÔNG truyền cả entity đầy đủ.** `where: { user: fullUserEntity }` khiến TypeORM so khớp **mọi cột** của bảng liên quan (kể cả `created_at`/`updated_at`) thay vì chỉ khóa chính — trong thực tế từng khiến `AttendanceService.checkIn`/`findMyAttendance` không bao giờ khớp được bản ghi nào (lệch độ chính xác mili-giây giữa object JS và giá trị lưu trong Postgres), lặng lẽ làm hỏng cả việc chặn điểm danh trùng lẫn `GET /attendance`. Đã sửa bằng `where: { user: { id: user.id } }`.

## Lưu ý / nợ kỹ thuật đã biết

Những điểm dưới đây là sai lệch có thật trong code hiện tại — cân nhắc khi sửa, đừng vô tình "chuẩn hóa" nhầm:

1. ~~`POST /auth/change-password/:id` không có guard nào~~ — **đã vá**: route hiện có `@UseGuards(JwtAuthGuard)` + kiểm tra `currentUser.id !== id && role !== ADMIN` → 403, và `UpdateUserDto` không còn field `role`.
2. ~~`UsersService.update` kiểm tra trùng email/phone kể cả chính user đang sửa~~ — **đã vá**: truy vấn dùng `{ email: dto.email, id: Not(id) }` (tương tự cho `phone`) nên loại trừ đúng user hiện tại.
3. ~~`PointsService.addPoint` không set FK `user`/`topic`~~ — **đã vá**: giờ map đúng `{ user: { id: dto.userId }, topic: { id: dto.topicId } }` (`points.service.ts`). Module `points` hiện có CRUD đầy đủ cho cả `points` và `topics` (update/remove trước đây chưa tồn tại khi note này được viết).
4. ~~`Attendance.scheduleId` là cột string thường, không có FK tới `schedules`~~ — **đã vá trên local**: `Attendance.schedule` giờ là `ManyToOne(() => Schedule, { eager: true, onDelete: 'SET NULL', nullable: true })`. Cố ý dùng `SET NULL` chứ không `CASCADE` — xoá một buổi học **không** xoá lịch sử điểm danh đã ghi nhận, chỉ khiến `schedule` thành `null`. `checkIn()` validate schedule tồn tại trước (404 nếu không). FE cũng đã cập nhật tương ứng. **Migration đưa lên Neon** (`migrations/1785339168718-CatchUpAttendanceScheduleFkAndDocumentUuid.ts`, dọn orphan `schedule_id` trước khi thêm FK) **đã chạy trên Neon** — tự động qua `migrationsRun` khi deploy, không qua backup/review tay (xem mục #8).
5. ~~`Document.id` vẫn là int, khác các entity khác đã UUID~~ — **đã vá trên local**: `@PrimaryGeneratedColumn('uuid')`, controller đổi `ParseIntPipe` → `ParseUUIDPipe`. FE cũng đã cập nhật. **Migration đưa lên Neon** (cùng file catch-up ở mục #4 — thêm cột uuid mới, backfill, đổi PK) **đã chạy trên Neon**; vì bảng `documents` trên prod có dữ liệu thật với PK int (không map int → uuid giữ nguyên ý nghĩa cũ được) nên **xác minh lại dữ liệu `documents` trên Neon bằng tay**.
6. **[ERD.md](ERD.md) đã lỗi thời**: còn mô tả `topics.id`/`points.id`/`schedules.id` là int, `attendances.session_date`, `schedules.instructor` dạng string, và **chưa có `classes`/`exams`**. Cập nhật khi sửa schema. Quan hệ hiện tại của cả 14 bảng: § "Bảng nối, quan hệ và luật xoá".
7. ~~CORS mở `origin: '*'`~~ — **đã vá**: cấu hình được qua env `CORS_ORIGIN` (danh sách origin cách nhau dấu phẩy), mặc định vẫn `'*'` nếu không set để không phá vỡ deploy hiện tại — **production nên set `CORS_ORIGIN` tường minh**. `JWT_SECRET` vẫn còn fallback `'default_secret'` — chưa vá, đảm bảo `.env` production luôn set giá trị riêng.
8. ~~Không có migration (`synchronize: true`)~~ — **đã vá (2026-07-30)**: chuyển sang TypeORM migration thật, `migrationsRun: true` tự chạy khi khởi động. Xem `../../.claude/CLAUDE.md` § "Migration TypeORM". Hiện có 4 migration; 3 cái đầu (catch-up, 6 tính năng, `users.role` default) **đã chạy trên Neon prod** — tự động khi deploy Render chứ không qua review tay, nên xác minh lại bằng `SELECT * FROM migrations`. Cái thứ 4 (`RestoreLegacyTableDefaults`) vá nốt DEFAULT còn thiếu ở các bảng đời đầu, **chờ deploy**.
12. **Bảng đời đầu trên Neon thiếu DEFAULT** → insert không truyền cột sẽ `23502`. Đã làm `/auth/register` chết 2 lần (`users.role`, `users.created_at`). Chi tiết + quy tắc "không sửa migration đã chạy" ở `../../.claude/CLAUDE.md` § "Migration TypeORM".
9. ~~`AuthService.changePassword` trả `Promise<void>` → response rỗng~~ — **đã vá**: giờ trả `{ message: 'Cập nhật thông tin thành công' }`.
10. ~~Chưa có test cho feature nào~~ — **đã có test cho auth**: `auth.service.spec.ts` (login/register/change-password/forgot-password/reset-password) + `auth.controller.spec.ts` (uỷ quyền đúng, kiểm tra quyền sở hữu ở `change-password/:id`). Các module khác (attendance/points/schedules/documents/users) **vẫn chưa có test**.
11. **Token quên mật khẩu không có cơ chế dọn dẹp** (không có cron/job xoá `resetPasswordTokenHash` hết hạn) — cột chỉ được xoá khi user thực sự dùng token để đặt lại mật khẩu; token hết hạn vẫn nằm lại trong DB (vô hại vì đã hết hạn, nhưng là rác).

13. **Không có UNIQUE ở mức DB** cho (học sinh, buổi học) ở `attendances` và (đề, học sinh) ở `exam_submissions`: chống trùng chỉ ở service (`findOne` rồi mới ghi, ném `ConflictException`), nên hai request đồng thời vẫn có thể cùng lọt qua. Muốn chặt thì thêm `@Unique` bằng migration MỚI (dọn bản ghi trùng trước).
14. **Xoá dây chuyền không có chốt chặn** — xem § "Bảng nối, quan hệ và luật xoá": xoá topic/lớp là thao tác phá huỷ lớn nhưng `DELETE /points/topics/:id` và `DELETE /classes/:id` không hỏi/chặn gì.

## Kế hoạch mở rộng đợt 2 — chốt thiết kế 2026-07-30, CHƯA viết code

Chốt thiết kế cùng người dùng ngày 2026-07-30 (sau khi 6 tính năng đợt 1 ở dưới đã deploy). Kế hoạch chi tiết đầy đủ nằm ở file plan `~/.claude/plans/encapsulated-doodling-pnueli.md` — mục dưới đây là tóm tắt để tra cứu nhanh, cập nhật thành "đã triển khai" sau khi code xong.

1. **Lượt làm bài kiểm tra + khóa/mở lại**: `Exam` thêm `maxAttempts: number` (default 1); `ExamSubmission` thêm `attemptNumber`; bảng mới `exam_attempt_grants` (`exam_id, student_id, extraAttempts`) để admin "reopen" cấp thêm lượt cho 1 học sinh mà không đụng học sinh khác. `submit()` bỏ check 409 "đã nộp" cũ, thay bằng so `attemptsUsed` với `allowedAttempts = maxAttempts + extraAttempts`; chỉ áp `openAt`/`closeAt` cho các lượt "thường" (không áp cho lượt được cấp thêm qua reopen). Endpoint mới: `POST /exams/:id/students/:studentId/reopen`, `GET /exams/:id/attempts` (admin, tổng hợp trạng thái lượt của từng học sinh trong lớp).
2. **Label input**: vá `exams-admin.html` phần tạo câu hỏi (order/content/points/option — hiện chỉ có placeholder).
3. **Pagination toàn bộ danh sách**: `GET /exams` và `GET /points/topics` chuyển sang nhận `PaginationQueryDto`/trả `PaginatedResult<T>` (hiện trả mảng thô không phân trang); `GET /users` cũng thêm `PaginationQueryDto` + `search` theo `fullName`/`email` (hiện `findAll()` không nhận tham số nào).
4. **Admin tạo tài khoản học sinh**: `POST /users` mới (admin), DTO chỉ nhận `fullName/email/phone?` — không nhận password/role. Service sinh mật khẩu ngẫu nhiên, tái dùng `UsersService.create()` đã có, trả `{ user, temporaryPassword }` một lần duy nhất (không lưu plaintext, không log).
5. **Import câu hỏi từ file**: dependency mới `xlsx` (SheetJS), endpoint `POST /exams/:id/questions/import` (`FileInterceptor`, lần đầu api có upload file nhị phân) — parse CSV/XLSX qua `XLSX.read` + `sheet_to_json`, JSON qua `JSON.parse`, map về chung 1 shape rồi gọi lại `addQuestion` có sẵn cho từng câu.
6. **Lọc theo lớp cho lịch học/điểm**: `GET /schedules?classId=` và `GET /points/all?classId=` — thêm tham số optional, không đổi hành vi mặc định khi không truyền. Phục vụ trang chi tiết lớp bên FE (3 tab Học sinh/Lịch học/Điểm).

Migration mới (nối tiếp, không sửa 2 migration cũ): `exams.max_attempts`, `exam_submissions.attempt_number`, bảng `exam_attempt_grants`.

## Lộ trình 6 tính năng — đã triển khai 2026-07-30

Từng là bản thiết kế chốt cùng người dùng ngày 2026-07-27; đã viết code đầy đủ (backend + frontend) ngày 2026-07-30. Toàn bộ entity/endpoint đã lên ở § "Mô hình dữ liệu" và § "Chức năng đã xây dựng" (mục 3, 5, 6, 7) phía trên — không lặp lại ở đây. Vài quyết định v1 giữ nguyên như thiết kế ban đầu, đáng nhớ khi đọc code:

- Mỗi câu trắc nghiệm giả định **chỉ có 1 đáp án đúng** (không hỗ trợ multi-select).
- Chấm đề kiểm tra dùng nguyên `totalScore` cho **mọi** topic gắn với đề (không tách điểm theo từng câu hỏi/topic) — đơn giản hoá v1.
- `Exam.openAt`/`closeAt` có nhưng **chưa validate ở service** (chưa chốt hành vi giới hạn thời gian làm bài với người dùng).
- Cron quét vắng mặt so sánh giờ bằng JS (`combineDateTime`) chứ không phải SQL thô — bug thật đã gặp khi test: DB server (Postgres container) và app chạy khác timezone khiến so sánh SQL trực tiếp `(session_date + end_time) < NOW()` lệch giờ.
- Xem `../../.claude/CLAUDE.md` § "Migration TypeORM" — các migration đã chạy trên Neon (tự động khi deploy); không bao giờ sửa migration đã chạy.
  - `GET /exams/:id` — học sinh xem đề (KHÔNG trả `isCorrect` của option, tránh lộ đáp án qua API); admin xem đầy đủ.
