import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import {
  ValidationPipe,
  ClassSerializerInterceptor,
  Logger,
} from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Mặc định Express chỉ nhận JSON ≤ 100 kB — không đủ cho tiến độ học (PUT /learning/state, tối đa 1 MB) và import bài (lesson + từ + danh sách file).
  app.useBodyParser('json', { limit: '4mb' });

  // Global prefix
  app.setGlobalPrefix('api/v1');

  // CORS — CORS_ORIGIN là danh sách origin cách nhau bởi dấu phẩy; để trống thì giữ hành vi cũ (mở '*')
  const corsOrigin = process.env.CORS_ORIGIN;
  if (!corsOrigin && process.env.NODE_ENV === 'production') {
    new Logger('Bootstrap').warn(
      "CORS_ORIGIN chưa được đặt: API đang mở CORS cho MỌI origin ('*'). Nên đặt danh sách origin của frontend.",
    );
  }
  app.enableCors({
    origin: corsOrigin
      ? corsOrigin.split(',').map((origin) => origin.trim())
      : '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // Global Pipes — validate all incoming DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Global Interceptors — hide @Exclude() fields (e.g. password)
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));

  // Swagger
  const config = new DocumentBuilder()
    .setTitle('Attendance API')
    .setDescription(
      'API Backend cho ứng dụng điểm danh: Đăng nhập, Điểm danh, Số điểm theo topic, Lịch học, Tài liệu',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('Auth', 'Xác thực và phân quyền')
    .addTag('Users', 'Người dùng')
    .addTag('Attendance', 'Điểm danh')
    .addTag('Points', 'Điểm số theo topic')
    .addTag('Schedules', 'Lịch học')
    .addTag('Classes', 'Lớp học và học sinh của lớp')
    .addTag(
      'Exams',
      'Đề kiểm tra: nhiều lượt làm bài, chấm điểm, nhập câu hỏi hàng loạt',
    )
    .addTag('Documents', 'Tài liệu học tập')
    .addTag('Learning', 'Đồng bộ tiến độ học tiếng Trung giữa các thiết bị')
    .addTag(
      'Content',
      'Bài học/từ vựng HSK (CSDL + Cloudinary) và import từ thư mục soạn',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
    customCssUrl:
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui.min.css',
    customJs: [
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-bundle.js',
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-standalone-preset.js',
    ],
  });

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`🚀 Server đang chạy tại: http://localhost:${port}`);
  console.log(`📚 Swagger UI: http://localhost:${port}/api/docs`);
}
void bootstrap();
