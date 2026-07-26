/** Khớp với UpdateUserDto của attendance-api (đã bỏ field `role` sau khi vá lỗ hổng bảo mật). */
export interface ChangePasswordRequest {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
}
