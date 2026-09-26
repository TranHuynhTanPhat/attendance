import type {
  AttendanceRequest,
  ChangePasswordRequest,
  CreateClassRequest,
  CreateDocumentRequest,
  CreateExamQuestionRequest,
  CreateExamRequest,
  CreatePointRequest,
  CreateScheduleRequest,
  CreateStudentRequest,
  CreateTopicRequest,
  ForgotPasswordRequest,
  GradeExamRequest,
  ImportCommitRequest,
  ImportPlanRequest,
  ImportQuestionsRequest,
  LoginRequest,
  ManageClassStudentsRequest,
  ManualAttendanceRequest,
  OpenLessonRequest,
  RegisterRequest,
  ResetPasswordRequest,
  Serialized,
  SubmitExamRequest,
  UpdateAttendanceRequest,
  Attendance as WireAttendance,
  Class as WireClass,
  Document as WireDocument,
  Exam as WireExam,
  ExamAnswer as WireExamAnswer,
  ExamQuestion as WireExamQuestion,
  ExamSubmission as WireExamSubmission,
  Point as WirePoint,
  Schedule as WireSchedule,
  Topic as WireTopic,
  User as WireUser,
} from '@attendx/shared-types';
import { Attendance } from './attendance/attendance.entity';
import { Class } from './classes/class.entity';
import { Document } from './documents/document.entity';
import { ExamAnswer } from './exams/exam-answer.entity';
import { ExamQuestion } from './exams/exam-question.entity';
import { ExamSubmission } from './exams/exam-submission.entity';
import { Exam } from './exams/exam.entity';
import { Point } from './points/point.entity';
import { Topic } from './points/topic.entity';
import { Schedule } from './schedules/schedule.entity';
import { User } from './users/user.entity';
import { CreateAttendanceDto } from './attendance/dto/create-attendance.dto';
import { ManualAttendanceDto } from './attendance/dto/manual-attendance.dto';
import { UpdateAttendanceDto } from './attendance/dto/update-attendance.dto';
import { ForgotPasswordDto } from './auth/dto/forgot-password.dto';
import { LoginDto } from './auth/dto/login.dto';
import { RegisterDto } from './auth/dto/register.dto';
import { ResetPasswordDto } from './auth/dto/reset-password.dto';
import { UpdateUserDto } from './auth/dto/update.dto';
import { CreateClassDto } from './classes/dto/create-class.dto';
import { ManageStudentsDto } from './classes/dto/manage-students.dto';
import { CreateDocumentDto } from './documents/dto/create-document.dto';
import { CreateExamQuestionDto } from './exams/dto/create-exam-question.dto';
import { CreateExamDto } from './exams/dto/create-exam.dto';
import { GradeExamDto } from './exams/dto/grade-exam.dto';
import { ImportQuestionsDto } from './exams/dto/import-questions.dto';
import { SubmitExamDto } from './exams/dto/submit-exam.dto';
import { CreatePointDto } from './points/dto/create-point.dto';
import { CreateTopicDto } from './points/dto/create-topic.dto';
import { CreateScheduleDto } from './schedules/dto/create-schedule.dto';
import { CreateStudentDto } from './users/dto/create-student.dto';
import {
  ImportCommitDto,
  ImportPlanDto,
} from './lessons/dto/import-bundle.dto';
import { OpenLessonDto } from './lessons/dto/open-lesson.dto';

/**
 * Kiểm tra lúc biên dịch: entity TypeORM (sau khi qua JSON) phải gán được cho kiểu trong
 * `@attendx/shared-types` — thứ web đang dựa vào. Lệch hợp đồng ⇒ ts-jest báo lỗi ở đây.
 */
describe('hợp đồng API ↔ @attendx/shared-types', () => {
  it('entity khớp kiểu chung', () => {
    const checks = {
      user: (x: Serialized<User>): WireUser => x,
      topic: (x: Serialized<Topic>): WireTopic => x,
      class: (x: Serialized<Class>): WireClass => x,
      point: (x: Serialized<Point>): WirePoint => x,
      attendance: (x: Serialized<Attendance>): WireAttendance => x,
      schedule: (x: Serialized<Schedule>): WireSchedule => x,
      document: (x: Serialized<Document>): WireDocument => x,
      exam: (x: Serialized<Exam>): WireExam => x,
      // `options` do ExamsService.findOne ghép vào lúc trả về, không phải cột của entity.
      examQuestion: (
        x: Serialized<ExamQuestion>,
      ): Omit<WireExamQuestion, 'options'> => x,
      examSubmission: (x: Serialized<ExamSubmission>): WireExamSubmission => x,
      examAnswer: (x: Serialized<ExamAnswer>): WireExamAnswer => x,
    };
    expect(Object.keys(checks)).toHaveLength(11);
  });
});

/**
 * Client gửi `XxxRequest`, API nhận `XxxDto` (bật `forbidNonWhitelisted`, thừa field ⇒ 400).
 * `Exact` yêu cầu hai bên có CÙNG tập key; hàm `(r) => r` yêu cầu Request gán được cho Dto
 * (enum TypeScript của DTO được quy về giá trị chuỗi vì API và web trao đổi chuỗi JSON).
 */
type EnumValues<T> = T extends string
  ? `${T}`
  : T extends readonly (infer U)[]
    ? EnumValues<U>[]
    : T extends object
      ? { [K in keyof T]: EnumValues<T[K]> }
      : T;
type Exact<Req, Dto> = [keyof Req] extends [keyof Dto]
  ? [keyof Dto] extends [keyof Req]
    ? (r: Req) => EnumValues<Dto>
    : never
  : never;
const request = <Req, Dto>(fn: Exact<Req, Dto>) => fn;

describe('request: @attendx/shared-types → DTO của API', () => {
  it('mọi Request khớp DTO tương ứng', () => {
    const checks = [
      request<AttendanceRequest, CreateAttendanceDto>((r) => r),
      request<ManualAttendanceRequest, ManualAttendanceDto>((r) => r),
      request<UpdateAttendanceRequest, UpdateAttendanceDto>((r) => r),
      request<ForgotPasswordRequest, ForgotPasswordDto>((r) => r),
      request<LoginRequest, LoginDto>((r) => r),
      request<RegisterRequest, RegisterDto>((r) => r),
      request<ResetPasswordRequest, ResetPasswordDto>((r) => r),
      request<ChangePasswordRequest, UpdateUserDto>((r) => r),
      request<CreateClassRequest, CreateClassDto>((r) => r),
      request<ManageClassStudentsRequest, ManageStudentsDto>((r) => r),
      request<CreateDocumentRequest, CreateDocumentDto>((r) => r),
      request<CreateExamQuestionRequest, CreateExamQuestionDto>((r) => r),
      request<CreateExamRequest, CreateExamDto>((r) => r),
      request<GradeExamRequest, GradeExamDto>((r) => r),
      request<ImportQuestionsRequest, ImportQuestionsDto>((r) => r),
      request<SubmitExamRequest, SubmitExamDto>((r) => r),
      request<CreatePointRequest, CreatePointDto>((r) => r),
      request<CreateTopicRequest, CreateTopicDto>((r) => r),
      request<CreateScheduleRequest, CreateScheduleDto>((r) => r),
      request<CreateStudentRequest, CreateStudentDto>((r) => r),
      request<ImportPlanRequest, ImportPlanDto>((r) => r),
      request<ImportCommitRequest, ImportCommitDto>((r) => r),
      request<OpenLessonRequest, OpenLessonDto>((r) => r),
    ];
    expect(checks).toHaveLength(23);
  });
});
