# Attendance API — Hướng dẫn cho Claude Code

Backend REST API cho hệ thống điểm danh lớp học (NestJS 11 + TypeORM + PostgreSQL + JWT).
Đây là workspace `attendance-api` trong monorepo Turborepo — xem `../../.claude/CLAUDE.md` ở thư mục gốc.
Frontend đi kèm: `../web` (Angular 21 + SSR + Tailwind 4), tài liệu ở `../web/.claude/CLAUDE.md`.
Frontend đã nối toàn bộ endpoint đọc + `POST /attendance/check-in`; phần admin ghi dữ liệu (CRUD lịch học/tài liệu, tạo topic, chấm điểm) chưa có UI. Bản API frontend đang trỏ tới: `https://attendance-api-mauve.vercel.app/api/v1/`.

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

> **Lưu ý môi trường dev hiện tại**: file `.env` (không nằm trong git) đang trỏ `DB_HOST` tới một instance Neon (Postgres cloud) yêu cầu SSL, nhưng `ssl` trong `app.module.ts` chỉ bật khi `NODE_ENV === 'production'` → `bun run dev` với `.env` hiện tại sẽ báo lỗi `connection is insecure (try using sslmode=require)`. Đây là vấn đề có sẵn từ trước, không liên quan tới thay đổi nào gần đây — cân nhắc trỏ `DB_HOST` về Postgres local hoặc sửa điều kiện `ssl` nếu cần chạy dev với Neon.

TypeORM được cấu hình inline trong [app.module.ts](src/app.module.ts) bằng `forRootAsync`.
`synchronize: true` khi `NODE_ENV !== 'production'` → **schema tự động sync, không có migration**.
File [database.config.ts](src/config/database.config.ts) là một `registerAs('database')` **hiện không được import ở đâu cả** (dead code, giữ lại như bản dự phòng).

## Cấu trúc thư mục

```
src/
├── main.ts                  # bootstrap: prefix api/v1, CORS *, ValidationPipe, ClassSerializerInterceptor, Swagger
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
│   └── guards/
│       └── roles.guard.ts              # đọc metadata roles, so với user.role
│
├── users/                   # module không có controller — chỉ export service
│   ├── user.entity.ts       # + enum UserRole { ADMIN, STUDENT }
│   ├── users.service.ts     # create / update / findByEmail / findById / findAll
│   └── users.module.ts
│
├── auth/
│   ├── auth.controller.ts   # /auth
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
│   ├── attendance.entity.ts # + enum AttendanceStatus { PRESENT, ABSENT, LATE }
│   ├── attendance.service.ts
│   ├── attendance.controller.ts
│   └── dto/create-attendance.dto.ts
│
├── points/                  # điểm số + topic (2 entity trong 1 module)
│   ├── topic.entity.ts
│   ├── point.entity.ts
│   ├── points.service.ts    # createTopic / findAllTopics / addPoint / getMyPointsByTopic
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
    ├── document.entity.ts   # + enum DocumentType { SLIDE, VIDEO, PDF, LINK, OTHER }
    ├── documents.service.ts
    ├── documents.controller.ts
    └── dto/create-document.dto.ts
```

Tài liệu bổ sung ở root: [ERD.md](ERD.md) (sơ đồ Mermaid — **đã lệch so với code hiện tại**, xem mục Lưu ý), [LIBRARIES.md](LIBRARIES.md) (giải thích thư viện dùng trong dự án).

## Mô hình dữ liệu

| Bảng | Khóa chính | Quan hệ | Ghi chú |
|---|---|---|---|
| `users` | uuid | — | `email` unique, `phone` unique nullable, `password` `@Exclude()`, `role` enum default `student`, `resetPasswordTokenHash`/`resetPasswordExpiresAt` nullable + `@Exclude()` (SHA-256 hash của token quên mật khẩu, TTL 30 phút) |
| `attendances` | uuid | `user_id` → users (eager, CASCADE) | `schedule_id` là **cột string thường, KHÔNG phải FK**; `status` enum default `present` |
| `topics` | uuid | — | `name` unique |
| `points` | uuid | `user_id` → users, `topic_id` → topics (đều eager, CASCADE) | `score` decimal(5,2) |
| `schedules` | uuid | `instructor_id` → users, `topic_id` → topics (eager, CASCADE) | `session_date` date, `start_time`/`end_time` time |
| `documents` | **int auto-increment** | `created_by` → users (eager, SET NULL) | `type` enum default `other`, `topic` là string tự do |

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

