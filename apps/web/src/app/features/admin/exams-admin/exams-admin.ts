import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { LucideChevronLeft, LucidePlus, LucideTrash2 } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import { ClassesService } from '../../../core/services/classes.service';
import { PointsService } from '../../../core/services/points.service';
import {
  Exam,
  ExamDetail,
  ExamQuestionOption,
  ExamQuestionOptionForStudent,
  ExamQuestionType,
  ExamSubmission,
} from '../../../core/models/exam.model';
import { Class } from '../../../core/models/class.model';
import { Topic } from '../../../core/models/topic.model';
import { CreateExamRequest } from '../../../core/models/requests/create-exam.request';
import {
  CreateExamQuestionRequest,
  ExamQuestionOptionInput,
} from '../../../core/models/requests/create-exam-question.request';
import { GradeExamAnswerRequest } from '../../../core/models/requests/grade-exam.request';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Modal } from '../../../shared/ui/modal/modal';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

const EMPTY_EXAM_FORM: CreateExamRequest = {
  title: '',
  description: '',
  classId: '',
  topicIds: [],
};

const EMPTY_QUESTION_FORM: CreateExamQuestionRequest = {
  type: 'multiple_choice',
  content: '',
  points: 10,
  order: 1,
  options: [
    { content: '', isCorrect: true },
    { content: '', isCorrect: false },
  ],
};

interface GradingRow {
  answerId: string;
  content: string;
  essayText: string;
  maxPoints: number;
  score: number;
}

@Component({
  selector: 'app-exams-admin',
  imports: [StateBlock, Modal, DatePipe, LucidePlus, LucideTrash2, LucideChevronLeft],
  templateUrl: './exams-admin.html',
  styleUrl: './exams-admin.css',
})
export class ExamsAdmin {
  private readonly examsService = inject(ExamsService);
  private readonly classesService = inject(ClassesService);
  private readonly pointsService = inject(PointsService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly exams = signal<Exam[]>([]);
  readonly classes = signal<Class[]>([]);
  readonly topics = signal<Topic[]>([]);

  readonly modalOpen = signal(false);
  readonly form = signal<CreateExamRequest>({ ...EMPTY_EXAM_FORM });
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);

  // ─── Chi tiết 1 đề đang chọn ────────────────────────────────────────────
  readonly selectedExam = signal<ExamDetail | null>(null);
  readonly selectedLoading = signal(false);

  readonly questionForm = signal<CreateExamQuestionRequest>({ ...EMPTY_QUESTION_FORM });
  readonly questionError = signal<string | null>(null);
  readonly savingQuestion = signal(false);

  readonly submissions = signal<ExamSubmission[]>([]);
  readonly gradingSubmissionId = signal<string | null>(null);
  readonly gradingRows = signal<GradingRow[]>([]);
  readonly gradeError = signal<string | null>(null);
  readonly saveGradeLoading = signal(false);

  constructor() {
    this.classesService.list({ limit: 100 }).subscribe((result) => this.classes.set(result.items));
    this.pointsService.topics().subscribe((topics) => this.topics.set(topics));
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.examsService.list().subscribe({
      next: (exams) => {
        this.exams.set(exams);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được danh sách đề kiểm tra.'));
        this.loading.set(false);
      },
    });
  }

  // ─── Tạo đề ─────────────────────────────────────────────────────────────

