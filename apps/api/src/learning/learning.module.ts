import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LearningController } from './learning.controller';
import { LearningService } from './learning.service';
import { LearningState } from './learning-state.entity';

@Module({
  imports: [TypeOrmModule.forFeature([LearningState])],
  controllers: [LearningController],
  providers: [LearningService],
})
export class LearningModule {}
