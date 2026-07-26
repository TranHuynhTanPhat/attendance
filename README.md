# AttendX — Hệ thống điểm danh

Monorepo quản lý bằng [Turborepo](https://turborepo.com) + [Bun](https://bun.sh).

| Workspace | Thư mục | Công nghệ | Cổng dev |
|---|---|---|---|
| `attendance-api` | `apps/api` | NestJS 11 · TypeORM · PostgreSQL · JWT | http://localhost:3000 |
| `attendance-web` | `apps/web` | Angular 21 · SSR · Tailwind 4 | http://localhost:4200 |

Swagger của API: http://localhost:3000/api/docs

## Yêu cầu

- **Node ≥ 20.19** (có `.nvmrc`: `nvm use`)
- **Bun ≥ 1.3** — dùng làm package manager, không dùng npm/yarn
- **PostgreSQL** cho backend

## Bắt đầu

```bash
nvm use                 # Node 20.19.5
bun install             # cài dependency toàn bộ workspace

cp apps/api/.env.example apps/api/.env   # rồi điền thông tin database
bun run dev             # chạy song song api (3000) + web (4200)
```

## Lệnh

```bash
bun run dev         # chạy cả hai app
bun run dev:api     # chỉ backend
bun run dev:web     # chỉ frontend
bun run build       # build cả hai (có turbo cache)
bun run test        # test cả hai
bun run lint        # lint
bun run clean       # dọn dist / .turbo / node_modules
```

Chạy cho riêng một app: `bunx turbo run build --filter=attendance-web`.

## Cấu trúc

```
attendance/
├── apps/
│   ├── api/        # NestJS
│   └── web/        # Angular
├── turbo.json      # định nghĩa task
├── package.json    # bun workspaces
└── bun.lock        # lockfile duy nhất
```
