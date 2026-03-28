# ERD — Attendance API

Sơ đồ quan hệ thực thể cho hệ thống điểm danh.

---

## Sơ đồ ERD (Mermaid)

```mermaid
erDiagram
    USERS {
        int id PK
        string full_name
        string email UK
        string password
        enum role "admin | student"
        timestamp created_at
        timestamp updated_at
    }

    ATTENDANCES {
        int id PK
        int user_id FK
        enum status "present | absent | late"
        date session_date
        string note
        timestamp created_at
    }

    TOPICS {
        int id PK
        string name UK
        string description
        timestamp created_at
        timestamp updated_at
    }

    POINTS {
        int id PK
        int user_id FK
        int topic_id FK
        decimal score "0.00 - 100.00"
        string note
        timestamp created_at
    }

    SCHEDULES {
        int id PK
        string title
        string description
        date session_date
        time start_time
        time end_time
        string location
        string instructor
        timestamp created_at
        timestamp updated_at
    }

    DOCUMENTS {
        int id PK
        string title
        string description
        string url
        enum type "slide | video | pdf | link | other"
        string topic
        int created_by FK
        timestamp created_at
        timestamp updated_at
    }

    USERS ||--o{ ATTENDANCES : "điểm danh"
    USERS ||--o{ POINTS : "có điểm"
    USERS ||--o{ DOCUMENTS : "tạo tài liệu"
    TOPICS ||--o{ POINTS : "thuộc topic"
```

---

## Chi tiết các bảng

### 1. `users` — Người dùng

| Cột | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `INT` | PK, AUTO_INCREMENT | Khóa chính |
| `full_name` | `VARCHAR` | NOT NULL | Họ và tên |
| `email` | `VARCHAR` | NOT NULL, UNIQUE | Địa chỉ email |
| `password` | `VARCHAR` | NOT NULL | Mật khẩu đã hash (bcrypt) |
| `role` | `ENUM` | DEFAULT `student` | `admin` hoặc `student` |
| `created_at` | `TIMESTAMP` | AUTO | Thời gian tạo |
| `updated_at` | `TIMESTAMP` | AUTO | Thời gian cập nhật |

---

### 2. `attendances` — Điểm danh

| Cột | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `INT` | PK, AUTO_INCREMENT | Khóa chính |
| `user_id` | `INT` | FK → `users.id` | Người điểm danh |
| `status` | `ENUM` | DEFAULT `present` | `present` / `absent` / `late` |
| `session_date` | `DATE` | NOT NULL | Ngày buổi học |
| `note` | `VARCHAR` | NULLABLE | Ghi chú (vd: lý do trễ) |
| `created_at` | `TIMESTAMP` | AUTO | Thời gian điểm danh |

> **Unique constraint**: `(user_id, session_date)` — Mỗi user chỉ điểm danh 1 lần/ngày

---

### 3. `topics` — Chủ đề / Môn học

| Cột | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `INT` | PK, AUTO_INCREMENT | Khóa chính |
| `name` | `VARCHAR` | NOT NULL, UNIQUE | Tên topic |
| `description` | `TEXT` | NULLABLE | Mô tả topic |
| `created_at` | `TIMESTAMP` | AUTO | Thời gian tạo |
| `updated_at` | `TIMESTAMP` | AUTO | Thời gian cập nhật |

---

### 4. `points` — Điểm số

| Cột | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `INT` | PK, AUTO_INCREMENT | Khóa chính |
| `user_id` | `INT` | FK → `users.id` | Chủ nhân điểm |
| `topic_id` | `INT` | FK → `topics.id` | Thuộc topic nào |
| `score` | `DECIMAL(5,2)` | NOT NULL, 0-100 | Điểm số |
| `note` | `VARCHAR` | NULLABLE | Ghi chú (vd: lý do) |
| `created_at` | `TIMESTAMP` | AUTO | Thời gian nhập điểm |

---

### 5. `schedules` — Lịch học

| Cột | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `INT` | PK, AUTO_INCREMENT | Khóa chính |
| `title` | `VARCHAR` | NOT NULL | Tiêu đề buổi học |
| `description` | `TEXT` | NULLABLE | Nội dung buổi học |
| `session_date` | `DATE` | NOT NULL | Ngày học |
| `start_time` | `TIME` | NOT NULL | Giờ bắt đầu |
| `end_time` | `TIME` | NOT NULL | Giờ kết thúc |
| `location` | `VARCHAR` | NULLABLE | Địa điểm (vd: Phòng A101) |
| `instructor` | `VARCHAR` | NULLABLE | Tên giảng viên |
| `created_at` | `TIMESTAMP` | AUTO | Thời gian tạo |
| `updated_at` | `TIMESTAMP` | AUTO | Thời gian cập nhật |

---

### 6. `documents` — Tài liệu

| Cột | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `INT` | PK, AUTO_INCREMENT | Khóa chính |
| `title` | `VARCHAR` | NOT NULL | Tiêu đề tài liệu |
| `description` | `TEXT` | NULLABLE | Mô tả tài liệu |
| `url` | `VARCHAR` | NOT NULL | Đường dẫn tài liệu |
| `type` | `ENUM` | DEFAULT `other` | `slide` / `video` / `pdf` / `link` / `other` |
| `topic` | `VARCHAR` | NULLABLE | Tag chủ đề liên quan |
| `created_by` | `INT` | FK → `users.id` | Admin đã tạo |
| `created_at` | `TIMESTAMP` | AUTO | Thời gian tạo |
| `updated_at` | `TIMESTAMP` | AUTO | Thời gian cập nhật |

---

## Quan hệ tóm tắt

| Bảng A | Quan hệ | Bảng B | Ghi chú |
|---|---|---|---|
| `users` | 1 — N | `attendances` | 1 user có nhiều bản ghi điểm danh |
| `users` | 1 — N | `points` | 1 user có nhiều điểm số |
| `topics` | 1 — N | `points` | 1 topic có nhiều bản ghi điểm |
| `users` | 1 — N | `documents` | 1 admin tạo nhiều tài liệu |

> **Lưu ý:** Bảng `schedules` không có khóa ngoại. Lịch học là độc lập — không ràng buộc trực tiếp với `attendances`. Khi user điểm danh, họ nhập `session_date` trùng với ngày trong lịch học.

---

## Ghi chú kỹ thuật

- **ORM**: TypeORM với `synchronize: true` (development) — tự động tạo bảng từ entity
- **Database**: PostgreSQL
- **Mật khẩu**: Được hash bằng `bcrypt` (salt rounds = 10), không bao giờ lưu plaintext
- **Soft delete**: Chưa áp dụng — xóa cứng (hard delete)
- **Timestamps**: Tất cả bảng đều có `created_at`, các bảng được sửa đổi có thêm `updated_at`
