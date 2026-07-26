# Attendance Web — Hướng dẫn cho Claude Code

Frontend cho hệ thống điểm danh **AttendX** (Angular 21 standalone + signals + zoneless + SSR + Tailwind 4).
Đây là workspace `attendance-web` trong monorepo Turborepo — xem `../../.claude/CLAUDE.md` ở thư mục gốc.
Backend đi kèm: `../api` (NestJS + PostgreSQL), tài liệu ở `../api/.claude/CLAUDE.md`.

Cả 6 màn đã nối API thật: Đăng nhập, Điểm danh, Lịch sử điểm danh, Bảng điểm, Lịch học, Tài liệu.

> **Yêu cầu Node ≥ 20.19 hoặc ≥ 22.12.** `node` mặc định trên máy đang là v18 → Angular CLI từ chối chạy.
> Chọn phiên bản khác trước khi build, ví dụ `nvm use 20.19.5`.

## Lệnh thường dùng

Package manager là **bun** (không dùng npm nữa sau khi vào monorepo). Chạy từ `apps/web`:

```bash
bun run dev         # ng serve → http://localhost:4200
bun run build       # ng build (mặc định configuration=production, có SSR)
bun run watch       # build watch ở configuration development
bun run test        # @angular/build:unit-test (vitest + jsdom), chạy một lần rồi thoát
bun run test:watch  # chế độ watch
bun run serve:ssr:attendance-web   # chạy bản SSR đã build
```

Hoặc từ thư mục gốc monorepo: `bun run dev:web`, `bunx turbo run build --filter=attendance-web`.

## Nền tảng kỹ thuật

| Hạng mục | Lựa chọn |
|---|---|
| Angular | 21.2 — **standalone components**, không có NgModule |
| Change detection | **Zoneless** — không cài `zone.js`, không có `polyfills` trong angular.json. Mọi state phải dùng `signal()` |
| State component | `signal()` / `computed()` |
| Forms | **Signal Forms** (`@angular/forms/signals`) ở màn Login — API **experimental** của Angular 21. Các màn khác bind tay `[value]` + `(input)` vào signal |
| HTTP | `provideHttpClient(withInterceptors([jwtInterceptor]), withFetch())` |
| Routing | `provideRouter` + **lazy `loadComponent`** cho mọi route |
| SSR | `@angular/ssr` + Express 5 (`src/server.ts`), `outputMode: "server"`, hydration có `withEventReplay()` |
| CSS | **Tailwind CSS 4** qua PostCSS, `@import 'tailwindcss'` trong `src/styles.css`. Không có `tailwind.config.js` |
| Icon | `@lucide/angular` — attribute directive trên thẻ svg: `<svg lucideCalendar [size]="18"></svg>` |
| Ngôn ngữ | `LOCALE_ID = 'vi'` + `registerLocaleData(localeVi)` trong `app.config.ts` → `DatePipe` ra thứ/ngày tiếng Việt |
| Test | vitest + jsdom qua builder `@angular/build:unit-test` |
| Lint | **không có ESLint**, chỉ Prettier (`printWidth: 100`, `singleQuote: true`, parser `angular` cho .html) |
| TS | `strict: true`, `strictTemplates: true`, `noPropertyAccessFromIndexSignature: true` |

## Cấu trúc thư mục

