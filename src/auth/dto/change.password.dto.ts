import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from 'src/users/user.entity';

export class ChangePasswordDto {
  @ApiProperty({ example: '1' })
  @IsString()
  id!: string;

  @ApiProperty({ example: 'Nguyen Van A' })
  @IsString()
  fullName?: string;

  @ApiProperty({ example: 'student@example.com' })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email?: string;

  @ApiPropertyOptional({ example: '0123456789' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ example: 'password123', minLength: 6 })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu phải có ít nhất 6 ký tự' })
  password?: string;

  @ApiProperty({ example: 'admin' })
  @IsString()
  role?: UserRole;
}
