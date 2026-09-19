import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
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
  ApiQuery,
} from '@nestjs/swagger';
import { ExamsService } from './exams.service';
import { CreateExamDto } from './dto/create-exam.dto';
import { UpdateExamDto } from './dto/update-exam.dto';
import { CreateExamQuestionDto } from './dto/create-exam-question.dto';
import { ExamsQueryDto } from './dto/exams-query.dto';
import { ImportQuestionsDto } from './dto/import-questions.dto';
import { SubmitExamDto } from './dto/submit-exam.dto';
import { GradeExamDto } from './dto/grade-exam.dto';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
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
    summary:
      'Danh sách đề kiểm tra, có phân trang (học sinh: lớp mình thuộc + trạng thái lượt làm; admin: tất cả)',
  })
  findAll(@Query() query: ExamsQueryDto, @CurrentUser() user: User) {
    return this.examsService.findAll(query, user);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Xem chi tiết đề kiểm tra (học sinh không thấy đáp án đúng)',
  })
  @ApiResponse({ status: 403, description: 'Học sinh không thuộc lớp của đề' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy đề kiểm tra' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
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
  @ApiResponse({
    status: 409,
    description: 'Không thể đổi lớp của đề đã có bài nộp',
  })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExamDto) {
    return this.examsService.update(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Xóa đề kiểm tra' })
  @ApiResponse({ status: 200, description: 'Xóa thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy đề kiểm tra' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.examsService.remove(id);
  }

  @Post(':id/questions')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Thêm câu hỏi vào đề kiểm tra' })
  @ApiResponse({ status: 201, description: 'Thêm câu hỏi thành công' })
  @ApiResponse({
    status: 400,
    description: 'Câu trắc nghiệm phải có đúng 1 đáp án đúng',
  })
  addQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateExamQuestionDto,
  ) {
    return this.examsService.addQuestion(id, dto);
  }

  @Post(':id/questions/bulk')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[Admin] Thêm nhiều câu hỏi cùng lúc (nhập từ file) — tất cả-hoặc-không',
  })
  @ApiResponse({ status: 201, description: 'Đã thêm toàn bộ câu hỏi' })
  @ApiResponse({
    status: 400,
    description: 'Có câu không hợp lệ — `errors[].index` chỉ ra câu nào',
  })
  addQuestionsBulk(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ImportQuestionsDto,
  ) {
    return this.examsService.addQuestionsBulk(id, dto);
  }

  @Post(':id/submit')
  @ApiOperation({
    summary: 'Nộp bài làm — trắc nghiệm chấm ngay, tự luận chờ admin chấm',
  })
  @ApiResponse({ status: 201, description: 'Nộp bài thành công' })
  @ApiResponse({
    status: 403,
    description: 'Không thuộc lớp, hoặc ngoài thời gian mở đề',
  })
  @ApiResponse({ status: 409, description: 'Đã hết lượt làm bài' })
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitExamDto,
    @CurrentUser() user: User,
  ) {
    return this.examsService.submit(id, user, dto);
  }

  @Post(':id/students/:studentId/reopen')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[Admin] Mở lại đề: cấp thêm 1 lượt cho học sinh (không xoá lịch sử, bỏ qua giới hạn thời gian)',
  })
  @ApiResponse({ status: 201, description: 'Đã cấp thêm 1 lượt' })
  @ApiResponse({ status: 400, description: 'Học sinh không thuộc lớp của đề' })
  reopen(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.examsService.reopen(id, studentId);
  }

  @Get(':id/attempts')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[Admin] Lượt làm bài của từng học sinh trong lớp (đã dùng/tối đa/điểm cao nhất)',
  })
  findAttempts(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.examsService.findAttempts(id, query);
  }

  @Get(':id/submissions')
  @Roles(UserRole.ADMIN)
  @ApiQuery({ name: 'status', required: false, example: 'grading' })
  @ApiOperation({ summary: '[Admin] Danh sách bài nộp đang chờ chấm tự luận' })
  findSubmissionsForGrading(@Param('id', ParseUUIDPipe) id: string) {
    return this.examsService.findSubmissionsForGrading(id);
  }

  @Get(':id/submissions/:submissionId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: '[Admin] Chi tiết 1 bài nộp kèm từng câu trả lời để chấm',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bài nộp' })
  findSubmissionDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
  ) {
    return this.examsService.findSubmissionDetail(id, submissionId);
  }

  @Put(':id/submissions/:submissionId/grade')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[Admin] Chấm điểm các câu tự luận của 1 bài nộp (chấm lại được; bảng điểm lấy lượt cao nhất)',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bài nộp' })
  grade(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @Body() dto: GradeExamDto,
    @CurrentUser() user: User,
  ) {
    return this.examsService.grade(id, submissionId, user, dto);
  }
}