```
src/
├── main.ts / main.server.ts / server.ts   # bootstrap client, bootstrap SSR, Express server (PORT mặc định 4000)
├── index.html · styles.css
│
├── environments/
│   ├── environment.ts              # production  → { production: true,  apiUrl }
│   └── environment.development.ts  # development → { production: false, apiUrl }
│
└── app/
    ├── app.ts / app.html / app.css   # root component, template chỉ có <router-outlet />
    ├── app.config.ts                 # router, hydration, httpClient + jwtInterceptor, LOCALE_ID vi
    ├── app.config.server.ts
    ├── app.routes.ts                 # bảng route (xem bên dưới)
    ├── app.routes.server.ts          # /login prerender, còn lại RenderMode.Client
    ├── app.spec.ts
    │
    ├── core/                         # hạ tầng dùng chung
    │   ├── auth/
    │   │   ├── auth.service.ts       # login, token/user trong localStorage, signal currentUser + isAdmin
    │   │   └── auth.guard.ts         # CanActivateFn — bỏ qua check khi chạy trên server
    │   ├── http/
    │   │   ├── api.service.ts        # wrapper get/post/put/delete quanh environment.apiUrl
    │   │   └── jwt.interceptor.ts    # gắn Bearer token + bắt 401 → logout, về /login
    │   ├── layout/main-layout/       # shell: sidebar, nav, thông tin user, nút đăng xuất
    │   ├── models/                   # user, topic, attendance, point, schedule, document + requests/
    │   ├── services/                 # attendance, points, schedules, documents (gọi ApiService)
    │   └── utils/
    │       ├── date.util.ts          # todayIso(), toHhMm()
    │       └── http-error.util.ts    # apiErrorMessage()
    │
    ├── shared/ui/
    │   └── state-block/              # khối loading / lỗi + nút Thử lại / rỗng, dùng chung mọi màn danh sách
    │
    └── features/
        ├── auth/login/                       Đăng nhập (Signal Forms)
        ├── auth/register/                    Đăng ký
        ├── auth/forgot-password/             Quên mật khẩu — nhập email, gửi liên kết đặt lại
        ├── auth/reset-password/              Đặt lại mật khẩu — đọc `?token=` từ URL
        ├── auth/change-password/             Đổi mật khẩu (khi đã đăng nhập)
        ├── attendance/check-in/              Chọn buổi học → điểm danh
        ├── attendance/attendance-history/    Thống kê + bảng lịch sử (+ scope admin)
        ├── points/point-dashboard/           Điểm theo topic
        ├── schedules/schedule-list/          Lịch học gom nhóm theo ngày
        └── documents/document-list/          Tài liệu, lọc theo loại + tìm kiếm
```

## Bảng route

| Path | Title | Guard | Component |
|---|---|---|---|
| `/login` | Đăng nhập | public | `Login` |
| `/register` | Đăng ký | public | `Register` |
| `/forgot-password` | Quên mật khẩu | public | `ForgotPassword` |
| `/reset-password` | Đặt lại mật khẩu | public | `ResetPassword` (đọc `?token=` qua `ActivatedRoute`) |
| `/` | — | `authGuard` | `MainLayout` (shell chứa sidebar) |
| `/attendance/check-in` | Điểm danh | `authGuard` | `CheckIn` |
| `/attendance/history` | Lịch sử | `authGuard` | `AttendanceHistory` |
| `/points` | Bảng điểm | `authGuard` | `PointDashboard` |
| `/schedules` | Lịch học | `authGuard` | `ScheduleList` |
| `/documents` | Tài liệu | `authGuard` | `DocumentList` |
| `''` (con của `/`) | — | | redirect → `/attendance/check-in` |
| `**` | — | | redirect → `/` |

Thêm màn mới: đặt trong `features/<nhóm>/<màn>/`, khai báo lazy `loadComponent` trong `app.routes.ts`, và **để trong mảng `children` của route `''`** nếu cần đăng nhập + layout.

## Luồng xác thực

1. `Login.onSubmit()` → `AuthService.login()` → `POST {apiUrl}auth/login`.
2. Response `{ user, token }` → lưu `auth_token` + `auth_user` vào **localStorage**, set signal `currentUser`.
3. `jwtInterceptor` gắn `Authorization: Bearer <token>` cho mọi request; gặp **401** (trừ chính request login) thì `logout()` và điều hướng `/login`.
4. `authGuard` chặn route khi chưa có token → `/login?returnUrl=...`; `Login` đọc `returnUrl` từ `ActivatedRoute` và quay lại đúng trang.
5. `AuthService` khôi phục phiên từ localStorage trong constructor; parse lỗi thì `logout()`.

**SSR-safe**: mọi lần chạm `localStorage` đều bọc `isPlatformBrowser`; `authGuard` trả `true` khi `isPlatformServer` để nhường việc kiểm tra cho client sau hydrate.

## Tích hợp với attendance-api

