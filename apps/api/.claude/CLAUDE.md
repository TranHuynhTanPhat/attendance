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
`synchronize: true` khi `NODE_ENV !== 'production'` → **schema tự động sync, không có migration**.
File [database.config.ts](src/config/database.config.ts) là một `registerAs('database')` **hiện không được import ở đâu cả** (dead code, giữ lại như bản dự phòng).

## Cấu trúc thư mục

```
src/
├── main.ts                  # bootstrap: prefix api/v1, CORS (CORS_ORIGIN, mặc định '*'), ValidationPipe, ClassSerializerInterceptor, Swagger
├── app.module.ts            # ConfigModule (global) + TypeOrmModule.forRootAsync + 6 feature module
├── app.controller.ts        # GET / → "Hello World!" (health check thô)
├── app.service.ts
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
├── attendance/              # điểm danh
│   ├── attendance.entity.ts # + enum AttendanceStatus { PRESENT, ABSENT, LATE }; scheduleId là string thường (xem nợ kỹ thuật #4)
│   ├── attendance.service.ts
│   ├── attendance.controller.ts
│   └── dto/create-attendance.dto.ts
│
├── points/                  # điểm số + topic (2 entity trong 1 module) — CRUD đầy đủ cả hai
│   ├── topic.entity.ts
│   ├── point.entity.ts
│   ├── points.service.ts    # topics: createTopic/findAllTopics/findTopicById/updateTopic/removeTopic; points: addPoint/findOne/updatePoint/removePoint/findMyPoints/findAll/getMyPointsByTopic
│   ├── points.controller.ts
│   └── dto/create-point.dto.ts, create-topic.dto.ts
│
├── schedules/               # lịch học (CRUD đầy đủ)
│   ├── schedule.entity.ts
│   ├── schedules.service.ts
│   ├── schedules.controller.ts
│   └── dto/create-schedule.dto.ts
│
└── documents/               # tài liệu học tập (CRUD đầy đủ)
    ├── document.entity.ts   # + enum DocumentType { SLIDE, VIDEO, PDF, LINK, OTHER }; id vẫn là int (xem nợ kỹ thuật #5)
    ├── documents.service.ts
    ├── documents.controller.ts
    └── dto/create-document.dto.ts
```

Tài liệu bổ sung ở root: [ERD.md](ERD.md) (sơ đồ Mermaid — **đã lệch so với code hiện tại**, xem mục Lưu ý), [LIBRARIES.md](LIBRARIES.md) (giải thích thư viện dùng trong dự án).

## Mô hình dữ liệu

