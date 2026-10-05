# ERD — Attendance API

Sơ đồ quan hệ thực thể của `attendance-api`. **Nguồn: schema thật của Postgres sau khi chạy đủ migration** (sơ đồ chính vẽ tới migration thứ 7; 4 bảng nội dung HSK + tính năng "mở bài học cho lớp" của các migration `1790410779435`/`1790600000000` ở mục riêng bên dưới) (không phải suy từ entity), đối chiếu ngày 2026-09-26. Khi đổi schema, cập nhật lại file này cùng lúc với migration.

Quy ước chung: mọi khoá chính là `uuid` (`uuid_generate_v4()`) trừ `learning_states` (khoá chính = `user_id`) và hai bảng nối (khoá chính kép). Timestamp mặc định `now()`. Entity dùng camelCase, DB dùng snake_case.

---

## Sơ đồ (Mermaid)

```mermaid
erDiagram
    USERS {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar phone UK "nullable"
        varchar password "bcrypt, @Exclude"
        enum role "admin | student, default student"
        varchar reset_password_token_hash "nullable, SHA-256"
        timestamptz reset_password_expires_at "nullable"
        timestamp created_at
        timestamp updated_at
    }

    CLASSES {
        uuid id PK
        varchar name UK
        varchar description "nullable"
        timestamp created_at
        timestamp updated_at
    }

    CLASS_STUDENTS {
        uuid class_id PK,FK
        uuid user_id PK,FK
    }

    TOPICS {
        uuid id PK
        varchar name UK
        varchar description "nullable"
        timestamp created_at
        timestamp updated_at
    }

    SCHEDULES {
        uuid id PK
        varchar title
        varchar description "nullable"
        date session_date
        time start_time
        time end_time
        varchar location "nullable"
        enum mode "online | offline"
        varchar meeting_link "nullable, bắt buộc khi online (ở DTO)"
        timestamptz absent_swept_at "nullable, cờ cron đã quét"
        uuid instructor_id FK
        uuid topic_id FK
        uuid class_id FK "nullable ở DB (buổi học cũ)"
        timestamp created_at
        timestamp updated_at
    }

    ATTENDANCES {
        uuid id PK
        enum status "present | absent | late, default present"
        varchar note "nullable"
        uuid user_id FK
        uuid schedule_id FK "nullable, SET NULL"
        timestamp created_at
    }

    POINTS {
        uuid id PK
        numeric score "decimal(5,2)"
        varchar note "nullable"
        uuid user_id FK
        uuid topic_id FK
        uuid exam_id FK "nullable, SET NULL — điểm sinh từ đề nào"
        timestamp created_at
    }

    DOCUMENTS {
        uuid id PK
        varchar title
        varchar description "nullable"
        varchar url
        enum type "slide | video | pdf | link | other"
        varchar topic "chuỗi tự do, KHÔNG phải FK"
        uuid created_by FK "nullable, SET NULL"
        timestamp created_at
        timestamp updated_at
    }

    EXAMS {
        uuid id PK
        varchar title
        varchar description "nullable"
        timestamptz open_at "nullable"
        timestamptz close_at "nullable"
        int max_attempts "default 1, 1..10 ở DTO"
        uuid class_id FK
        uuid created_by FK "nullable, SET NULL"
        timestamp created_at
        timestamp updated_at
    }

    EXAM_TOPICS {
        uuid exam_id PK,FK
        uuid topic_id PK,FK
    }

    EXAM_QUESTIONS {
        uuid id PK
        enum type "multiple_choice | essay"
        varchar content
        numeric points "decimal(5,2)"
        int order
        uuid exam_id FK
    }

    EXAM_QUESTION_OPTIONS {
        uuid id PK
        varchar content
        boolean is_correct "chỉ trả cho admin"
        uuid question_id FK
    }

    EXAM_SUBMISSIONS {
        uuid id PK
        int attempt_number "default 1"
        enum status "submitted | grading | graded"
        numeric auto_score "default 0"
        numeric manual_score "nullable"
        numeric total_score "nullable"
        timestamptz graded_at "nullable"
        uuid exam_id FK
        uuid student_id FK
        uuid graded_by FK "nullable, SET NULL"
        timestamp submitted_at
    }

    EXAM_ANSWERS {
        uuid id PK
        text essay_text "nullable"
        boolean is_correct "nullable"
        numeric score "nullable tới khi chấm"
        uuid submission_id FK
        uuid question_id FK
        uuid selected_option_id FK "nullable, SET NULL"
    }

    EXAM_ATTEMPT_GRANTS {
        uuid id PK
        int extra_attempts "default 0"
        uuid exam_id FK
        uuid student_id FK
        timestamp created_at
        timestamp updated_at
    }

    LEARNING_STATES {
        uuid user_id PK,FK
        jsonb data "cài đặt + tiến độ + SRS, tối đa 1 MB"
        int version "default 1, khoá compare-and-swap"
        timestamptz updated_at
    }

    USERS ||--o{ CLASS_STUDENTS : "thuộc"
    CLASSES ||--o{ CLASS_STUDENTS : "có"
    CLASSES ||--o{ SCHEDULES : "có buổi học"
    CLASSES ||--o{ EXAMS : "có đề"
    USERS ||--o{ SCHEDULES : "giảng viên"
    TOPICS ||--o{ SCHEDULES : "chủ đề"
    SCHEDULES ||--o{ ATTENDANCES : "điểm danh"
    USERS ||--o{ ATTENDANCES : "của"
    USERS ||--o{ POINTS : "của"
    TOPICS ||--o{ POINTS : "theo topic"
    EXAMS ||--o{ POINTS : "sinh ra"
    USERS ||--o{ DOCUMENTS : "tạo"
    EXAMS ||--o{ EXAM_TOPICS : "gắn"
    TOPICS ||--o{ EXAM_TOPICS : "gắn"
    EXAMS ||--o{ EXAM_QUESTIONS : "gồm"
    EXAM_QUESTIONS ||--o{ EXAM_QUESTION_OPTIONS : "lựa chọn"
    EXAMS ||--o{ EXAM_SUBMISSIONS : "bài nộp"
    USERS ||--o{ EXAM_SUBMISSIONS : "học sinh"
    EXAM_SUBMISSIONS ||--o{ EXAM_ANSWERS : "câu trả lời"
    EXAM_QUESTIONS ||--o{ EXAM_ANSWERS : "cho câu"
    EXAM_QUESTION_OPTIONS |o--o{ EXAM_ANSWERS : "được chọn"
    EXAMS ||--o{ EXAM_ATTEMPT_GRANTS : "cấp thêm lượt"
    USERS ||--o{ EXAM_ATTEMPT_GRANTS : "cho học sinh"
    USERS ||--o| LEARNING_STATES : "tiến độ học"
```