- `environment.apiUrl` đã gồm prefix `api/v1/` và **có dấu `/` cuối**; `ApiService.url()` tự bỏ dấu `/` đầu của path nên gọi `api.get('schedules')` hay `api.get('/schedules')` đều đúng.
- Mặc định trỏ tới bản deploy Vercel `https://attendance-api-mauve.vercel.app/api/v1/`. Chạy backend local thì sửa `apiUrl` trong `environment.development.ts` thành `http://localhost:3000/api/v1/`.
- Backend trả **entity thô**, không bọc envelope `{ success, data }`. Lỗi có dạng `{ statusCode, message, error }`, `message` là mảng khi ValidationPipe bắt lỗi DTO → luôn dùng `apiErrorMessage()` để hiển thị.
- Backend bật `forbidNonWhitelisted` → **gửi thừa một field bất kỳ là 400**. Request model phải khớp DTO tuyệt đối.
- `Attendance.schedule` (trước đây là `scheduleId` string rời) giờ là quan hệ FK thật ở backend (`onDelete: SET NULL`, chỉ áp dụng cho Postgres local — chưa migrate Neon prod), trả về nested object thay vì id rời. Màn Lịch sử dùng thẳng `attendance.schedule` — không còn tự join thủ công qua `Map<scheduleId, Schedule>` nữa. Buổi học đã bị xóa vẫn giữ lịch sử điểm danh, chỉ `schedule` thành `null` → hiển thị "Buổi học không còn tồn tại".
- `Document.id` giờ là uuid (local — vẫn int trên Neon prod cho tới khi có migration dữ liệu riêng); `DocumentsService`/`documents-admin.ts` nhận `id: string`.

### Endpoint đang dùng

| Màn | Endpoint |
|---|---|
| Login | `POST /auth/login` |
| Register | `POST /auth/register` |
| Quên mật khẩu | `POST /auth/forgot-password` |
| Đặt lại mật khẩu | `POST /auth/reset-password` |
| Đổi mật khẩu | `POST /auth/change-password/:id` |
| Check-in | `GET /schedules`, `GET /attendance`, `POST /attendance/check-in` |
| Lịch sử | `GET /attendance/stats`, `GET /attendance`, `GET /schedules`, `GET /attendance/all` (admin) |
| Bảng điểm | `GET /points` |
| Lịch học | `GET /schedules` |
| Tài liệu | `GET /documents` |

Các service trong `core/services/` còn bọc sẵn `GET /points/topics`, `GET /points/all`, `GET /schedules/:id`, `GET /documents/:id` — chưa màn nào dùng.

## Quy ước code

- **Tên file theo chuẩn Angular 21**: `login.ts` / `login.html` / `login.css`, không có hậu tố `.component`. Class đặt tên trần: `Login`, `CheckIn`, `MainLayout`.
- **DI dùng `inject()`**, không dùng constructor injection.
- Service dùng chung ở `core/`, màn hình ở `features/`, component trình bày dùng lại ở `shared/ui/`.
- Template dùng control flow mới: `@if` / `@for` / `@switch` / `@let` — không dùng `*ngIf`, `*ngFor`.
- Component tải dữ liệu theo cùng một khuôn: signal `loading` / `error` / dữ liệu, hàm `load()` gọi trong constructor, `<app-state-block>` lo phần loading–lỗi–rỗng và phát `(retry)="load()"`.
- Input không dùng `ngModel`: bind `[value]="sig()"` + `(input)="onXInput($event)"`, ép kiểu `event.target` trong file `.ts` chứ không ép trong template.
- **Class động phải là class Tailwind chuẩn** (`blue-600`, `slate-200`...), tuyệt đối không dùng arbitrary value trong `[class.…]` — dấu `[`, `#` trong `[class.bg-[#2563EB]]` làm hỏng parser template của Angular. Bảng màu quy đổi: `#2563EB`=`blue-600`, `#1E293B`=`slate-800`, `#64748B`=`slate-500`, `#475569`=`slate-600`, `#E2E8F0`=`slate-200`, `#F8FAFC`=`slate-50`. (`login.html` vẫn còn dùng hex arbitrary — chưa chuyển đổi.)
- Text hiển thị cho người dùng viết **tiếng Việt**.

## Việc còn dang dở / vấn đề đã biết

