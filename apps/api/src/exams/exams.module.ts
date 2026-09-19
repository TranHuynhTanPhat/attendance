import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Exam } from './exam.entity';
import { ExamQuestion } from './exam-question.entity';
import { ExamQuestionOption } from './exam-question-option.entity';
import { ExamSubmission } from './exam-submission.entity';
import { ExamAnswer } from './exam-answer.entity';
import { ExamAttemptGrant } from './exam-attempt-grant.entity';
import { User } from '../users/user.entity';
import { Topic } from '../points/topic.entity';
import { Point } from '../points/point.entity';
import { ExamsService } from './exams.service';
import { ExamsController } from './exams.controller';
import { ClassesModule } from '../classes/classes.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Exam,
      ExamQuestion,
      ExamQuestionOption,
      ExamSubmission,
      ExamAnswer,
      ExamAttemptGrant,
      User,
      Topic,
      Point,
    ]),
    ClassesModule,
  ],
  controllers: [ExamsController],
  providers: [ExamsService],
  exports: [ExamsService],
})
export class ExamsModule {}