(Không vẽ `exams.created_by`, `exam_submissions.graded_by` để sơ đồ khỏi rối — cả hai là FK tới `users`, `SET NULL`.)

---

---

## Nội dung HSK + mở bài học cho lớp (migration `1790410779435-CreateHskContentTables`, `1790500000000-AddWordsRadicals`, `1790600000000-CreateLessonOpenings`)

```mermaid
erDiagram
    LESSONS {
        varchar id PK "hsk1-l01"
        varchar version "3.0 | 2.0, default 3.0 — thêm 1790700000000"
        int band
        int order "UNIQUE (version, band, order)"
        jsonb title
        jsonb summary
        jsonb content "nguyên lesson.json (đã điền media)"
        int schema_version "default 1"
        enum status "draft | published, default draft"
        int word_count "default 0"
        text_array block_types "default {}"
        int est_minutes "default 0"
        uuid created_by FK "SET NULL"
    }
    LESSON_ASSETS {
        uuid id PK
        varchar lesson_id FK "CASCADE"
        enum kind "pptx | image | audio"
        varchar ref "khoá audio-map, null với pptx/ảnh"
        text url
        varchar public_id "index"
        varchar resource_type
        varchar file_hash
        int bytes "default 0"
    }
    WORDS {
        varchar id PK "w-..."
        varchar hanzi
        varchar pinyin
        varchar version "3.0 | 2.0, default 3.0 — thêm 1790700000000"
        int band "index"
        varchar part_of_speech "nullable"
        jsonb meaning
        jsonb example "nullable"
        jsonb radicals "nullable, mảng chuỗi — thêm 1790500000000"
        text audio_url "nullable"
        varchar audio_public_id "nullable"
        varchar audio_resource_type "nullable"
    }
    LESSON_OPENINGS {
        uuid id PK
        varchar lesson_id FK "CASCADE"
        uuid class_id FK "CASCADE"
        uuid opened_by FK "SET NULL"
        timestamp opened_at "default now()"
    }
    LESSONS ||--o{ LESSON_ASSETS : "có"
    USERS ||--o{ LESSONS : "created_by"
    LESSONS ||--o{ LESSON_OPENINGS : "được mở cho"
    CLASSES ||--o{ LESSON_OPENINGS : "mở bài"
    USERS ||--o{ LESSON_OPENINGS : "opened_by"
```

