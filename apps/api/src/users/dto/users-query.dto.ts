import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { UserRole } from '../user.entity';

export class UsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: UserRole,
    description: 'Chỉ lấy người dùng có vai trò này',
  })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}
