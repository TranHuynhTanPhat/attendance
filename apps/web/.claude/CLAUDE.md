# Attendance Web — Hướng dẫn cho Claude Code

Frontend cho hệ thống điểm danh **AttendX** (Angular 21 standalone + signals + zoneless + SSR + Tailwind 4).
Đây là workspace `attendance-web` trong monorepo Turborepo — xem `../../.claude/CLAUDE.md` ở thư mục gốc.
Backend đi kèm: `../api` (NestJS + PostgreSQL), tài liệu ở `../api/.claude/CLAUDE.md`.

Cả 6 màn cũ đã nối API thật: Đăng nhập, Điểm danh, Lịch sử điểm danh, Bảng điểm, Lịch học, Tài liệu. Từ 2026-07-30 có thêm 6 tính năng mới (lớp học, điểm danh online/offline, roster, đề kiểm tra) — xem § "Kế hoạch mở rộng" phía dưới, giờ đã đổi tên thành "đã triển khai".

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
    │   ├── models/                   # user, topic, attendance, point, schedule, document, class, exam + requests/
    │   ├── services/                 # attendance, points, schedules, documents, classes, exams, users (gọi ApiService)
    │   └── utils/
    │       ├── date.util.ts          # todayIso(), toHhMm()
    │       └── http-error.util.ts    # apiErrorMessage()
    │
    ├── shared/ui/
    │   ├── state-block/              # khối loading / lỗi + nút Thử lại / rỗng, dùng chung mọi màn danh sách
    │   ├── pagination/                # điều hướng trang, dùng chung màn danh sách có phân trang
    │   └── modal/                     # overlay dùng chung cho form tạo/sửa của các màn admin
    │
    └── features/
        ├── auth/login/                       Đăng nhập (Signal Forms)
        ├── auth/register/                    Đăng ký
        ├── auth/forgot-password/             Quên mật khẩu — nhập email, gửi liên kết đặt lại
        ├── auth/reset-password/              Đặt lại mật khẩu — đọc `?token=` từ URL
        ├── auth/change-password/             Đổi mật khẩu (khi đã đăng nhập)
        ├── attendance/check-in/              Chọn buổi học online → điểm danh (server tự tính present/late)
        ├── attendance/attendance-history/    Thống kê + bảng lịch sử (+ scope admin)
        ├── points/point-dashboard/           Điểm theo topic
        ├── schedules/schedule-list/          Lịch học gom nhóm theo ngày
        ├── documents/document-list/          Tài liệu, lọc theo loại + tìm kiếm
        ├── exams/exam-list/                  Danh sách đề kiểm tra của lớp mình (học sinh)
        ├── exams/exam-take/                  Làm bài (MC + tự luận) hoặc xem kết quả nếu đã nộp
        └── admin/                            classes-admin, schedules-admin, documents-admin, topics-admin,
                                               grading-admin, attendance-roster, exams-admin (đều gated adminGuard)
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
| `/exams` | Đề kiểm tra | `authGuard` | `ExamList` |
| `/exams/:id` | Làm bài kiểm tra | `authGuard` | `ExamTake` |
| `/admin/classes` | Quản lý lớp học | `authGuard` + `adminGuard` | `ClassesAdmin` |
| `/admin/attendance-roster/:scheduleId` | Điểm danh theo buổi | `authGuard` + `adminGuard` | `AttendanceRoster` |
| `/admin/exams` | Quản lý đề kiểm tra | `authGuard` + `adminGuard` | `ExamsAdmin` |
| `''` (con của `/`) | — | | redirect → `/attendance/check-in` |
| `**` | — | | redirect → `/` |

Bảng trên chưa liệt kê hết 4 route `admin/*` cũ (`schedules-admin`, `documents-admin`, `topics-admin`, `grading-admin`) và `account/change-password` — drift có sẵn từ trước, xem `app.routes.ts` để có danh sách đầy đủ và chính xác.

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
- `Schedule` (2026-07-30) có thêm `class: Class`, `mode: 'online' | 'offline'`, `meetingLink?`. `POST /attendance/check-in` **không còn nhận `status`** từ client — backend tự tính `present`/`late` theo giờ, 400 kèm message yêu cầu "lý do" khi trễ (FE bắt message này để hiện field ghi chú bắt buộc, xem `check-in.ts`).

### Endpoint đang dùng