`words` KHÔNG có FK tới `lessons`: từ dùng chung giữa các bài, bài chỉ tham chiếu bằng `wordIds` bên trong `content` (kiểm lúc import). `UNIQUE (lesson_id, kind, ref)` ở `lesson_assets` — `ref` null với pptx/ảnh nên Postgres không ràng buộc hai dòng đó.

**`lesson_openings`** ghi nhận một LỚP đã được admin mở một bài (tính năng "mở bài học cho lớp") — học sinh chỉ thấy bài `published` nếu nó được mở cho (một trong) các lớp mình thuộc; admin không bị lọc (xem `LessonsService.index`/`getLesson` trong `apps/api/.claude/CLAUDE.md` § 10). `UNIQUE (lesson_id, class_id)` — mở lại lớp đã mở sẵn là no-op, không sinh dòng mới.

---

## Luật xoá (FK) — đã kiểm bằng `pg_constraint`

| Luật | Quan hệ |
|---|---|
| **`SET NULL`** (cột nullable có chủ đích) | `attendances.schedule_id` · `points.exam_id` · `documents.created_by` · `exams.created_by` · `exam_submissions.graded_by` · `exam_answers.selected_option_id` · `lessons.created_by` · `lesson_openings.opened_by` |
| **`CASCADE`** | **mọi FK còn lại** (31 FK tổng cộng, tính cả 4 FK của hai bảng nối `class_students`/`exam_topics`) |

Hệ quả cần nhớ:

- Xoá **topic** → xoá luôn `schedules`, `points` gắn với nó và dòng nối `exam_topics`. Xoá **lớp** → xoá `schedules`, `exams` của lớp (qua đó cả `exam_submissions`/`exam_answers`/`exam_attempt_grants`) **và mọi `lesson_openings` của lớp đó** (bài học quay về trạng thái "chưa mở" với lớp mới nếu tạo lại). **API chặn bằng 409 kèm số bản ghi sẽ mất (`dependents`), chỉ xoá khi có `?force=true`** (`DELETE /points/topics/:id`, `DELETE /classes/:id`) — nhưng `dependents` hiện KHÔNG đếm `lesson_openings` (chưa cập nhật khi thêm bảng này); schema thì không chặn gì, xoá thẳng trong DB vẫn dây chuyền.
- Xoá **buổi học** giữ lịch sử điểm danh (`attendances.schedule_id` → `NULL`). Xoá **đề** giữ điểm đã ghi (`points.exam_id` → `NULL`).
- Xoá **user** xoá luôn điểm danh, điểm, bài nộp, lượt cấp thêm, `learning_states` và dòng `class_students` của họ; các bài học/lượt mở họ tạo (`lessons.created_by`/`lesson_openings.opened_by`) chỉ mất người tạo (`NULL`), không bị xoá.
- Xoá **bài học** → xoá luôn `lesson_assets` và mọi `lesson_openings` của bài đó (mở lại cho lớp nào thì phải mở tay lại từ đầu).

## Ràng buộc UNIQUE (ngoài khoá chính)

| Bảng | Cột | Ý nghĩa |
|---|---|---|
| `users` | `email` · `phone` | `phone` nullable (nhiều NULL vẫn hợp lệ) |
| `topics` | `name` | |
| `classes` | `name` | |
| `attendances` | `(user_id, schedule_id)` | mỗi học sinh một bản ghi điểm danh mỗi buổi — chống đua giữa check-in/roster/cron quét vắng (migration `1785500000000`). `schedule_id` NULL (buổi đã xoá) thì không bị ràng buộc |
| `exam_submissions` | `(exam_id, student_id, attempt_number)` | chống đua khi nộp bài; số lượt đo bằng `attempt_number` |
| `exam_attempt_grants` | `(exam_id, student_id)` | một dòng cộng dồn `extra_attempts` mỗi lần admin "mở lại" |

**Vẫn không có UNIQUE** cho `points (user_id, topic_id, exam_id)` — chính sách "một dòng điểm mỗi (học sinh, đề, topic) = lượt cao nhất" được giữ bằng transaction + khoá tư vấn ở `ExamsService`, không phải bằng ràng buộc DB.

