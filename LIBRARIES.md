# Giải thích các thư viện trong dự án Attendance API

Dự án này được xây dựng dựa trên framework **NestJS** kết hợp với nhiều thư viện mạnh mẽ để xử lý backend, database, xác thực và xác thực dữ liệu. Dưới đây là giải thích chi tiết về vai trò và cách thức hoạt động của từng thư viện.

---

## 1. Core Framework (NestJS)

NestJS là một framework Node.js dùng để xây dựng các ứng dụng server-side hiệu quả, có thể mở rộng. Nó sử dụng TypeScript và áp dụng kiến trúc tương tự như Angular (Modules, Controllers, Services).

- **`@nestjs/common` & `@nestjs/core`**: Chứa các thành phần cốt lõi của NestJS. Cung cấp các decorator (vd: `@Controller()`, `@Get()`, `@Injectable()`), cơ chế Dependency Injection (DI) và các vòng đời (lifecycle hooks) của ứng dụng.
- **`@nestjs/platform-express`**: NestJS mặc định sử dụng Express.js ở bên dưới. Thư viện này làm cầu nối giúp NestJS giao tiếp với Express để quản lý HTTP requests/responses.

**Cách hoạt động**: Khi bạn chạy ứng dụng (file `main.ts`), NestFactory tạo ra một instance của Express, sau đó đọc các thư mục Modules, Controllers, Providers và khởi tạo các class này thông qua Dependency Injection. Mọi request đi vào sẽ được Express nhận và chuyển tiếp (route) đến các hàm trong Controller tương ứng dựa trên cấu hình decorator.

---

## 2. Quản lý Database & ORM

Bạn sử dụng **PostgreSQL** kết hợp với **TypeORM** để quản lý cơ sở dữ liệu.

- **`pg`**: Là driver kết nối giữa Node.js và PostgreSQL. TypeORM cần thư viện này để thực thi các câu lệnh SQL thực tế xuống database.
- **`typeorm`**: Là một ORM (Object-Relational Mapper) rất phổ biến trong thế giới TypeScript. TypeORM giúp bạn thao tác với database thông qua các Object (Entity) và Method (như `save()`, `find()`) thay vì phải viết câu lệnh SQL thuần tủy.
- **`@nestjs/typeorm`**: Module tích hợp TypeORM vào môi trường NestJS một cách trơn tru.

**Cách hoạt động**:
1. Trong file `database.config.ts`, bạn khai báo thông tin kết nối DB. NestJS sẽ dùng cấu hình này để tạo connection pool thông qua TypeORM.
2. Các bảng DB được định nghĩa qua các file Entity (`.entity.ts`). Nhờ `synchronize: true` (trong dev), TypeORM sẽ tự động dịch các class Entity thành các câu lệnh `CREATE TABLE` trong PostgreSQL.
3. Trong các Service (như `users.service.ts`), bạn tiêm (inject) `Repository<Entity>` để thực hiện CRUD một cách dễ dàng.

---

## 3. Xác thực người dùng (Authentication)

Dự án sử dụng cơ chế bảo mật **JWT** (JSON Web Token) thông qua Passport.js.

- **`passport`**: Thư viện framework xác thực nổi tiếng nhất cho Node.js. Nó tạo ra bộ khung thống nhất cho nhiều chiến lược xác thực (Log in bằng email, Google, Facebook...).
- **`passport-jwt`**: Một chiến lược (strategy) của Passport giải quyết việc trích xuất và giải mã JWT token từ HTTP headers.
- **`@nestjs/passport`**: Giúp Passport tích hợp mượt mà vào NestJS (cung cấp `@AuthGuard()`).
- **`@nestjs/jwt`**: Module gốc của NestJS dùng để tạo (sign) và giải mã (verify) các chuỗi JWT token.

**Cách hoạt động (Workflow Login)**:
1. User gửi email/password gọi API login.
2. Hệ thống kiểm tra. Nếu đúng, `AuthService` sẽ dùng `@nestjs/jwt` để "ký" một JWT Token mang thông tin cơ bản của user (vd: id, role). Token này được trả về cho Client.
3. Những lần request sau, Client gửi token lên trong thẻ Header `Authorization: Bearer <token>`.
4. Các route bị chặn bởi `@UseGuards(JwtAuthGuard)` sẽ bắt đầu chạy `JwtStrategy` (dùng `passport-jwt`). Strategy này trích xuất token, kiểm tra chữ ký token, nếu chữ ký hợp lệ thì lấy thông tin User bên trong gán vào object `request.user` và cho phép API đi tiếp.

---

## 4. Bảo mật & Mã hóa mật khẩu