1. ~~Chưa có UI cho admin ghi dữ liệu~~ — **đã có đầy đủ**: 4 màn `features/admin/{schedules-admin,documents-admin,topics-admin,grading-admin}`, route `admin/*` (gated `adminGuard`), nav "Quản trị" trong `main-layout`. Mỗi màn có list phân trang (trừ topics — dataset nhỏ), tạo/sửa/xoá, gọi đúng service tương ứng trong `core/services/`; request model khớp DTO backend field-for-field. Màn Lịch sử vẫn có chế độ xem "Tất cả học viên" cho admin riêng.
2. ~~Chưa có màn đăng ký / quên mật khẩu / đổi mật khẩu~~ — **đã có cả bốn màn** (`login`, `register`, `forgot-password`, `reset-password`, `account/change-password`); backend `POST /auth/change-password/:id` cũng đã được vá (có `JwtAuthGuard` + kiểm tra chủ sở hữu, `UpdateUserDto` không còn field `role`).
3. **Nút "Đăng nhập với Google"** trong `login.html` chỉ là UI tĩnh; backend không hỗ trợ OAuth.
4. ~~`isLoggedIn()` không decode `exp`~~ — **đã vá**: `core/utils/jwt.util.ts` có `isJwtExpired()` (tự decode payload JWT bằng `atob`, so `exp` với `Date.now()`), `AuthService.isLoggedIn()` gọi hàm này — token hết hạn bị coi là chưa đăng nhập ngay tại `authGuard`, không cần đợi request đầu tiên trả 401.
5. **Chưa có ESLint, chưa có CI.** Test mới có `app.spec.ts` + `auth.service.spec.ts`, `admin.guard.spec.ts` — phần lớn màn hình (kể cả 4 màn admin, forgot/reset-password) vẫn chưa có test.
6. ~~Git: repo mới có 1 commit, nhiều thư mục untracked~~ — **hết hiệu lực**: repo đã có nhiều commit, `git status` sạch.
7. Signal Forms (`@angular/forms/signals`) là API **experimental**; nâng Angular minor có thể breaking.
8. Backend đã hỗ trợ phân trang/lọc (`PaginationQueryDto`) cho `schedules`/`documents`/`points/all`/`attendance/all`, và các màn admin tương ứng đã dùng đúng. **Chưa xác nhận** các màn không phải admin (check-in, attendance-history, point-dashboard, schedule-list, document-list) đã chuyển sang phân trang server hay vẫn tải toàn bộ rồi lọc client — cần audit riêng nếu muốn khẳng định chắc chắn.

## Kế hoạch mở rộng (chưa triển khai — chỉ là bản thiết kế)

Phần FE tương ứng với 6 tính năng đã thiết kế ở `apps/api/.claude/CLAUDE.md` § "Kế hoạch mở rộng" (chốt cùng người dùng 2026-07-27). Backend đọc trước để hiểu đầy đủ entity/endpoint dự kiến — phần dưới đây chỉ nói về những gì đổi ở FE.

### Model & route mới

- `core/models/class.model.ts` — `Class { id, name, description?, createdAt, updatedAt }`.
- `core/models/schedule.model.ts` — thêm `classId: string`, `mode: 'online' | 'offline'`, `meetingLink?: string`.
- `core/models/attendance.model.ts` — không cần field mới (lý do đi trễ tái dùng `note` sẵn có); cân nhắc thêm `AttendanceStatus` không đổi (`present`/`absent`/`late` đã đủ).
- `core/models/exam.model.ts` (mới) — `Exam`, `ExamQuestion`, `ExamQuestionOption`, `ExamSubmission`, `ExamAnswer` khớp shape backend. Màn học sinh làm bài **không** được nhận `isCorrect` của option (backend đã lọc), nên type ở phía học sinh nên tách riêng (`ExamQuestionForStudent` không có field đó) thay vì dùng chung type với view admin.
- Route mới trong `app.routes.ts`, đặt trong `children` của route `''` (cần đăng nhập):
  - `admin/classes` — `canActivate: [adminGuard]`, quản lý lớp + thêm/gỡ học sinh.
  - `admin/exams` — `canActivate: [adminGuard]`, tạo đề + chấm bài tự luận.
  - `exams` — danh sách đề của học sinh (không cần adminGuard, nhưng nội dung trả về đã được BE lọc theo lớp).
  - `exams/:id` — làm bài / xem kết quả (component khác nhau tuỳ `submission` đã tồn tại hay chưa — cân nhắc 1 component với `@switch` theo trạng thái thay vì 2 route riêng).

### Màn hình cần sửa