  openCreate(): void {
    this.form.set({ ...EMPTY_EXAM_FORM, classId: this.classes()[0]?.id ?? '' });
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  onFieldInput(field: 'title' | 'description' | 'classId', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.form.update((f) => ({ ...f, [field]: value }));
  }

  toggleTopic(topicId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.form.update((f) => ({
      ...f,
      topicIds: checked ? [...f.topicIds, topicId] : f.topicIds.filter((id) => id !== topicId),
    }));
  }

  submit(): void {
    const dto = this.form();
    if (!dto.title.trim() || !dto.classId || dto.topicIds.length === 0) {
      this.formError.set('Vui lòng nhập tiêu đề, chọn lớp và ít nhất 1 topic.');
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);

    this.examsService
      .create({ ...dto, description: dto.description?.trim() || undefined })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.modalOpen.set(false);
          this.load();
        },
        error: (err) => {
          this.submitting.set(false);
          this.formError.set(apiErrorMessage(err, 'Tạo đề kiểm tra thất bại.'));
        },
      });
  }

  examTopicNames(exam: Exam): string {
    return exam.topics.map((t) => t.name).join(', ');
  }

  /** Màn admin luôn nhận option đầy đủ (có isCorrect) — helper để template khỏi cần ép kiểu. */
  isOptionCorrect(option: ExamQuestionOption | ExamQuestionOptionForStudent): boolean {
    return (option as ExamQuestionOption).isCorrect === true;
  }

  remove(exam: Exam): void {
    if (!confirm(`Xóa đề "${exam.title}"?`)) return;

    this.examsService.remove(exam.id).subscribe({
      next: () => {
        if (this.selectedExam()?.id === exam.id) this.selectedExam.set(null);
        this.load();
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'Xóa đề kiểm tra thất bại.')),
    });
  }

  // ─── Chi tiết đề: câu hỏi + chấm bài ───────────────────────────────────

  openDetail(exam: Exam): void {
    this.selectedLoading.set(true);
    this.gradingSubmissionId.set(null);
    this.questionForm.set({ ...EMPTY_QUESTION_FORM });
    this.questionError.set(null);

    this.examsService.detail(exam.id).subscribe({
      next: (detail) => {
        this.selectedExam.set(detail);
        this.selectedLoading.set(false);
        this.loadSubmissions(exam.id);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được chi tiết đề kiểm tra.'));
        this.selectedLoading.set(false);
      },
    });
  }

  backToList(): void {
    this.selectedExam.set(null);
  }

  onQuestionFieldInput(field: 'content' | 'points' | 'order', event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const value = field === 'content' ? raw : Number(raw);
    this.questionForm.update((f) => ({ ...f, [field]: value }));
  }

  onQuestionTypeChange(event: Event): void {
    const type = (event.target as HTMLSelectElement).value as ExamQuestionType;
    this.questionForm.update((f) => ({ ...f, type }));
  }

  onOptionContentInput(index: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.questionForm.update((f) => ({
      ...f,
      options: (f.options ?? []).map((o, i) => (i === index ? { ...o, content: value } : o)),
    }));
  }

  setCorrectOption(index: number): void {
    this.questionForm.update((f) => ({
      ...f,
      options: (f.options ?? []).map((o, i) => ({ ...o, isCorrect: i === index })),
    }));
  }

  addOption(): void {
    this.questionForm.update((f) => ({
      ...f,
      options: [...(f.options ?? []), { content: '', isCorrect: false } as ExamQuestionOptionInput],
    }));
  }

  removeOption(index: number): void {
    this.questionForm.update((f) => ({
      ...f,
      options: (f.options ?? []).filter((_, i) => i !== index),
    }));
  }

  addQuestion(): void {
    const exam = this.selectedExam();
    if (!exam) return;

    const dto = this.questionForm();
    if (!dto.content.trim()) {
      this.questionError.set('Vui lòng nhập nội dung câu hỏi.');
      return;
    }
    if (dto.type === 'multiple_choice') {
      const filled = (dto.options ?? []).filter((o) => o.content.trim());
      if (filled.length < 2 || !filled.some((o) => o.isCorrect)) {
        this.questionError.set('Câu trắc nghiệm cần ít nhất 2 lựa chọn và 1 đáp án đúng.');
        return;
      }
    }

    this.savingQuestion.set(true);
    this.questionError.set(null);

    const payload: CreateExamQuestionRequest =
      dto.type === 'multiple_choice'
        ? { ...dto, options: (dto.options ?? []).filter((o) => o.content.trim()) }
        : { type: dto.type, content: dto.content, points: dto.points, order: dto.order };

    this.examsService.addQuestion(exam.id, payload).subscribe({
      next: () => {
        this.savingQuestion.set(false);
        this.questionForm.set({
          ...EMPTY_QUESTION_FORM,
          order: dto.order + 1,
        });
        this.openDetail(exam);
      },
      error: (err) => {
        this.savingQuestion.set(false);
        this.questionError.set(apiErrorMessage(err, 'Thêm câu hỏi thất bại.'));
      },
    });
  }

  // ─── Chấm bài ───────────────────────────────────────────────────────────

  private loadSubmissions(examId: string): void {
    this.examsService.findSubmissionsForGrading(examId).subscribe((submissions) => {
      this.submissions.set(submissions);
    });
  }

  openGrading(submission: ExamSubmission): void {
    const exam = this.selectedExam();
    if (!exam) return;

    this.gradingSubmissionId.set(submission.id);
    this.gradeError.set(null);

    this.examsService.submissionDetail(exam.id, submission.id).subscribe({
      next: (detail) => {
        const rows: GradingRow[] = detail.answers
          .filter((a) => a.question.type === 'essay')
          .map((a) => ({
            answerId: a.id,
            content: a.question.content,
            essayText: a.essayText ?? '',
            maxPoints: a.question.points,
            score: a.score ?? 0,
          }));
        this.gradingRows.set(rows);
      },
      error: (err) => this.gradeError.set(apiErrorMessage(err, 'Không tải được bài nộp.')),
    });
  }

  closeGrading(): void {
    this.gradingSubmissionId.set(null);
    this.gradingRows.set([]);
  }

  onScoreInput(answerId: string, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.gradingRows.update((rows) =>
      rows.map((r) => (r.answerId === answerId ? { ...r, score: value } : r)),
    );
  }

  saveGrade(): void {
    const exam = this.selectedExam();
    const submissionId = this.gradingSubmissionId();
    if (!exam || !submissionId) return;

    const scores: GradeExamAnswerRequest[] = this.gradingRows().map((r) => ({
      answerId: r.answerId,
      score: r.score,
    }));

    this.saveGradeLoading.set(true);
    this.gradeError.set(null);

    this.examsService.grade(exam.id, submissionId, { scores }).subscribe({
      next: () => {
        this.saveGradeLoading.set(false);
        this.closeGrading();
        this.loadSubmissions(exam.id);
      },
      error: (err) => {
        this.saveGradeLoading.set(false);
        this.gradeError.set(apiErrorMessage(err, 'Lưu điểm thất bại.'));
      },
    });
  }
}
