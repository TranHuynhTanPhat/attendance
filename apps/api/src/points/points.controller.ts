import {
  Controller,
  Get,
  Post,
  Body,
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
import { PointsService } from './points.service';
import { CreatePointDto } from './dto/create-point.dto';
import { CreateTopicDto } from './dto/create-topic.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User, UserRole } from '../users/user.entity';

@ApiTags('Points')
@ApiBearerAuth()
@Controller('points')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class PointsController {
  constructor(private readonly pointsService: PointsService) {}

  // ─── Topics ───────────────────────────────────────────────────────────────

  @Get('topics')
  @ApiOperation({ summary: 'Danh sách tất cả topics' })
  findAllTopics() {
    return this.pointsService.findAllTopics();
  }

  @Post('topics')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Tạo topic mới' })
  @ApiResponse({ status: 201, description: 'Tạo topic thành công' })
  @ApiResponse({ status: 409, description: 'Tên topic đã tồn tại' })
  createTopic(@Body() dto: CreateTopicDto) {
    return this.pointsService.createTopic(dto);
  }

  // ─── Points ───────────────────────────────────────────────────────────────

  @Get()
  @ApiOperation({ summary: 'Điểm của bản thân theo từng topic' })
  getMyPoints(@CurrentUser() user: User) {
    return this.pointsService.getMyPointsByTopic(user.id);
  }

  @Get('all')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Xem tất cả điểm của mọi user' })
  findAll() {
    return this.pointsService.findAll();
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Thêm điểm cho user' })
  @ApiResponse({ status: 201, description: 'Thêm điểm thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy topic' })
  addPoint(@Body() dto: CreatePointDto) {
    return this.pointsService.addPoint(dto);
  }
}
