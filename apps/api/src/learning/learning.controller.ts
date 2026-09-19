import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  Get,
  Put,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/user.entity';
import { PutLearningStateDto } from './dto/put-learning-state.dto';
import { LearningService } from './learning.service';

/** Mỗi người dùng chỉ đọc/ghi tiến độ CỦA CHÍNH MÌNH (không có endpoint cho admin xem). */
@ApiTags('Learning')
@ApiBearerAuth()
@Controller('learning')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class LearningController {
  constructor(private readonly learningService: LearningService) {}

  @Get('state')
  @ApiOperation({
    summary:
      'Tiến độ học tiếng Trung đã đồng bộ của tôi (data = null nếu chưa có)',
  })
  get(@CurrentUser() user: User) {
    return this.learningService.get(user.id);
  }

  @Put('state')
  @ApiOperation({
    summary:
      'Ghi tiến độ học (compare-and-swap theo baseVersion; lệch phiên bản → 409 kèm bản hiện tại)',
  })
  @ApiResponse({ status: 200, description: 'Đã ghi — trả version mới' })
  @ApiResponse({ status: 400, description: 'Dữ liệu không đúng định dạng' })
  @ApiResponse({
    status: 409,
    description: 'Phiên bản đã đổi — body có `current` để gộp rồi thử lại',
  })
  @ApiResponse({ status: 413, description: 'Dữ liệu quá lớn (> 1 MB)' })
  put(@CurrentUser() user: User, @Body() dto: PutLearningStateDto) {
    return this.learningService.put(user.id, dto.baseVersion, dto.data);
  }
}
