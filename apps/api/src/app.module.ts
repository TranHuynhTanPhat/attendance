import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { AttendanceModule } from './attendance/attendance.module';
import { PointsModule } from './points/points.module';
import { SchedulesModule } from './schedules/schedules.module';
import { DocumentsModule } from './documents/documents.module';
import { ClassesModule } from './classes/classes.module';
import { ExamsModule } from './exams/exams.module';
import { LearningModule } from './learning/learning.module';
import { LessonsModule } from './lessons/lessons.module';
import { ScheduleModule } from '@nestjs/schedule';
import { buildPostgresOptions } from './config/postgres-options';
import { DatabaseModule } from './database/database.module';

@Module({
  imports: [
    // Config
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Database
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...buildPostgresOptions((key) => config.get<string>(key)),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        migrations: [__dirname + '/migrations/*{.ts,.js}'],
        migrationsRun: true,
        logging: config.get<string>('NODE_ENV') === 'development',
        autoLoadEntities: true,
      }),
    }),

    // SQL thô qua driver HTTP của Neon (cần DATABASE_URL)
    DatabaseModule,

    ScheduleModule.forRoot(),

    // Feature Modules
    AuthModule,
    UsersModule,
    AttendanceModule,
    PointsModule,
    SchedulesModule,
    DocumentsModule,
    ClassesModule,
    ExamsModule,
    LearningModule,
    LessonsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
