import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseBoolPipe,
  ParseFilePipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { User, UserRole } from '../users/user.entity';
import { WordsQueryDto } from './dto/content-query.dto';
import { ImportCommitDto, ImportPlanDto } from './dto/import-bundle.dto';
import { LessonsAdminQueryDto } from './dto/lessons-admin-query.dto';
import { OpenLessonDto } from './dto/open-lesson.dto';
import { SetLessonStatusDto } from './dto/set-lesson-status.dto';
import { UploadLessonFileDto } from './dto/upload-lesson-file.dto';
import { LessonImportService, MAX_UPLOAD_BYTES } from './lesson-import.service';
import { LessonsService } from './lessons.service';

@ApiTags('Content')
@ApiBearerAuth()
@Controller('content')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class LessonsController {
  constructor(
    private readonly lessons: LessonsService,
    private readonly importer: LessonImportService,
  ) {}

  @Get('index')
  @ApiOperation({
    summary:
      'Mục lục bài học HSK đã đăng, gom theo band. Học sinh chỉ thấy bài đã được mở cho lớp mình thuộc',
  })
  index(@CurrentUser() user: User) {
    return this.lessons.index(user);
  }

  @Get('lessons/:id')
  @ApiOperation({
    summary:
      'Một bài học (đã ghép media + mp3). Admin thêm ?preview=true để xem bài nháp; ' +
      'học sinh còn phải thuộc lớp đã được mở bài này',
  })
  @ApiQuery({ name: 'preview', required: false, type: Boolean })
  lesson(
    @Param('id') id: string,
    @Query('preview', new DefaultValuePipe(false), ParseBoolPipe)
    preview: boolean,
    @CurrentUser() user: User,
  ) {
    return this.lessons.getLesson(
      id,
      user,
      preview && user.role === UserRole.ADMIN,
    );
  }

  @Get('words')
  @ApiOperation({ summary: 'Từ vựng theo danh sách id hoặc theo band' })
  words(@Query() query: WordsQueryDto) {
    return this.lessons.getWords(query);
  }

  @Get('admin/lessons')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: '[Admin] Danh sách bài (cả nháp), phân trang, lọc band/trạng thái',
  })
  adminList(@Query() query: LessonsAdminQueryDto) {
    return this.lessons.adminList(query);
  }

  @Patch('admin/lessons/:id/status')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Đăng / ẩn bài' })
  setStatus(@Param('id') id: string, @Body() dto: SetLessonStatusDto) {
    return this.lessons.setStatus(id, dto.status);
  }

  @Post('admin/lessons/:id/open')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[Admin] Mở một bài đã đăng cho một lớp — học sinh của lớp mới thấy bài. Mở lại lớp đã mở sẵn là no-op',
  })
  open(
    @Param('id') id: string,
    @Body() dto: OpenLessonDto,
    @CurrentUser() user: User,
  ) {
    return this.lessons.openForClass(id, dto.classId, user);
  }

  @Delete('admin/lessons/:id/open/:classId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Đóng (ẩn) một bài đã mở của một lớp' })
  close(
    @Param('id') id: string,
    @Param('classId', ParseUUIDPipe) classId: string,
  ) {
    return this.lessons.closeForClass(id, classId);
  }

  @Get('admin/lessons/:id/openings')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Các lớp đang thấy được một bài' })
  openings(@Param('id') id: string) {
    return this.lessons.listOpeningsForLesson(id);
  }

  @Get('admin/classes/:classId/lessons')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: '[Admin] Mọi bài đã đăng, kèm đã mở cho MỘT lớp cụ thể chưa',
  })
  classLessons(@Param('classId', ParseUUIDPipe) classId: string) {
    return this.lessons.listLessonsForClass(classId);
  }

  @Delete('admin/lessons/:id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[Admin] Xoá bài (bài đã đăng cần ?force=true)' })
  @ApiQuery({ name: 'force', required: false, type: Boolean })
  remove(
    @Param('id') id: string,
    @Query('force', new DefaultValuePipe(false), ParseBoolPipe) force: boolean,
  ) {
    return this.lessons.remove(id, force);
  }

  @Post('admin/import/plan')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: '[Admin] Import pha 1: phân tích gói một bài, không ghi gì',
  })
  plan(@Body() dto: ImportPlanDto) {
    return this.importer.plan(dto);
  }

  @Post('admin/import/files')
  @Roles(UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'lessonId', 'kind', 'folder', 'name'],
      properties: {
        file: { type: 'string', format: 'binary' },
        lessonId: { type: 'string' },
        kind: { type: 'string', enum: ['pptx', 'image', 'audio'] },
        folder: {
          type: 'string',
          description: 'Thư mục đích Cloudinary (lấy từ kết quả plan)',
        },
        name: {
          type: 'string',
          description: 'Tên đích (public_id không gồm thư mục)',
        },
      },
    },
  })
  @ApiOperation({
    summary:
      '[Admin] Import pha 2: tải MỘT file lên Cloudinary đúng thư mục/tên mà plan chỉ định (ghi đè nếu đã có)',
  })
  uploadFile(
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: MAX_UPLOAD_BYTES })],
      }),
    )
    file: Express.Multer.File,
    @Body() dto: UploadLessonFileDto,
  ) {
    return this.importer.uploadFile(
      file,
      dto.lessonId,
      dto.kind,
      dto.folder,
      dto.name,
    );
  }

  @Post('admin/import/commit')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[Admin] Import pha 3: ghi bài + từ + asset vào CSDL, điền media vào lesson',
  })
  commit(@Body() dto: ImportCommitDto, @CurrentUser() user: User) {
    return this.importer.commit(dto, user);
  }
}
