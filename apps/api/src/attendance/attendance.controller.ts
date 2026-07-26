import {
  Controller,
  Get,
  Post,
  Body,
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
  @ApiOperation({ summary: 'Điểm danh buổi học' })
  @ApiResponse({ status: 201, description: 'Điểm danh thành công' })
  @ApiResponse({ status: 409, description: 'Đã điểm danh ngày này rồi' })
  checkIn(@CurrentUser() user: User, @Body() dto: CreateAttendanceDto) {
    return this.attendanceService.checkIn(user, dto);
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
