# Attendance — Monorepo (Turborepo + Bun)

Monorepo hệ thống điểm danh **AttendX**, gồm hai app:

| Workspace | Thư mục | Công nghệ | Cổng |
|---|---|---|---|
| `attendance-api` | [apps/api/](apps/api/) | NestJS 11 + TypeORM + PostgreSQL + JWT | 3000 |
| `attendance-web` | [apps/web/](apps/web/) | Angular 21 + SSR + Tailwind 4 (zoneless) | 4200 |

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
bun run lint             # lint (hiện chỉ api có script lint)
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

## Lộ trình tính năng mới (chưa phát triển)

Chốt thiết kế cùng người dùng ngày 2026-07-27, **chưa viết code** — chỉ là bản kế hoạch để tham khảo khi bắt tay làm thật:

1. Lớp học (`Class`) — học sinh có thể thuộc **nhiều** lớp (quan hệ nhiều-nhiều).
2. Lịch học gắn với 1 lớp cụ thể; học sinh chỉ thấy lịch của (các) lớp mình thuộc.
3. Lịch học có 2 loại **online**/**offline**. Online có link, học sinh tự bấm "Tham gia" — trong 5 phút đầu tính đúng giờ, sau đó tính đi trễ (bắt buộc nhập lý do), quá giờ kết thúc buổi thì từ chối điểm danh.
4. Offline **không có nút tự điểm danh** — admin điểm danh tay qua màn danh sách lớp (roster) cho từng buổi học.
5. Học sinh không điểm danh (cả online lẫn offline) sẽ được 1 **cron job** quét sau khi buổi học kết thúc, tự tạo bản ghi điểm danh trạng thái "vắng mặt" thật trong DB (không tính ảo lúc hiển thị).
6. Đề kiểm tra (`Exam`) — trắc nghiệm (chấm tự động theo đáp án có sẵn) và tự luận (admin chấm tay), 1 đề có thể gắn nhiều topic và ngược lại; sau khi chấm xong tự tạo bản ghi vào bảng điểm (`points`) hiện có.

Thiết kế chi tiết (entity, endpoint, migration cần lưu ý) ở `apps/api/.claude/CLAUDE.md` § "Kế hoạch mở rộng". Phần UI/route tương ứng ở `apps/web/.claude/CLAUDE.md` § "Kế hoạch mở rộng". **Lưu ý quan trọng trước khi implement**: repo này chưa có hệ thống migration (`synchronize: true` chỉ chạy ở dev) — sự cố thực tế đã xảy ra khi deploy tính năng quên mật khẩu lên production (Neon) mà quên đồng bộ schema tay, phải vá lại bằng SQL thủ công sau khi lỗi đã xảy ra trên production. Bất kỳ entity mới/đổi nào trong 6 mục trên đều phải có kế hoạch migrate Neon rõ ràng **trước khi merge**, không lặp lại sự cố đó.

## Vấn đề đã biết

1. **`bun run lint` fail** — 11 lỗi + 2 cảnh báo trong `apps/api` (`no-unsafe-*`, `no-unsafe-enum-comparison`, `OneToMany` không dùng). Đây là **tình trạng có sẵn từ trước khi gộp** (repo gốc báo 31 lỗi), không phải do monorepo. Chưa sửa vì nằm ngoài phạm vi việc setup.
2. **`apps/web` chưa có script `lint`** (dự án Angular này không cài ESLint) → `turbo run lint` chỉ chạy cho api.
3. **`apps/api/.env` không nằm trong git** (bị `.gitignore`), đã được copy tay từ repo cũ sang khi gộp. Máy khác clone về phải tự tạo từ `apps/api/.env.example`.
4. Chưa có `packages/` dùng chung. Model của API và interface của Web đang định nghĩa trùng nhau hai nơi — ứng viên tốt nhất để tách thành `packages/shared-types` sau này.
5. Chưa cấu hình remote cache của Turborepo (đang `Remote caching disabled`), chưa có CI.