### 2. Điểm danh (`/api/v1/attendance`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| POST | `/attendance/check-in` | user | Điểm danh 1 buổi; 409 nếu đã điểm danh `scheduleId` đó |
| GET | `/attendance` | user | Lịch sử điểm danh của chính mình |
| GET | `/attendance/stats` | user | Thống kê `{ total, present, absent, late }` (tính trong service, không phải SQL aggregate) |
| GET | `/attendance/all` | **admin** | Toàn bộ bản ghi điểm danh |

### 3. Điểm số & Topic (`/api/v1/points`) — toàn bộ cần JWT
| Method | Route | Quyền | Mô tả |
|---|---|---|---|
| GET | `/points/topics` | user | Danh sách topic (sort theo name) |
| POST | `/points/topics` | **admin** | Tạo topic; 409 nếu trùng tên |
| GET | `/points` | user | Điểm của mình **gom nhóm theo topic**, kèm `scores[]` và `average` (làm tròn 2 chữ số) |
| GET | `/points/all` | **admin** | Toàn bộ điểm của mọi user |
| POST | `/points` | **admin** | Chấm điểm cho user (score 0–100); 404 nếu topic không tồn tại |

### 4. Lịch học (`/api/v1/schedules`) — toàn bộ cần JWT
| Method | Route | Quyền |
|---|---|---|
| GET | `/schedules` | user — sort theo `sessionDate` rồi `startTime` |
| GET | `/schedules/:id` | user |
| POST | `/schedules` | **admin** — validate topic tồn tại trước khi tạo |
| PUT | `/schedules/:id` | **admin** — nhận `Partial<CreateScheduleDto>` |
| DELETE | `/schedules/:id` | **admin** |

### 5. Tài liệu (`/api/v1/documents`) — toàn bộ cần JWT
| Method | Route | Quyền |
|---|---|---|
| GET | `/documents` | user — sort `createdAt` DESC |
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

## Lưu ý / nợ kỹ thuật đã biết

Những điểm dưới đây là sai lệch có thật trong code hiện tại — cân nhắc khi sửa, đừng vô tình "chuẩn hóa" nhầm:

1. ~~`POST /auth/change-password/:id` không có guard nào~~ — **đã vá**: route hiện có `@UseGuards(JwtAuthGuard)` + kiểm tra `currentUser.id !== id && role !== ADMIN` → 403, và `UpdateUserDto` không còn field `role`.
2. ~~`UsersService.update` kiểm tra trùng email/phone kể cả chính user đang sửa~~ — **đã vá**: truy vấn dùng `{ email: dto.email, id: Not(id) }` (tương tự cho `phone`) nên loại trừ đúng user hiện tại.
3. **`PointsService.addPoint`** gọi `pointRepository.create(dto)` với `dto = { userId, topicId, score, note }`, nhưng `Point` entity chỉ có relation `user` / `topic` (không có cột `userId`/`topicId`) → hai FK không được set. Cần map sang `{ user: { id: dto.userId }, topic: { id: dto.topicId } }` như cách `SchedulesService.create` đang làm.
4. **`Attendance.scheduleId`** là cột string thường, không có FK tới `schedules` → không đảm bảo toàn vẹn, và `order: { scheduleId: 'DESC' }` thực chất sắp xếp theo chuỗi UUID (vô nghĩa). Trước đây field này là `session_date`.
5. **`Document.id` vẫn là int** trong khi tất cả entity khác đã chuyển sang UUID (commit `ef1b3f2`) → controller documents dùng `ParseIntPipe`, các controller khác dùng string/UUID.
6. **[ERD.md](ERD.md) đã lỗi thời**: còn mô tả `topics.id`/`points.id`/`schedules.id` là int, `attendances.session_date`, `schedules.instructor` dạng string. Cập nhật khi sửa schema.
7. **CORS mở `origin: '*'`** và `JWT_SECRET` có fallback `'default_secret'` — cần siết trước khi deploy.
8. **Không có migration** (`synchronize: true`); đổi entity là đổi luôn schema dev. Lên production phải bổ sung migration.
9. ~~`AuthService.changePassword` trả `Promise<void>` → response rỗng~~ — **đã vá**: giờ trả `{ message: 'Cập nhật thông tin thành công' }`.
10. Test: chỉ còn `app.controller.spec.ts` và `auth.controller.spec.ts` mặc định của Nest; **chưa có test cho bất kỳ feature nào**, kể cả forgot/reset password vừa thêm.
11. **Token quên mật khẩu không có cơ chế dọn dẹp** (không có cron/job xoá `resetPasswordTokenHash` hết hạn) — cột chỉ được xoá khi user thực sự dùng token để đặt lại mật khẩu; token hết hạn vẫn nằm lại trong DB (vô hại vì đã hết hạn, nhưng là rác).
