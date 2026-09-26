import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Class } from '../classes/class.entity';
import { ClassesModule } from '../classes/classes.module';
import { CloudinaryModule } from '../cloudinary/cloudinary.module';
import { LessonImportService } from './lesson-import.service';
import { LessonAsset } from './lesson-asset.entity';
import { LessonOpening } from './lesson-opening.entity';
import { Lesson } from './lesson.entity';
import { LessonsController } from './lessons.controller';
import { LessonsService } from './lessons.service';
import { Word } from './word.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Lesson, Word, LessonAsset, LessonOpening, Class]),
    CloudinaryModule,
    ClassesModule,
  ],
  controllers: [LessonsController],
  providers: [LessonsService, LessonImportService],
  exports: [LessonsService],
})
export class LessonsModule {}
