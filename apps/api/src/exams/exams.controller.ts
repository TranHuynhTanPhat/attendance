import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  ClassSerializerInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { ExamsService } from './exams.service';
import { CreateExamDto } from './dto/create-exam.dto';
import { CreateExamQuestionDto } from './dto/create-exam-question.dto';
import { SubmitExamDto } from './dto/submit-exam.dto';
import { GradeExamDto } from './dto/grade-exam.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User, UserRole } from '../users/user.entity';

@ApiTags('Exams')
@ApiBearerAuth()
@Controller('exams')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class ExamsController {
  constructor(private readonly examsService: ExamsService) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách đề kiểm tra (user: lớp mình thuộc; admin: tất cả)',
  })
  findAll(@CurrentUser() user: User) {
    return this.examsService.findAll(user);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Xem chi tiết đề kiểm tra (học sinh không thấy đáp án đúng)',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy đề kiểm tra' })
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.examsService.findOne(id, user);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Tạo đề kiểm tra mới' })
  @ApiResponse({ status: 201, description: 'Tạo đề kiểm tra thành công' })
  create(@Body() dto: CreateExamDto, @CurrentUser() user: User) {
    return this.examsService.create(dto, user);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Cập nhật đề kiểm tra' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy đề kiểm tra' })
  update(@Param('id') id: string, @Body() dto: Partial<CreateExamDto>) {
    return this.examsService.update(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Xóa đề kiểm tra' })
  @ApiResponse({ status: 200, description: 'Xóa thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy đề kiểm tra' })
  remove(@Param('id') id: string) {
    return this.examsService.remove(id);
  }

  @Post(':id/questions')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Thêm câu hỏi vào đề kiểm tra' })
  @ApiResponse({ status: 201, description: 'Thêm câu hỏi thành công' })
  @ApiResponse({
    status: 400,
    description: 'Câu trắc nghiệm phải có ít nhất 1 đáp án đúng',
  })
  addQuestion(@Param('id') id: string, @Body() dto: CreateExamQuestionDto) {
    return this.examsService.addQuestion(id, dto);
  }

  @Post(':id/submit')
  @ApiOperation({
    summary: 'Nộp bài làm — trắc nghiệm chấm ngay, tự luận chờ admin chấm',
  })
  @ApiResponse({ status: 201, description: 'Nộp bài thành công' })
  @ApiResponse({ status: 409, description: 'Đã nộp bài này rồi' })
  submit(
    @Param('id') id: string,
    @Body() dto: SubmitExamDto,
    @CurrentUser() user: User,
  ) {
    return this.examsService.submit(id, user, dto);
  }

  @Get(':id/submissions')
  @Roles(UserRole.ADMIN)
  @ApiQuery({ name: 'status', required: false, example: 'grading' })
  @ApiOperation({ summary: '[Admin] Danh sách bài nộp đang chờ chấm tự luận' })
  findSubmissionsForGrading(@Param('id') id: string) {
    return this.examsService.findSubmissionsForGrading(id);
  }

  @Get(':id/submissions/:submissionId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: '[Admin] Chi tiết 1 bài nộp kèm từng câu trả lời để chấm',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bài nộp' })
  findSubmissionDetail(
    @Param('id') id: string,
    @Param('submissionId') submissionId: string,
  ) {
    return this.examsService.findSubmissionDetail(id, submissionId);
  }

  @Put(':id/submissions/:submissionId/grade')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Chấm điểm các câu tự luận của 1 bài nộp' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bài nộp' })
  grade(
    @Param('id') id: string,
    @Param('submissionId') submissionId: string,
    @Body() dto: GradeExamDto,
    @CurrentUser() user: User,
  ) {
    return this.examsService.grade(id, submissionId, user, dto);
  }
}