## Điểm cần biết khi đọc dữ liệu

- **Nullable ở DB dù entity coi là bắt buộc**: TypeORM sinh hầu hết cột FK là nullable (`schedules.class_id`, `exam_question_options.question_id`…). Tính bắt buộc nằm ở DTO/service. Riêng `schedules.class_id` còn có dữ liệu NULL thật (buổi học tạo trước khi có lớp) → cron quét vắng và roster có guard.
- **`exam_answers.is_correct`** là cột thật (chấm sẵn cho câu trắc nghiệm), không suy ra lúc đọc.
- **Điểm từ đề kiểm tra**: `points.exam_id` cho biết dòng điểm sinh từ đề nào. Mỗi (học sinh, đề, topic) giữ đúng một dòng = điểm CAO NHẤT trong các lượt đã chấm; nộp/chấm lại → `syncBestPoints` cập nhật đúng dòng đó (lên hoặc xuống), không thêm dòng. Điểm sửa tay bằng `PUT /points/:id` sẽ bị ghi đè ở lần chấm/nộp kế tiếp của đề đó. Các dòng điểm cũ trước migration `1789818500515` có `exam_id` = NULL nếu không khớp được lúc backfill.
- **Khả dụng của đề** (`open | not_open | closed | no_attempts_left`) **không lưu ở DB** — `computeAvailability()` tính từ `open_at/close_at/max_attempts`, số bản nộp và `extra_attempts`.
- **`learning_states.data`** chỉ là khối JSON mờ với server (`format: attendx-learning-backup`); logic gộp nằm ở frontend. `version` tăng 1 mỗi lần ghi thành công.
- **Bảng đời đầu trên Neon thiếu DEFAULT** (`users`, `attendances`, `topics`, `points`, `schedules`, `documents`) đã được vá bởi migration `1785419260528`; xem `../../.claude/CLAUDE.md` § "Migration TypeORM". Bảng `migrations` của TypeORM không vẽ ở trên.

## Migration (12 file, không bao giờ sửa file đã chạy)

| # | Tên | Nội dung |
|---|---|---|
| 1 | `1785339168718-CatchUpAttendanceScheduleFkAndDocumentUuid` | `attendances.schedule` FK thật (SET NULL) + `documents.id` int → uuid |
| 2 | `1785340045100-AddClassesSchedulesExtensionsAndExams` | `classes`, `class_students`, cột mới của `schedules`, toàn bộ nhóm `exam*`, `exam_topics` |
| 3 | `1785340900000-FixUsersRoleDefault` | DEFAULT của `users.role` |
| 4 | `1785419260528-RestoreLegacyTableDefaults` | DEFAULT còn thiếu ở các bảng đời đầu |
| 5 | `1785500000000-AddUniqueAttendancePerScheduleAndCleanOrphanSubmissions` | UNIQUE điểm danh; dọn bản nộp mồ côi |
| 6 | `1789818500515-AddExamAttemptsAndPointExam` | `exams.max_attempts`, `exam_submissions.attempt_number` + UNIQUE, `exam_attempt_grants`, `points.exam_id` (+ backfill) |
| 7 | `1789823363209-CreateLearningStates` | `learning_states` |
| 8 | `1789900000000-AddDocumentFileStorage` | `documents`: `file_hash`/`public_id`/`resource_type` (chống trùng, xoá asset Cloudinary) |
| 9 | `1790410779435-CreateHskContentTables` | `words`, `lessons`, `lesson_assets` (nội dung HSK) |
| 10 | `1790500000000-AddWordsRadicals` | `words.radicals` (bộ thủ, ngoài schema gốc; `ADD COLUMN IF NOT EXISTS`) |
| 11 | `1790600000000-CreateLessonOpenings` | `lesson_openings` — tính năng "mở bài học cho lớp"; **kiểm bằng `synchronize` + `migration:run/revert/generate` (báo "No changes") trên Postgres tạm**, chưa từng chạy trên Neon |
| 12 | `1790700000000-AddHskVersionToLessonsAndWords` | `lessons.version`/`words.version` (DEFAULT '3.0' + CHECK), `UNIQUE(band, order)` → `UNIQUE(version, band, order)`; **kiểm up/down/up trên Postgres tạm**, chưa từng chạy trên Neon |
