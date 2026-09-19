import { User } from '../user.model';

/** Khớp với CreateStudentDto của attendance-api — KHÔNG có mật khẩu/vai trò (server tự sinh mật khẩu). */
export interface CreateStudentRequest {
  fullName: string;
  email: string;
  phone?: string;
}

/** Kết quả POST /users. `temporaryPassword` chỉ được trả về MỘT lần duy nhất. */
export interface CreateStudentResult {
  user: User;
  temporaryPassword: string;
}
