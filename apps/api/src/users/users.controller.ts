import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
  ClassSerializerInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from './user.entity';
import { CreateStudentDto } from './dto/create-student.dto';
import { UsersQueryDto } from './dto/users-query.dto';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[Admin] Danh sách người dùng (phân trang, tìm theo tên/email, lọc vai trò)',
  })
  findAll(@Query() query: UsersQueryDto) {
    return this.usersService.findAll(query);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[Admin] Tạo tài khoản học sinh — mật khẩu tạm được trả về MỘT lần duy nhất',
  })
  @ApiResponse({
    status: 201,
    description: 'Trả về { user, temporaryPassword }',
  })
  @ApiResponse({ status: 409, description: 'Email hoặc số điện thoại đã dùng' })
  createStudent(@Body() dto: CreateStudentDto) {
    return this.usersService.createStudent(dto);
  }
}