| Màn | Endpoint |
|---|---|
| Login | `POST /auth/login` |
| Register | `POST /auth/register` |
| Quên mật khẩu | `POST /auth/forgot-password` |
| Đặt lại mật khẩu | `POST /auth/reset-password` |
| Đổi mật khẩu | `POST /auth/change-password/:id` |
| Check-in | `GET /schedules`, `GET /attendance`, `POST /attendance/check-in` (chỉ buổi online) |
| Lịch sử | `GET /attendance/stats`, `GET /attendance`, `GET /schedules`, `GET /attendance/all` (admin) |
| Bảng điểm | `GET /points` |
| Lịch học | `GET /schedules` |
| Lớp học (admin) | `GET/POST/PUT/DELETE /classes`, `POST /classes/:id/students`, `DELETE /classes/:id/students/:userId` |
| Điểm danh theo buổi (roster, admin) | `GET /schedules/:id/roster`, `POST /attendance/manual`, `PUT /attendance/:id` |
| Đề kiểm tra (học sinh) | `GET /exams`, `GET /exams/:id`, `POST /exams/:id/submit` |
| Đề kiểm tra (admin) | `POST/PUT/DELETE /exams`, `POST /exams/:id/questions`, `GET /exams/:id/submissions`, `GET /exams/:id/submissions/:submissionId`, `PUT /exams/:id/submissions/:submissionId/grade` |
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

1. ~~Chưa có UI cho admin ghi dữ liệu~~ — **đã có đầy đủ**: 7 màn `features/admin/{schedules-admin,documents-admin,topics-admin,grading-admin,classes-admin,attendance-roster,exams-admin}`, route `admin/*` (gated `adminGuard`), nav "Quản trị" trong `main-layout`. Mỗi màn có list phân trang (trừ topics — dataset nhỏ), tạo/sửa/xoá, gọi đúng service tương ứng trong `core/services/`; request model khớp DTO backend field-for-field. Màn Lịch sử vẫn có chế độ xem "Tất cả học viên" cho admin riêng.
2. ~~Chưa có màn đăng ký / quên mật khẩu / đổi mật khẩu~~ — **đã có cả bốn màn** (`login`, `register`, `forgot-password`, `reset-password`, `account/change-password`); backend `POST /auth/change-password/:id` cũng đã được vá (có `JwtAuthGuard` + kiểm tra chủ sở hữu, `UpdateUserDto` không còn field `role`).
3. **Nút "Đăng nhập với Google"** trong `login.html` chỉ là UI tĩnh; backend không hỗ trợ OAuth.
4. ~~`isLoggedIn()` không decode `exp`~~ — **đã vá**: `core/utils/jwt.util.ts` có `isJwtExpired()` (tự decode payload JWT bằng `atob`, so `exp` với `Date.now()`), `AuthService.isLoggedIn()` gọi hàm này — token hết hạn bị coi là chưa đăng nhập ngay tại `authGuard`, không cần đợi request đầu tiên trả 401.
5. **Chưa có ESLint, chưa có CI.** Test mới có `app.spec.ts` + `auth.service.spec.ts`, `admin.guard.spec.ts` — phần lớn màn hình (kể cả 4 màn admin, forgot/reset-password) vẫn chưa có test.
6. ~~Git: repo mới có 1 commit, nhiều thư mục untracked~~ — **hết hiệu lực**: repo đã có nhiều commit, `git status` sạch.
7. Signal Forms (`@angular/forms/signals`) là API **experimental**; nâng Angular minor có thể breaking.
8. Backend đã hỗ trợ phân trang/lọc (`PaginationQueryDto`) cho `schedules`/`documents`/`points/all`/`attendance/all`, và các màn admin tương ứng đã dùng đúng. **Chưa xác nhận** các màn không phải admin (check-in, attendance-history, point-dashboard, schedule-list, document-list) đã chuyển sang phân trang server hay vẫn tải toàn bộ rồi lọc client — cần audit riêng nếu muốn khẳng định chắc chắn.

## Kế hoạch mở rộng đợt 2 — chốt thiết kế 2026-07-30, CHƯA viết code

Phần FE tương ứng với backend ở `apps/api/.claude/CLAUDE.md` § "Kế hoạch mở rộng đợt 2". Kế hoạch chi tiết đầy đủ ở file plan `~/.claude/plans/encapsulated-doodling-pnueli.md`. Tóm tắt các màn sẽ thêm/sửa:

1. **`exam-list`/`exam-take`**: thay field `mySubmission` đơn lẻ bằng `attemptsUsed`/`allowedAttempts`/`canAttempt`/`latestSubmission` — cho phép hiện nút "Làm lại" khi còn lượt thay vì chỉ gate theo "đã nộp hay chưa" như hiện tại.
2. **`exams-admin`**: thêm field `maxAttempts` (có label) vào form tạo đề; thêm panel liệt kê lượt làm bài từng học sinh + nút "Mở lại" (gọi `POST /exams/:id/students/:studentId/reopen`); thêm khối "Nhập câu hỏi từ file" (`<input type="file">` + `FormData`); thêm `Pagination` cho danh sách đề (hiện tải hết một lần).
3. **`topics-admin`**: thêm `Pagination` + ô tìm kiếm (hiện tải hết một lần).
4. **`users-admin`** (màn mới): danh sách user phân trang/search + modal "Tạo tài khoản học sinh" (form `fullName/email/phone?`, có label) → hiện mật khẩu tạm 1 lần kèm nút sao chép. Route `admin/users`.
5. **`class-detail`** (màn mới, route `/admin/classes/:id`): 3 tab Học sinh/Lịch học/Điểm — tab Học sinh chuyển nguyên logic modal "Quản lý học sinh" hiện có trong `classes-admin` sang đây; tab Lịch học/Điểm gọi `schedulesService.list({classId})`/`pointsService.findAll({classId})` (cần backend thêm filter `classId`, xem CLAUDE.md api). `classes-admin` đổi nút "Học sinh" từ mở modal thành điều hướng sang route mới.

