import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Attendance } from './attendance.entity';
import { AttendanceService } from './attendance.service';
import { AttendanceController } from './attendance.controller';
import { AttendanceSweepService } from './attendance-sweep.service';
import { Schedule } from '../schedules/schedule.entity';
import { User } from '../users/user.entity';
import { ClassesModule } from '../classes/classes.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Attendance, Schedule, User]),
    ClassesModule,
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceSweepService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
