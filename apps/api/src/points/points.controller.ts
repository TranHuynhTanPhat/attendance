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
import { PointsService } from './points.service';
import { CreatePointDto } from './dto/create-point.dto';
import { UpdatePointDto } from './dto/update-point.dto';
import { CreateTopicDto } from './dto/create-topic.dto';
import { UpdateTopicDto } from './dto/update-topic.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User, UserRole } from '../users/user.entity';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { PointsQueryDto } from './dto/points-query.dto';

@ApiTags('Points')
@ApiBearerAuth()
@Controller('points')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class PointsController {
  constructor(private readonly pointsService: PointsService) {}

  // ─── Topics ───────────────────────────────────────────────────────────────

  @Get('topics')
  @ApiOperation({ summary: 'Danh sách topics (phân trang, tìm theo tên)' })
  findAllTopics(@Query() query: PaginationQueryDto) {
    return this.pointsService.findAllTopics(query);
  }

  @Post('topics')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Tạo topic mới' })
  @ApiResponse({ status: 201, description: 'Tạo topic thành công' })
  @ApiResponse({ status: 409, description: 'Tên topic đã tồn tại' })
  createTopic(@Body() dto: CreateTopicDto) {
    return this.pointsService.createTopic(dto);
  }

  @Put('topics/:id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Cập nhật topic' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy topic' })
  @ApiResponse({ status: 409, description: 'Tên topic đã tồn tại' })
  updateTopic(@Param('id') id: string, @Body() dto: UpdateTopicDto) {
    return this.pointsService.updateTopic(id, dto);
  }

  @Delete('topics/:id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Xóa topic' })
  @ApiQuery({
    name: 'force',
    required: false,
    description:
      'true = xóa luôn buổi học/điểm số gắn với topic. Không có thì trả 409 kèm số lượng dữ liệu sẽ mất',
  })
  @ApiResponse({ status: 200, description: 'Xóa thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy topic' })
  @ApiResponse({ status: 409, description: 'Topic còn dữ liệu liên quan' })
  removeTopic(
    @Param('id') id: string,
    @Query('force', new DefaultValuePipe(false), ParseBoolPipe) force: boolean,
  ) {
    return this.pointsService.removeTopic(id, force);
  }

  // ─── Points ───────────────────────────────────────────────────────────────

  @Get()
  @ApiOperation({ summary: 'Điểm của bản thân theo từng topic' })
  getMyPoints(@CurrentUser() user: User) {
    return this.pointsService.getMyPointsByTopic(user.id);
  }

  @Get('all')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[Admin] Xem điểm của mọi user (phân trang, tìm theo tên/email/topic, lọc theo lớp)',
  })
  findAll(@Query() query: PointsQueryDto) {
    return this.pointsService.findAll(query);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Thêm điểm cho user' })
  @ApiResponse({ status: 201, description: 'Thêm điểm thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy topic' })
  addPoint(@Body() dto: CreatePointDto) {
    return this.pointsService.addPoint(dto);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Cập nhật điểm số' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy điểm số' })
  updatePoint(@Param('id') id: string, @Body() dto: UpdatePointDto) {
    return this.pointsService.updatePoint(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Xóa điểm số' })
  @ApiResponse({ status: 200, description: 'Xóa thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy điểm số' })
  removePoint(@Param('id') id: string) {
    return this.pointsService.removePoint(id);
  }
}