Quyết định đã chốt: reopen cấp thêm 1 lượt; mật khẩu học sinh tự sinh; trang chi tiết lớp dùng tab; import chỉ thêm câu hỏi vào đề có sẵn — chi tiết xem root CLAUDE.md § "Kế hoạch mở rộng đợt 2".

## 6 tính năng mới — đã triển khai 2026-07-30

Phần FE tương ứng với 6 tính năng ở backend (xem `apps/api/.claude/CLAUDE.md` § "Lộ trình 6 tính năng"). Model/service/route mới đã liệt kê ở § "Cấu trúc thư mục", § "Bảng route", § "Endpoint đang dùng" phía trên. Vài điểm đáng nhớ khi đọc/sửa code các màn mới:

- **`check-in.ts`**: chỉ hiện buổi `mode === 'online'` (computed `onlineSchedules`); nút "Xác nhận điểm danh" gọi `POST /attendance/check-in` **không kèm `status`** (BE tự tính). Nếu BE trả 400 có chữ "lý do" → set `reasonRequired = true`, tô đỏ ô ghi chú, không tự mở modal riêng (chỉ giữ nguyên form để học sinh nhập rồi bấm lại). Buổi có `meetingLink` hiện thêm nút "Tham gia lớp học" mở tab mới (`window.open`), tách biệt với hành động điểm danh.
- **`schedules-admin`**: form thêm dropdown `classId`/`mode` và field `meetingLink` chỉ hiện khi `mode === 'online'` — đây là **ví dụ đầu tiên trong repo** của kiểu ẩn/hiện field theo field khác (`@if (form().mode === 'online')`); tài liệu cũ ghi nhầm là "giống `documents-admin`" — **không đúng**, `documents-admin` luôn hiện cả 2 field không điều kiện. Mỗi dòng buổi offline có thêm nút mở `admin/attendance-roster/:scheduleId`.
- **`features/admin/attendance-roster`** (mới): đọc `scheduleId` qua `route.snapshot.paramMap` (không dùng `ActivatedRoute` reactive), gọi `GET /schedules/:id/roster`, mỗi dòng có dropdown status + input note + nút Lưu — gọi `PUT /attendance/:id` nếu dòng đã có `attendance`, hoặc `POST /attendance/manual` nếu chưa (roster trả `attendance: null` cho học sinh chưa điểm danh).
- **`features/admin/classes-admin`** (mới): theo khuôn 4 màn admin cũ (list phân trang + `Modal`), cộng 1 modal phụ "Quản lý học sinh" — dropdown chọn 1 user chưa thuộc lớp (lọc bằng `computed` so với `class.students`) + nút Thêm, danh sách học sinh hiện có kèm nút gỡ từng dòng.
- **`features/exams/exam-list` + `exam-take`** (mới, học sinh): `GET /exams` trả kèm `mySubmission` (null nếu chưa nộp) để list hiện đúng trạng thái mà không cần gọi thêm request; `GET /exams/:id` cũng trả kèm `mySubmission.answers[]` khi đã nộp, nên `exam-take` chỉ cần 1 lần gọi `detail()` để quyết định hiện form làm bài hay màn kết quả (`@if (alreadySubmitted())`), không cần route/component riêng cho "xem kết quả".
- **`features/admin/exams-admin`** (mới): không dùng route/modal riêng cho chi tiết đề — toggle giữa list và "chi tiết" (câu hỏi + chấm bài) bằng 1 signal `selectedExam` trong cùng component, tải qua `examsService.detail(id)` (admin nhận đầy đủ `isCorrect`). Form thêm câu hỏi MC có mảng `options` động (thêm/xoá dòng, radio chọn đáp án đúng). Chấm bài: chọn 1 submission trong danh sách `grading` → `GET .../submissions/:id` lấy `answers[]` lọc còn câu essay → nhập điểm từng câu → `PUT .../grade`.
- `ExamQuestion.options` gõ kiểu `(ExamQuestionOption | ExamQuestionOptionForStudent)[]` (union theo phần tử, không phải union theo mảng) — `exams-admin.ts` có helper `isOptionCorrect()` để truy cập `isCorrect` an toàn kiểu thay vì ép kiểu trong template.
- Toàn bộ request model mới (`CreateClassRequest`, `CreateExamRequest`, `SubmitExamRequest`...) khớp DTO backend field-for-field (`forbidNonWhitelisted: true` ở BE) — xem DTO thật trong `apps/api/src/{classes,exams,attendance,schedules}/dto/` nếu cần đối chiếu.