- **`features/admin/schedules-admin`**: form tạo/sửa lịch học thêm dropdown chọn lớp (`classId`, load từ `ClassesService.list()`), dropdown chọn `mode` (online/offline), input `meetingLink` chỉ hiện khi `mode === 'online'` (giống cách `documents-admin` ẩn/hiện field theo `type` — theo mẫu có sẵn, không cần pattern mới).
- **`features/attendance/check-in`**: đổi tên khái niệm sang "Tham gia lớp học" cho buổi online — hiện nút kèm `meetingLink` (mở tab mới), gọi lại đúng `POST /attendance/check-in` nhưng giờ BE tự tính `present`/`late` theo giờ thay vì FE gửi `status` cố định `present`. Khi BE trả về yêu cầu nhập lý do trễ (hoặc FE tự đoán qua so sánh giờ trước khi gọi API), cần thêm modal nhập lý do trước khi submit. Buổi `mode === 'offline'` **ẩn nút tham gia hoàn toàn** (học sinh không tự điểm danh được — admin làm qua roster, xem mục dưới).
- **`features/attendance/attendance-history`**: không đổi nhiều — `attendance.schedule` đã có sẵn từ đợt sửa FK, chỉ cần đảm bảo status `absent` do cron tạo hiển thị đúng (đã có `ATTENDANCE_STATUS_LABEL`/`_CLASS` cho absent rồi, không cần thêm).
- **Mới — `features/admin/attendance-roster`** (hoặc gộp vào `schedules-admin` dưới dạng "Xem điểm danh" trên từng buổi): gọi `GET /schedules/:id/roster`, hiện danh sách toàn bộ học sinh trong lớp + trạng thái (hoặc "Chưa điểm danh" nếu chưa có bản ghi và buổi chưa kết thúc/cron chưa quét), cho phép admin bấm chỉnh từng dòng → `PUT /attendance/:id` (đã có) hoặc `POST /attendance/manual` (chưa có bản ghi). Đây là màn **bắt buộc phải có** trước khi tính năng offline dùng được, vì offline không có nút tự điểm danh.
- **Mới — `features/admin/classes-admin`**: theo đúng khuôn mẫu 4 màn admin hiện có (`schedules-admin` là mẫu gần nhất do cũng có quan hệ chọn từ danh sách khác) — list phân trang, modal tạo/sửa, và thêm phần quản lý thành viên lớp (thêm/gỡ học sinh) — có thể làm dạng modal riêng "Quản lý học sinh" mở từ mỗi dòng lớp trong bảng.
- **Mới — `features/exams/exam-list`** (học sinh) và **`features/exams/exam-take`** (làm bài — trắc nghiệm dùng radio, tự luận dùng textarea) và **`features/exams/exam-result`** (xem điểm sau khi có `totalScore`, hoặc "Đang chờ chấm" nếu `status === 'grading'`).
- **Mới — `features/admin/exams-admin`**: tạo đề + thêm câu hỏi (form động thêm option cho câu MC), và màn chấm bài tự luận (`GET /exams/:id/submissions?status=grading` → form nhập điểm từng câu tự luận → `PUT .../grade`).
- **`core/layout/main-layout`**: thêm mục nav "Lớp học" (`admin/classes`), "Đề kiểm tra" (`exams` cho học sinh, `admin/exams` cho admin) vào sidebar, theo đúng cách 4 mục "Quản trị" hiện có đang `@if (isAdmin())`.

### Điểm cần lưu ý khi implement

- `check-in.ts` hiện giả định **mọi buổi học đều tự điểm danh được** (`selectedDone`, `pickDefault` không phân biệt online/offline) — khi thêm `mode`, phải lọc `todaySchedules`/danh sách chọn để loại buổi offline khỏi màn này (offline không xuất hiện ở đây nữa, chỉ xuất hiện ở roster admin).
- Toàn bộ 4 màn admin hiện có đều theo khuôn: signal `loading`/`error`/`items`, `load(page)`, modal `Modal` dùng chung ở `shared/ui/modal/`, debounce tìm kiếm 350ms — **giữ đúng khuôn này** cho `classes-admin` và `exams-admin` thay vì tự nghĩ pattern mới.
- Vì `forbidNonWhitelisted: true` ở BE, mọi request model mới (`CreateClassRequest`, `CreateExamRequest`, `SubmitExamRequest`...) phải khớp DTO backend tuyệt đối field-for-field — xem lại DTO thật trong `apps/api/src/**/dto/` (khi đã code) trước khi viết request model, đừng suy đoán.
