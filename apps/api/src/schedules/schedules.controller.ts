import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { SchedulesService } from './schedules.service';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User, UserRole } from '../users/user.entity';
import { SchedulesQueryDto } from './dto/schedules-query.dto';

@ApiTags('Schedules')
@ApiBearerAuth()
@Controller('schedules')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchedulesController {
  constructor(private readonly schedulesService: SchedulesService) {}

  @Get()
  @ApiOperation({
    summary: 'Xem danh sách lịch học (user: lớp mình thuộc; admin: tất cả)',
  })
  findAll(@Query() query: SchedulesQueryDto, @CurrentUser() user: User) {
    return this.schedulesService.findAll(query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết một buổi học' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lịch học' })
  findOne(@Param('id') id: string) {
    return this.schedulesService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Tạo lịch học mới' })
  @ApiResponse({ status: 201, description: 'Tạo lịch học thành công' })
  create(@Body() dto: CreateScheduleDto) {
    return this.schedulesService.create(dto);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Cập nhật lịch học' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lịch học' })
  update(@Param('id') id: string, @Body() dto: UpdateScheduleDto) {
    return this.schedulesService.update(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Xóa lịch học' })
  @ApiResponse({ status: 200, description: 'Xóa thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lịch học' })
  remove(@Param('id') id: string) {
    return this.schedulesService.remove(id);
  }

  @Get(':id/roster')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: '[Admin] Danh sách học sinh của buổi học kèm trạng thái điểm danh',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lịch học' })
  getRoster(@Param('id') id: string) {
    return this.schedulesService.getRoster(id);
  }
}