- **`bcrypt`**: Thư viện dùng để tính toán mã hóa (hash) mật khẩu. Tuyệt đối không lưu mật khẩu người dùng dưới dạng văn bản (plain text).

**Cách hoạt động**:
- Khi **Đăng ký** (Register): `bcrypt` sẽ trộn mật khẩu với một đoạn chuỗi ngẫu nhiên (salt) rồi băm nhuyễn để cho ra một chuỗi hash khó thể nào dịch ngược hay giả mạo. Chuỗi này mới được lưu vào database.
- Khi **Đăng nhập** (Login): Người dùng nhập password, `bcrypt.compare()` lấy password đó băm lại cùng thuật toán xem có khớp với chuỗi chữ ký lưu trong database hay không.

---

## 5. Xác thực dữ liệu đầu vào (Validation / Transformation)

Khi Client gửi dữ liệu lên server (vd: body JSON lúc register), ta cần đảm bảo dữ liệu đó đúng định dạng, hợp lệ.

- **`class-validator`**: Thư viện cung cấp các Decorator (như `@IsString()`, `@IsEmail()`, `@IsNotEmpty()`) sử dụng trực tiếp trên DTO class để kiểm tra tính hợp lệ của dữ liệu đầu vào.
- **`class-transformer`**: Chuyển đổi dữ liệu thô dạng JSON nhận được từ request HTTP rỗng thành các instance thực sự của class DTO. Thư viện này cũng đóng vai trò biến đổi dữ liệu đầu ra (vd: sử dụng `@Exclude()` để ẩn trường `password` khi trả kết quả Response thông tin user ra ngoài API).

**Cách hoạt động**:
Trong `main.ts`, dự án đã bật `ValidationPipe` toàn diện:
```typescript
app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
// Và ClassSerializerInterceptor để loại bỏ các trường password bị @Exclude
app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
```
Khi request chứa dữ liệu payload chạy vào bất kỳ API nào có khái báo params DTO:
1. `class-transformer` chuyển JSON payload thành một object của class DTO tương ứng.
2. `class-validator` chạy kiểm tra các luật. Nếu sai quy tắc (vd: sai cấu trúc email, rỗng tên...), NestJS tự động chặn request và trả ngay lỗi `400 Bad Request` về cho client kèm thông báo chi tiết. Nó cũng lọc bỏ đi các trường "dư thừa" nằm ngoài DTO (`whitelist: true`).

---

## 6. Môi trường và API Documentation

- **`@nestjs/config`**: Dùng để đọc và tích hợp các biến môi trường từ file `.env` vào hệ thống (như thông tin DB, `JWT_SECRET`). Điều này giúp bạn dễ dàng thay đổi cấu hình giữa các môi trường Dev/Prod mà không cần sửa code.
- **`@nestjs/swagger`**: Tích hợp chuẩn **OpenAPI (Swagger)**. Bằng cách dùng các decorators (`@ApiProperty()`, `@ApiTags()`, `@ApiOperation()`), thư viện tự động quét qua các Controller, tham số, DTO và sinh ra một giao diện UI sinh động ở mục `/api/docs`. Swagger giúp Frontend thấy rõ cấu trúc API, dễ dàng kiểm thử ngay trên giao diện web mà không cần tool như Postman.

---

## Tóm tắt hành trình vòng đời của 1 Request

Ví dụ request tới api: `POST /api/v1/schedules`

1. **Client** gửi request HTTP mang theo body JSON (chi tiết lịch học) và Header mang `Authorization: Bearer <token>`.
2. **NestJS** nhận request và chuyển luồng (route).
3. Đụng **Guard (`JwtAuthGuard` & `RolesGuard`)**: `passport-jwt` trích xuất Token trích xuất id user, xem quyền user có phải là `Admin` không.
4. Đụng **Pipe (`ValidationPipe`)**: `class-validator` duyệt qua JSON gửi lên xem có đầy đủ `title`, `sessionDate` hợp lệ không. Nếu lỗi, dội lại báo 400.
5. Lọt đến **Controller (`SchedulesController`)**: Nơi điều hướng, đón payload hợp lệ rồi giao việc cho Service xử lý.
6. Sang đến **Service (`SchedulesService`)**: Nơi chứa Business Logic, gọi Repository.
7. Qua **Repository (TypeORM + pg)**: Biến lệnh `this.repository.save(dto)` thành chuỗi truy vấn thực tế đút vào PostgreSQL.
8. Trở ngược về, nhấp qua **Interceptor (`ClassSerializerInterceptor`)** làm sạch dữ liệu đầu ra.
9. Dữ liệu response trở về theo HTTP response tới **Client**. Hoàn tất request!
