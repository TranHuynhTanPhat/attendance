import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import {
  Exam,
  ExamAttemptRow,
  ExamDetail,
  ExamQuestion,
  ExamSubmission,
  ExamSubmissionDetail,
  ReopenResult,
} from '../models/exam.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { toPaginationParams } from '../utils/pagination.util';
import {
  ImportQuestionsRequest,
  ImportQuestionsResult,
} from '../models/requests/import-questions.request';
import { CreateExamRequest } from '../models/requests/create-exam.request';
import { CreateExamQuestionRequest } from '../models/requests/create-exam-question.request';
import { SubmitExamRequest } from '../models/requests/submit-exam.request';
import { GradeExamRequest } from '../models/requests/grade-exam.request';

@Injectable({
  providedIn: 'root',
})
export class ExamsService {
  private readonly apiService = inject(ApiService);

  /**
   * GET /exams — phân trang + tìm theo tiêu đề + lọc theo lớp. Học sinh: đề của lớp mình kèm trạng thái lượt làm
   * (attemptsUsed/attemptsAllowed/bestScore/availability); admin: tất cả.
   */
  public list(params?: PaginationParams & { classId?: string }): Observable<Paginated<Exam>> {
    return this.apiService.get<Paginated<Exam>>('exams', toPaginationParams(params));
  }

  /** GET /exams/:id — học sinh không nhận isCorrect của option. */
  public detail(id: string): Observable<ExamDetail> {
    return this.apiService.get<ExamDetail>(`exams/${id}`);
  }

  /** POST /exams — [Admin] */
  public create(dto: CreateExamRequest): Observable<Exam> {
    return this.apiService.post<Exam>('exams', dto);
  }

  /** PUT /exams/:id — [Admin] */
  public update(id: string, dto: Partial<CreateExamRequest>): Observable<Exam> {
    return this.apiService.put<Exam>(`exams/${id}`, dto);
  }

  /** DELETE /exams/:id — [Admin] */
  public remove(id: string): Observable<{ message: string }> {
    return this.apiService.delete<{ message: string }>(`exams/${id}`);
  }

  /** POST /exams/:id/questions — [Admin] */
  public addQuestion(examId: string, dto: CreateExamQuestionRequest): Observable<ExamQuestion> {
    return this.apiService.post<ExamQuestion>(`exams/${examId}/questions`, dto);
  }

  /** POST /exams/:id/questions/bulk — [Admin] thêm nhiều câu cùng lúc, tất cả-hoặc-không. */
  public addQuestionsBulk(
    examId: string,
    dto: ImportQuestionsRequest,
  ): Observable<ImportQuestionsResult> {
    return this.apiService.post<ImportQuestionsResult>(`exams/${examId}/questions/bulk`, dto);
  }

  /** POST /exams/:id/students/:studentId/reopen — [Admin] cấp thêm đúng 1 lượt (không xoá lịch sử). */
  public reopen(examId: string, studentId: string): Observable<ReopenResult> {
    return this.apiService.post<ReopenResult>(`exams/${examId}/students/${studentId}/reopen`, {});
  }

  /** GET /exams/:id/attempts — [Admin] lượt làm bài của từng học sinh trong lớp. */
  public attempts(
    examId: string,
    params?: PaginationParams,
  ): Observable<Paginated<ExamAttemptRow>> {
    return this.apiService.get<Paginated<ExamAttemptRow>>(
      `exams/${examId}/attempts`,
      toPaginationParams(params),
    );
  }

  /** POST /exams/:id/submit */
  public submit(examId: string, dto: SubmitExamRequest): Observable<ExamSubmission> {
    return this.apiService.post<ExamSubmission>(`exams/${examId}/submit`, dto);
  }

  /** GET /exams/:id/submissions — [Admin] danh sách bài chờ chấm tự luận. */
  public findSubmissionsForGrading(examId: string): Observable<ExamSubmission[]> {
    return this.apiService.get<ExamSubmission[]>(`exams/${examId}/submissions`);
  }

  /** GET /exams/:id/submissions/:submissionId — [Admin] chi tiết bài nộp để chấm. */
  public submissionDetail(examId: string, submissionId: string): Observable<ExamSubmissionDetail> {
    return this.apiService.get<ExamSubmissionDetail>(`exams/${examId}/submissions/${submissionId}`);
  }

  /** PUT /exams/:id/submissions/:submissionId/grade — [Admin] */
  public grade(
    examId: string,
    submissionId: string,
    dto: GradeExamRequest,
  ): Observable<ExamSubmission> {
    return this.apiService.put<ExamSubmission>(
      `exams/${examId}/submissions/${submissionId}/grade`,
      dto,
    );
  }
}
