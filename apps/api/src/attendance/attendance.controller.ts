import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
  ClassSerializerInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AttendanceService } from './attendance.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { ManualAttendanceDto } from './dto/manual-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User, UserRole } from '../users/user.entity';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Post('check-in')
  @ApiOperation({
    summary:
      'Điểm danh buổi học (chỉ áp dụng lớp online — server tự tính present/late theo giờ)',
  })
  @ApiResponse({ status: 201, description: 'Điểm danh thành công' })
  @ApiResponse({
    status: 400,
    description: 'Trễ chưa nhập lý do, hoặc buổi học đã kết thúc',
  })
  @ApiResponse({
    status: 403,
    description: 'Buổi học offline không hỗ trợ tự điểm danh',
  })
  @ApiResponse({ status: 409, description: 'Đã điểm danh buổi này rồi' })
  checkIn(@CurrentUser() user: User, @Body() dto: CreateAttendanceDto) {
    return this.attendanceService.checkIn(user, dto);
  }

  @Post('manual')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: '[Admin] Điểm danh tay cho 1 học sinh (dùng cho lớp offline)',
  })
  @ApiResponse({ status: 201, description: 'Điểm danh thành công' })
  @ApiResponse({
    status: 409,
    description: 'Học sinh đã có bản ghi điểm danh cho buổi này',
  })
  createManual(@Body() dto: ManualAttendanceDto) {
    return this.attendanceService.createManual(dto);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: '[Admin] Sửa trạng thái/lý do của 1 bản ghi điểm danh',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bản ghi điểm danh' })
  update(@Param('id') id: string, @Body() dto: UpdateAttendanceDto) {
    return this.attendanceService.update(id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Lịch sử điểm danh của bản thân' })
  getMyAttendance(@CurrentUser() user: User) {
    return this.attendanceService.findMyAttendance(user);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Thống kê điểm danh của bản thân' })
  getMyStats(@CurrentUser() user: User) {
    return this.attendanceService.getStats(user);
  }

  @Get('all')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Xem tất cả điểm danh' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.attendanceService.findAll(query);
  }
}