| Bảng | Khóa chính | Quan hệ | Ghi chú |
|---|---|---|---|
| `users` | uuid | — | `email` unique, `phone` unique nullable, `password` `@Exclude()`, `role` enum default `student`, `resetPasswordTokenHash`/`resetPasswordExpiresAt` nullable + `@Exclude()` (SHA-256 hash của token quên mật khẩu, TTL 30 phút) |
| `attendances` | uuid | `user_id` → users (eager, CASCADE), `schedule_id` → schedules (eager, **SET NULL** — local only, xem nợ kỹ thuật #4) | `status` enum default `present` |
| `topics` | uuid | — | `name` unique |
| `points` | uuid | `user_id` → users, `topic_id` → topics (đều eager, CASCADE) | `score` decimal(5,2) |
| `schedules` | uuid | `instructor_id` → users, `topic_id` → topics (eager, CASCADE) | `session_date` date, `start_time`/`end_time` time |
| `documents` | uuid (local — vẫn int trên Neon prod, xem nợ kỹ thuật #5) | `created_by` → users (eager, SET NULL) | `type` enum default `other`, `topic` là string tự do |

Quy ước cột: entity dùng camelCase, DB dùng snake_case qua `@Column({ name: '...' })`; timestamps là `created_at` / `updated_at`.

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
| POST | `/attendance/check-in` | user | Điểm danh 1 buổi; 404 nếu `scheduleId` không tồn tại, 409 nếu đã điểm danh buổi đó rồi |
| GET | `/attendance` | user | Lịch sử điểm danh của chính mình (không phân trang) |
| GET | `/attendance/stats` | user | Thống kê `{ total, present, absent, late }` (tính trong service, không phải SQL aggregate) |
| GET | `/attendance/all` | **admin** | Toàn bộ bản ghi điểm danh, nhận `PaginationQueryDto` (`page`, `limit`, `search`) → `PaginatedResult<Attendance>` |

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
| GET | `/schedules` | user — phân trang (`PaginationQueryDto`, `search` khớp title/location), sort `sessionDate` rồi `startTime` |
| GET | `/schedules/:id` | user |
| POST | `/schedules` | **admin** — validate topic tồn tại trước khi tạo |
| PUT | `/schedules/:id` | **admin** — nhận `Partial<CreateScheduleDto>` |
| DELETE | `/schedules/:id` | **admin** |

### 6. Tài liệu (`/api/v1/documents`) — toàn bộ cần JWT
| Method | Route | Quyền |
|---|---|---|
| GET | `/documents` | user — phân trang (`PaginationQueryDto`, `search` khớp title), sort `createdAt` DESC |
| GET | `/documents/:id` | user (`ParseIntPipe`) |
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
4. ~~`Attendance.scheduleId` là cột string thường, không có FK tới `schedules`~~ — **đã vá trên local** (Postgres Docker local, chưa chạm Neon prod): `Attendance.schedule` giờ là `ManyToOne(() => Schedule, { eager: true, onDelete: 'SET NULL', nullable: true })`. Cố ý dùng `SET NULL` chứ không `CASCADE` — xoá một buổi học **không** xoá lịch sử điểm danh đã ghi nhận, chỉ khiến `schedule` thành `null` (FE hiển thị "Buổi học không còn tồn tại", logic đã có sẵn). `checkIn()` giờ validate schedule tồn tại trước (404 nếu không) thay vì tin tưởng mù `dto.scheduleId`. `order` đổi sang `{ schedule: { sessionDate: 'DESC', startTime: 'DESC' } }` — có ý nghĩa thật thay vì sort theo chuỗi UUID. FE cũng đã cập nhật: `Attendance.scheduleId` → `Attendance.schedule: Schedule | null`, bỏ hẳn kiểu join thủ công `Map<scheduleId, Schedule>` ở màn Lịch sử. **Chưa migrate lên Neon prod** — trước khi làm, kiểm tra prod không có `scheduleId` mồ côi (schedule đã bị xoá) vì lúc thêm constraint sẽ fail nếu còn dữ liệu rác kiểu đó.
5. ~~`Document.id` vẫn là int, khác các entity khác đã UUID~~ — **đã vá trên local**: `@PrimaryGeneratedColumn('uuid')`, controller đổi `ParseIntPipe` → `ParseUUIDPipe`. FE cũng đã cập nhật: `Document.id: string`, `DocumentsService`/`documents-admin.ts` nhận `id: string`. **Chưa migrate lên Neon prod** — bảng `documents` trên prod có dữ liệu thật với PK int, đổi kiểu PK tại chỗ sẽ làm mất liên kết id cũ (không có cách map int → uuid giữ nguyên ý nghĩa); cần có kế hoạch migration riêng (v.d. thêm cột uuid mới, backfill, rồi mới đổi PK) nếu muốn áp dụng lên dữ liệu thật thay vì chỉ tạo lại bảng rỗng như ở local.
6. **[ERD.md](ERD.md) đã lỗi thời**: còn mô tả `topics.id`/`points.id`/`schedules.id` là int, `attendances.session_date`, `schedules.instructor` dạng string. Cập nhật khi sửa schema.
7. ~~CORS mở `origin: '*'`~~ — **đã vá**: cấu hình được qua env `CORS_ORIGIN` (danh sách origin cách nhau dấu phẩy), mặc định vẫn `'*'` nếu không set để không phá vỡ deploy hiện tại — **production nên set `CORS_ORIGIN` tường minh**. `JWT_SECRET` vẫn còn fallback `'default_secret'` — chưa vá, đảm bảo `.env` production luôn set giá trị riêng.
8. **Không có migration** (`synchronize: true`); đổi entity là đổi luôn schema dev. Lên production phải bổ sung migration — đặc biệt quan trọng nếu sau này làm mục #4/#5 ở trên.
9. ~~`AuthService.changePassword` trả `Promise<void>` → response rỗng~~ — **đã vá**: giờ trả `{ message: 'Cập nhật thông tin thành công' }`.
10. ~~Chưa có test cho feature nào~~ — **đã có test cho auth**: `auth.service.spec.ts` (login/register/change-password/forgot-password/reset-password) + `auth.controller.spec.ts` (uỷ quyền đúng, kiểm tra quyền sở hữu ở `change-password/:id`). Các module khác (attendance/points/schedules/documents/users) **vẫn chưa có test**.
11. **Token quên mật khẩu không có cơ chế dọn dẹp** (không có cron/job xoá `resetPasswordTokenHash` hết hạn) — cột chỉ được xoá khi user thực sự dùng token để đặt lại mật khẩu; token hết hạn vẫn nằm lại trong DB (vô hại vì đã hết hạn, nhưng là rác).

## Kế hoạch mở rộng (chưa triển khai — chỉ là bản thiết kế)

Nhóm 6 tính năng dưới đây **chưa viết code**, đây là bản thiết kế được chốt cùng người dùng ngày 2026-07-27 để tham khảo khi bắt tay code thật. Trước khi implement, đọc lại mục "Lưu ý / nợ kỹ thuật đã biết" ở trên — đặc biệt mục 8 (không có migration): mọi entity mới/đổi ở đây **bắt buộc phải có kế hoạch migrate riêng cho Neon prod** trước khi merge, đừng lặp lại sự cố đã xảy ra khi deploy tính năng quên mật khẩu (schema đổi ở code nhưng prod không tự sync, phải vá tay bằng SQL).

### 1. Lớp học (`Class`) — quan hệ nhiều-nhiều với học sinh

- Entity mới `Class` (`classes`): `id` (uuid), `name`, `description?`, `createdAt`, `updatedAt`.
- **Một học sinh có thể thuộc nhiều lớp** (đã chốt) → quan hệ `@ManyToMany` giữa `User` và `Class`, bảng trung gian `class_students` (TypeORM tự sinh nếu dùng `@ManyToMany` + `@JoinTable()` ở phía `Class`).
- Endpoint dự kiến (`/classes`, toàn bộ cần JWT):
  - `GET /classes` — user thấy các lớp mình thuộc; **admin** thấy tất cả.
  - `POST /classes` — **admin** tạo lớp.
  - `PUT /classes/:id` / `DELETE /classes/:id` — **admin**.
  - `POST /classes/:id/students` — **admin** thêm học sinh vào lớp (body `{ userIds: string[] }`).
  - `DELETE /classes/:id/students/:userId` — **admin** gỡ học sinh khỏi lớp.

### 2. Lịch học gắn với lớp + học sinh chỉ thấy lịch của lớp mình

- `Schedule` thêm `classId` (FK **bắt buộc** tới `Class`, giống cách `topicId`/`instructorID` hiện có).
- `SchedulesService.findAll`: khi `@CurrentUser()` không phải admin, thêm điều kiện lọc theo `classId IN (danh sách lớp của user)` — cần join qua bảng `class_students`. Admin không lọc (thấy tất cả, có thể thêm query param `classId` để lọc theo ý muốn sau).
- `CreateScheduleDto` thêm `classId: string` bắt buộc.

### 3. Lớp online/offline + điểm danh bằng nút "Tham gia lớp học"

- `Schedule` thêm `mode: 'online' | 'offline'` (enum, bắt buộc) và `meetingLink?: string` (chỉ có ý nghĩa khi `mode = 'online'`; validate bằng `@ValidateIf`/`@IsUrl` khi `mode === 'online'`).
- **Chỉ lớp online** có nút tự bấm tham gia (đã chốt — offline là admin điểm danh tay, xem mục 4). Endpoint online: giữ tên `POST /attendance/check-in` hiện có nhưng đổi logic:
  - Nếu `schedule.mode === 'offline'` → 403 (học sinh không tự điểm danh được lớp offline).
  - So `now` với `schedule.sessionDate + schedule.startTime`:
    - `now <= startTime + 5 phút` → `status = present`.
    - `startTime + 5 phút < now <= schedule.sessionDate + schedule.endTime` → `status = late`, **bắt buộc** field lý do (tái dùng cột `note` hiện có của `Attendance`, không cần cột mới — `@IsNotEmpty` khi rơi vào nhánh trễ).
    - `now > endTime` → từ chối, trả lỗi rõ ràng ("buổi học đã kết thúc, liên hệ giáo viên để điểm danh bù") thay vì tạo `present`/`late` sai lệch.
  - Giữ nguyên rule chống điểm danh trùng (409) đã có.

### 4. Admin quản lý danh sách + điểm danh tay (bắt buộc cho lớp offline, tuỳ chọn để sửa lớp online)

- `GET /schedules/:id/roster` — **admin**: trả danh sách toàn bộ học sinh thuộc lớp của buổi học đó, kèm attendance record hiện có (nếu có) hoặc `null` nếu chưa điểm danh. Cần join `class_students` (theo `schedule.classId`) với `attendances` (theo `schedule.id`).
- `POST /attendance/manual` — **admin**: tạo attendance cho 1 học sinh + 1 schedule (dùng cho lớp offline, không qua nút tự bấm). Body: `{ userId, scheduleId, status, note? }`.
- `PUT /attendance/:id` — **admin**: sửa `status`/`note` của 1 attendance đã có (áp dụng cho cả online lẫn offline, để sửa sai).

### 5. Tự động tạo bản ghi "Vắng mặt" sau khi buổi học kết thúc

- **Đã chốt: tạo bản ghi ABSENT thật trong DB** (không tính toán ảo lúc hiển thị) → cần scheduled job.
- Thêm dependency `@nestjs/schedule` (wrapper chính thức của NestJS quanh package `cron`).
- Job mới (đặt trong `attendance/` module), chạy định kỳ (ví dụ `@Cron(CronExpression.EVERY_5_MINUTES)`):
  1. Tìm các `Schedule` có `sessionDate + endTime < now` mà chưa "quét" (cần thêm cờ, ví dụ `Schedule.absentSweptAt: Date | null`, set sau khi job xử lý xong buổi đó để không quét lại).
  2. Với mỗi buổi học đó, lấy toàn bộ học sinh thuộc `schedule.classId` (qua `class_students`), trừ đi những học sinh đã có `Attendance` cho `schedule.id` đó → phần còn lại insert `Attendance { user, schedule, status: 'absent' }`.
  3. Set `schedule.absentSweptAt = now()`.
- Tự nhiên idempotent nhờ điều kiện "trừ học sinh đã có attendance" — kể cả job chạy trùng lặp cũng không tạo bản ghi đôi, cờ `absentSweptAt` chỉ để tránh quét lại những buổi đã xử lý xong (tối ưu, không phải bắt buộc cho tính đúng đắn).

### 6. Đề kiểm tra (`Exam`) — trắc nghiệm + tự luận, chấm tự động/chấm tay, nối vào bảng điểm

- **Quan hệ đã chốt**: 1 topic có thể có nhiều exam, 1 exam có thể gắn nhiều topic → `@ManyToMany` giữa `Exam` và `Topic` (bảng trung gian `exam_topics`).
- Entity mới:
  - `Exam` (`exams`): `id`, `title`, `description?`, `classId` (FK `Class`, buổi thi gắn 1 lớp cụ thể), `createdBy` (FK `User`), `createdAt`, `updatedAt`. (Cân nhắc thêm `openAt`/`closeAt` để giới hạn thời gian làm bài — chưa chốt với người dùng, để tuỳ chọn khi implement.)
  - `ExamQuestion` (`exam_questions`): `id`, `examId` (FK), `type: 'multiple_choice' | 'essay'`, `content`, `points` (decimal — điểm câu hỏi này đóng góp vào tổng), `order` (int, thứ tự hiển thị).
  - `ExamQuestionOption` (`exam_question_options`): `id`, `questionId` (FK, chỉ áp dụng câu `multiple_choice`), `content`, `isCorrect` (bool). V1 giả định **mỗi câu trắc nghiệm chỉ có 1 đáp án đúng** — nếu sau này cần multi-select thì đổi logic chấm ở `ExamAnswer`.
  - `ExamSubmission` (`exam_submissions`): `id`, `examId` (FK), `studentId` (FK `User`), `submittedAt`, `status: 'submitted' | 'grading' | 'graded'`, `autoScore` (decimal), `manualScore` (decimal, null tới khi chấm xong phần tự luận), `totalScore` (decimal, null tới khi `status = 'graded'`), `gradedBy` (FK `User`, nullable), `gradedAt` (nullable).
  - `ExamAnswer` (`exam_answers`): `id`, `submissionId` (FK), `questionId` (FK), `selectedOptionId` (FK tới `ExamQuestionOption`, chỉ dùng cho MC), `essayText` (text, chỉ dùng cho tự luận), `isCorrect` (bool, null cho tự luận), `score` (decimal, null tới khi chấm).
- Luồng chấm:
  1. `POST /exams/:id/submit` (học sinh) — tạo `ExamSubmission` + `ExamAnswer` cho từng câu. Ngay lập tức chấm tự động các câu `multiple_choice` (so `selectedOptionId` với option có `isCorrect = true`, set `score = isCorrect ? question.points : 0`), cộng vào `autoScore`.
     - Nếu exam **không có câu tự luận nào** → `status = 'graded'` ngay, `totalScore = autoScore`.
     - Nếu **có** câu tự luận → `status = 'grading'`, chờ admin chấm tay.
  2. `GET /exams/:id/submissions?status=grading` — **admin** xem danh sách bài cần chấm tay.
  3. `PUT /exams/:id/submissions/:submissionId/grade` — **admin** nhập `score` cho từng `ExamAnswer` loại tự luận → backend tính `manualScore` = tổng điểm tự luận, `totalScore = autoScore + manualScore`, `status = 'graded'`, set `gradedBy`/`gradedAt`.
  4. **Khi `status` chuyển thành `'graded'`**: với mỗi `Topic` gắn với `exam` (qua `exam_topics`), tạo 1 bản ghi `Point { user: student, topic, score: totalScore, note: 'Điểm bài kiểm tra: ' + exam.title }`. Đơn giản hoá: dùng nguyên `totalScore` cho mọi topic liên quan thay vì tách điểm theo từng câu hỏi/topic — đủ dùng cho v1, có thể tinh chỉnh sau nếu cần độ chính xác cao hơn (phải gắn `topicId` ở từng `ExamQuestion` thay vì ở cấp `Exam`).
- Endpoint còn lại:
  - `POST /exams` / `PUT /exams/:id` / `DELETE /exams/:id` — **admin**.
  - `POST /exams/:id/questions` (+ options nếu MC) — **admin**.
  - `GET /exams` — học sinh thấy exam của lớp mình; **admin** thấy tất cả.
  - `GET /exams/:id` — học sinh xem đề (KHÔNG trả `isCorrect` của option, tránh lộ đáp án qua API); admin xem đầy đủ.
