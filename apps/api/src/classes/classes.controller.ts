import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  DefaultValuePipe,
  ParseBoolPipe,
  UseGuards,
  ClassSerializerInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { ClassesService } from './classes.service';
import { CreateClassDto } from './dto/create-class.dto';
import { UpdateClassDto } from './dto/update-class.dto';
import { ManageStudentsDto } from './dto/manage-students.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User, UserRole } from '../users/user.entity';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';

@ApiTags('Classes')
@ApiBearerAuth()
@Controller('classes')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách lớp học (user: lớp mình thuộc; admin: tất cả)',
  })
  findAll(@Query() query: PaginationQueryDto, @CurrentUser() user: User) {
    return this.classesService.findAll(query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết một lớp học' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lớp học' })
  findOne(@Param('id') id: string) {
    return this.classesService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Tạo lớp học mới' })
  @ApiResponse({ status: 201, description: 'Tạo lớp học thành công' })
  @ApiResponse({ status: 409, description: 'Tên lớp đã tồn tại' })
  create(@Body() dto: CreateClassDto) {
    return this.classesService.create(dto);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Cập nhật lớp học' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lớp học' })
  update(@Param('id') id: string, @Body() dto: UpdateClassDto) {
    return this.classesService.update(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Xóa lớp học' })
  @ApiQuery({
    name: 'force',
    required: false,
    description:
      'true = xóa luôn buổi học/đề kiểm tra/bài nộp của lớp. Không có thì trả 409 kèm số lượng dữ liệu sẽ mất',
  })
  @ApiResponse({ status: 200, description: 'Xóa thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lớp học' })
  @ApiResponse({ status: 409, description: 'Lớp còn dữ liệu liên quan' })
  remove(
    @Param('id') id: string,
    @Query('force', new DefaultValuePipe(false), ParseBoolPipe) force: boolean,
  ) {
    return this.classesService.remove(id, force);
  }

  @Post(':id/students')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Thêm học sinh vào lớp' })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy lớp học hoặc học sinh',
  })
  addStudents(@Param('id') id: string, @Body() dto: ManageStudentsDto) {
    return this.classesService.addStudents(id, dto.userIds);
  }

  @Delete(':id/students/:userId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Gỡ học sinh khỏi lớp' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lớp học' })
  removeStudent(@Param('id') id: string, @Param('userId') userId: string) {
    return this.classesService.removeStudent(id, userId);
  }
}
