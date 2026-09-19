import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  ILike,
  In,
  Repository,
} from 'typeorm';
import { Exam } from './exam.entity';
import { ExamQuestion, ExamQuestionType } from './exam-question.entity';
import { ExamQuestionOption } from './exam-question-option.entity';
import { ExamSubmission, ExamSubmissionStatus } from './exam-submission.entity';
import { ExamAnswer } from './exam-answer.entity';
import { ExamAttemptGrant } from './exam-attempt-grant.entity';
import { Topic } from '../points/topic.entity';
import { Point } from '../points/point.entity';
import { User, UserRole } from '../users/user.entity';
import { CreateExamDto } from './dto/create-exam.dto';
import { UpdateExamDto } from './dto/update-exam.dto';
import { CreateExamQuestionDto } from './dto/create-exam-question.dto';
import { ExamsQueryDto } from './dto/exams-query.dto';
import { ImportQuestionsDto } from './dto/import-questions.dto';
import { SubmitExamDto } from './dto/submit-exam.dto';
import { GradeExamDto } from './dto/grade-exam.dto';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { PaginatedResult } from '../common/dto/paginated-result';
import { ClassesService } from '../classes/classes.service';
import { isUniqueViolation } from '../common/utils/pg-error.util';
import { scoreAnswers } from './exam-scoring';
import {
  AVAILABILITY_MESSAGE,
  ExamAttemptSummary,
  computeAvailability,
  isValidWindow,
  summarizeAttempts,
} from './exam-attempts';

export type ExamListItem = Exam & Partial<ExamAttemptSummary>;

const round2 = (n: number) => Math.round(n * 100) / 100;

@Injectable()
export class ExamsService {
  constructor(
    @InjectRepository(Exam)
    private readonly examRepository: Repository<Exam>,
    @InjectRepository(ExamQuestion)
    private readonly questionRepository: Repository<ExamQuestion>,
    @InjectRepository(ExamQuestionOption)
    private readonly optionRepository: Repository<ExamQuestionOption>,
    @InjectRepository(ExamSubmission)
    private readonly submissionRepository: Repository<ExamSubmission>,
    @InjectRepository(ExamAnswer)
    private readonly answerRepository: Repository<ExamAnswer>,
    @InjectRepository(ExamAttemptGrant)
    private readonly grantRepository: Repository<ExamAttemptGrant>,
    @InjectRepository(Topic)
    private readonly topicRepository: Repository<Topic>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly classesService: ClassesService,
    private readonly dataSource: DataSource,
  ) {}

  // ─── Exam CRUD ────────────────────────────────────────────────────────────

  async findExamOrFail(id: string): Promise<Exam> {
    const exam = await this.examRepository.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('Không tìm thấy đề kiểm tra');
    return exam;
  }

  private assertWindow(openAt: Date | null, closeAt: Date | null): void {
    if (!isValidWindow(openAt, closeAt)) {
      throw new BadRequestException(
        'Thời điểm đóng phải sau thời điểm mở của đề kiểm tra',
      );
    }
  }

  async create(dto: CreateExamDto, currentUser: User): Promise<Exam> {
    const cls = await this.classesService.classExists(dto.classId);
    const topics = await this.topicRepository.find({
      where: { id: In(dto.topicIds) },
    });
    if (topics.length !== dto.topicIds.length) {
      throw new NotFoundException('Có topic không tồn tại trong danh sách');
    }
    const openAt = dto.openAt ? new Date(dto.openAt) : null;
    const closeAt = dto.closeAt ? new Date(dto.closeAt) : null;
    this.assertWindow(openAt, closeAt);

    const exam = this.examRepository.create({
      title: dto.title,
      description: dto.description,
      class: cls,
      topics,
      createdBy: currentUser,
      maxAttempts: dto.maxAttempts ?? 1,
      openAt,
      closeAt,
    });
    return this.examRepository.save(exam);
  }

  async update(id: string, dto: UpdateExamDto): Promise<Exam> {
    const exam = await this.findExamOrFail(id);
    const { classId, topicIds, openAt, closeAt, ...rest } = dto;
    Object.assign(exam, rest);

    if (classId && classId !== exam.class.id) {
      // Bản nộp thuộc về học sinh của lớp cũ — đổi lớp sẽ làm chúng mồ côi về mặt ý nghĩa.
      const submissions = await this.submissionRepository.count({
        where: { exam: { id } },
      });
      if (submissions > 0) {
        throw new ConflictException('Không thể đổi lớp của đề đã có bài nộp');
      }
      exam.class = await this.classesService.classExists(classId);
    }
    if (topicIds) {
      const topics = await this.topicRepository.find({
        where: { id: In(topicIds) },
      });
      if (topics.length !== topicIds.length) {
        throw new NotFoundException('Có topic không tồn tại trong danh sách');
      }
      exam.topics = topics;
    }
    if (openAt !== undefined) exam.openAt = openAt ? new Date(openAt) : null;
    if (closeAt !== undefined)
      exam.closeAt = closeAt ? new Date(closeAt) : null;
    // Kiểm tra SAU khi gộp với giá trị đang lưu (cập nhật một phần chỉ gửi một trong hai mốc).
    this.assertWindow(exam.openAt, exam.closeAt);
    return this.examRepository.save(exam);
  }

  async remove(id: string): Promise<{ message: string }> {
    const exam = await this.findExamOrFail(id);
    await this.examRepository.remove(exam);
    return { message: 'Xóa đề kiểm tra thành công' };
  }

  /** Học sinh: đề của lớp mình, kèm trạng thái lượt làm; admin: tất cả (lọc được theo lớp/tiêu đề). */
  async findAll(
    query: ExamsQueryDto,
    currentUser: User,
  ): Promise<PaginatedResult<ExamListItem>> {
    const { page, limit, search, classId } = query;
    const isAdmin = currentUser.role === UserRole.ADMIN;

    const where: FindOptionsWhere<Exam> = {};
    if (search) where.title = ILike(`%${search}%`);
    if (isAdmin) {
      if (classId) where.class = { id: classId };
    } else {
      let classIds = await this.classesService.findClassIdsForUser(
        currentUser.id,
      );
      if (classId) classIds = classIds.filter((id) => id === classId);
      if (classIds.length === 0) return { items: [], total: 0, page, limit };
      where.class = { id: In(classIds) };
    }

    const [exams, total] = await this.examRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    if (isAdmin) return { items: exams, total, page, limit };

    const examIds = exams.map((e) => e.id);
    const [submissions, grants] = examIds.length
      ? await Promise.all([
          this.submissionRepository.find({
            where: {
              student: { id: currentUser.id },
              exam: { id: In(examIds) },
            },
          }),
          this.grantRepository.find({
            where: {
              student: { id: currentUser.id },
              exam: { id: In(examIds) },
            },
            relations: ['exam'],
          }),
        ])
      : [[], []];
    const extraByExam = new Map(
      grants.map((g) => [g.exam.id, g.extraAttempts]),
    );
    const now = new Date();
    const items = exams.map((exam) => ({
      ...exam,
      ...summarizeAttempts(
        exam,
        submissions.filter((s) => s.exam.id === exam.id),
        extraByExam.get(exam.id) ?? 0,
        now,
      ),
    }));
    return { items, total, page, limit };
  }

  /** Học sinh chỉ được đụng tới đề của lớp mình thuộc; admin thì không bị giới hạn. */
  private async assertCanAccess(exam: Exam, user: User): Promise<void> {
    if (user.role === UserRole.ADMIN) return;
    const classIds = await this.classesService.findClassIdsForUser(user.id);
    if (!classIds.includes(exam.class.id)) {
      throw new ForbiddenException('Bạn không thuộc lớp của đề kiểm tra này');
    }
  }

  async findOne(id: string, currentUser: User) {
    const exam = await this.findExamOrFail(id);
    await this.assertCanAccess(exam, currentUser);
    const questions = await this.questionRepository.find({
      where: { exam: { id } },
      order: { order: 'ASC' },
    });
    const questionIds = questions.map((q) => q.id);
    const options = questionIds.length
      ? await this.optionRepository.find({
          where: { question: { id: In(questionIds) } },
          relations: ['question'],
        })
      : [];

    const optionsByQuestion = new Map<string, ExamQuestionOption[]>();
    for (const option of options) {
      const list = optionsByQuestion.get(option.question.id) ?? [];
      list.push(option);
      optionsByQuestion.set(option.question.id, list);
    }

    const isAdmin = currentUser.role === UserRole.ADMIN;
    const questionsWithOptions = questions.map((question) => {
      const questionOptions = optionsByQuestion.get(question.id) ?? [];
      return {
        ...question,
        options: isAdmin
          ? questionOptions
          : questionOptions.map((o) => ({ id: o.id, content: o.content })),
      };
    });

    if (isAdmin) {
      return { ...exam, questions: questionsWithOptions };
    }

    const submissions = await this.submissionRepository.find({
      where: { exam: { id }, student: { id: currentUser.id } },
      order: { attemptNumber: 'ASC' },
    });
    const grant = await this.grantRepository.findOne({
      where: { exam: { id }, student: { id: currentUser.id } },
    });
    const summary = summarizeAttempts(
      exam,
      submissions,
      grant?.extraAttempts ?? 0,
    );

    // Mỗi lượt kèm câu trả lời của chính nó (số lượt ≤ maxAttempts + lượt cấp thêm nên truy vấn theo lượt là đủ).
    const mySubmissions = await Promise.all(
      submissions.map(async (submission) => ({
        ...submission,
        answers: await this.answerRepository.find({
          where: { submission: { id: submission.id } },
          relations: ['question'],
        }),
      })),
    );
    return {
      ...exam,
      questions: questionsWithOptions,
      ...summary,
      mySubmission: mySubmissions[mySubmissions.length - 1] ?? null,
      mySubmissions,
    };
  }

  // ─── Questions ────────────────────────────────────────────────────────────

  /** v1: mỗi câu trắc nghiệm có ĐÚNG 1 đáp án đúng (chấm điểm và giao diện đều dựa vào giả định này). */
  private singleCorrectOptionError(
    dto: Pick<CreateExamQuestionDto, 'type' | 'options'>,
  ): string | null {
    if (dto.type !== ExamQuestionType.MULTIPLE_CHOICE) return null;
    const correct = dto.options?.filter((o) => o.isCorrect).length ?? 0;
    return correct === 1 ? null : 'Câu trắc nghiệm phải có đúng 1 đáp án đúng';
  }

  private async insertQuestion(
    em: EntityManager,
    exam: Exam,
    dto: Pick<
      CreateExamQuestionDto,
      'type' | 'content' | 'points' | 'options'
    > & { order: number },
  ): Promise<ExamQuestion> {
    const question = await em.save(
      em.create(ExamQuestion, {
        exam,
        type: dto.type,
        content: dto.content,
        points: dto.points,
        order: dto.order,
      }),
    );
    if (dto.type === ExamQuestionType.MULTIPLE_CHOICE && dto.options) {
      await em.save(
        dto.options.map((o) =>
          em.create(ExamQuestionOption, {
            question,
            content: o.content,
            isCorrect: o.isCorrect,
          }),
        ),
      );
    }
    return question;
  }

  async addQuestion(
    examId: string,
    dto: CreateExamQuestionDto,
  ): Promise<ExamQuestion> {
    const exam = await this.findExamOrFail(examId);
    const error = this.singleCorrectOptionError(dto);
    if (error) throw new BadRequestException(error);

    // Một transaction: câu hỏi và các lựa chọn cùng được ghi hoặc cùng không (tránh câu hỏi mồ côi).
    return this.dataSource.transaction((em) =>
      this.insertQuestion(em, exam, dto),
    );
  }

  /**
   * Nhập nhiều câu hỏi cùng lúc (từ file CSV/JSON/Excel đã được frontend đọc). Tất cả-hoặc-không: một câu lỗi thì
   * KHÔNG câu nào được ghi. Lỗi trả kèm chỉ số dòng (`errors[].index`, đếm từ 1) để giao diện tô đúng chỗ.
   */
  async addQuestionsBulk(
    examId: string,
    dto: ImportQuestionsDto,
  ): Promise<{ created: number; questionIds: string[] }> {
    const exam = await this.findExamOrFail(examId);

    const errors = dto.questions.flatMap((question, i) => {
      const message = this.singleCorrectOptionError(question);
      return message ? [{ index: i + 1, message }] : [];
    });
    if (errors.length > 0) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: `Có ${errors.length} câu hỏi không hợp lệ`,
        errors,
      });
    }

    return this.dataSource.transaction(async (em) => {
      const last = await em
        .createQueryBuilder(ExamQuestion, 'q')
        .select('MAX(q.order)', 'max')
        .where('q.exam_id = :examId', { examId })
        .getRawOne<{ max: number | null }>();
      let next = (last?.max ?? 0) + 1;

      const questionIds: string[] = [];
      for (const item of dto.questions) {
        const order = item.order ?? next;
        next = Math.max(next, order) + 1;
        const question = await this.insertQuestion(em, exam, {
          ...item,
          order,
        });
        questionIds.push(question.id);
      }
      return { created: questionIds.length, questionIds };
    });
  }

  // ─── Submission & chấm bài ───────────────────────────────────────────────

  async submit(
    examId: string,
    student: User,
    dto: SubmitExamDto,
  ): Promise<ExamSubmission> {
    if (student.role !== UserRole.STUDENT) {
      throw new ForbiddenException('Chỉ học sinh mới được nộp bài kiểm tra');
    }
    const exam = await this.findExamOrFail(examId);
    await this.assertCanAccess(exam, student);

    const questions = await this.questionRepository.find({
      where: { exam: { id: examId } },
    });
    const options = questions.length
      ? await this.optionRepository.find({
          where: { question: { id: In(questions.map((q) => q.id)) } },
          relations: ['question'],
        })
      : [];
    // Kiểm tra TOÀN BỘ bài làm trước khi ghi bất cứ thứ gì: bài sai không được để lại bản nộp rỗng.
    const scored = scoreAnswers(questions, options, dto.answers);
    const hasEssay = questions.some((q) => q.type === ExamQuestionType.ESSAY);

    try {
      return await this.dataSource.transaction(async (em) => {
        // Khoá theo (đề, học sinh): hai request đồng thời không thể cùng lọt qua kiểm tra lượt.
        await em.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
          `exam-submit:${examId}:${student.id}`,
        ]);
        const used = await em.count(ExamSubmission, {
          where: { exam: { id: examId }, student: { id: student.id } },
        });
        const grant = await em.findOne(ExamAttemptGrant, {
          where: { exam: { id: examId }, student: { id: student.id } },
        });
        const extra = grant?.extraAttempts ?? 0;
        const availability = computeAvailability(exam, {
          used,
          allowed: exam.maxAttempts + extra,
          extra,
        });
        if (availability === 'no_attempts_left') {
          throw new ConflictException(AVAILABILITY_MESSAGE[availability]);
        }
        if (availability !== 'open') {
          throw new ForbiddenException(AVAILABILITY_MESSAGE[availability]);
        }

        const submission = em.create(ExamSubmission, {
          exam,
          student,
          attemptNumber: used + 1,
          autoScore: scored.autoScore,
          status: hasEssay
            ? ExamSubmissionStatus.GRADING
            : ExamSubmissionStatus.GRADED,
          totalScore: hasEssay ? null : scored.autoScore,
        });
        await em.save(submission);
        await em.save(
          scored.answers.map((a) =>
            em.create(ExamAnswer, { ...a, submission }),
          ),
        );
        if (!hasEssay) await this.syncBestPoints(em, submission);
        return submission;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(AVAILABILITY_MESSAGE['no_attempts_left']);
      }
      throw error;
    }
  }

  /** [Admin] Cấp thêm đúng 1 lượt làm bài cho một học sinh (không xoá lịch sử các lượt cũ). */
  async reopen(
    examId: string,
    studentId: string,
  ): Promise<{ attemptsUsed: number; attemptsAllowed: number }> {
    const exam = await this.findExamOrFail(examId);
    const studentIds = await this.classesService.findStudentIds(exam.class.id);
    if (!studentIds.includes(studentId)) {
      throw new BadRequestException(
        'Học sinh không thuộc lớp của đề kiểm tra này',
      );
    }
    // Upsert nguyên tử: hai lần bấm gần nhau vẫn cộng đủ 2 lượt.
    const rows: { extra_attempts: number }[] = await this.dataSource.query(
      `INSERT INTO "exam_attempt_grants" ("exam_id", "student_id", "extra_attempts")
       VALUES ($1, $2, 1)
       ON CONFLICT ("exam_id", "student_id")
       DO UPDATE SET "extra_attempts" = "exam_attempt_grants"."extra_attempts" + 1, "updated_at" = now()
       RETURNING "extra_attempts"`,
      [examId, studentId],
    );
    const attemptsUsed = await this.submissionRepository.count({
      where: { exam: { id: examId }, student: { id: studentId } },
    });
    return {
      attemptsUsed,
      attemptsAllowed: exam.maxAttempts + rows[0].extra_attempts,
    };
  }

  /** [Admin] Tình trạng lượt làm bài của từng học sinh trong lớp của đề. */
  async findAttempts(examId: string, query: PaginationQueryDto) {
    const { page, limit, search } = query;
    const exam = await this.findExamOrFail(examId);
    const studentIds = await this.classesService.findStudentIds(exam.class.id);
    if (studentIds.length === 0) return { items: [], total: 0, page, limit };

    const qb = this.userRepository
      .createQueryBuilder('u')
      .where('u.id IN (:...studentIds)', { studentIds })
      .orderBy('u.fullName', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);
    if (search) {
      qb.andWhere('(u.fullName ILIKE :search OR u.email ILIKE :search)', {
        search: `%${search}%`,
      });
    }
    const [students, total] = await qb.getManyAndCount();

    const ids = students.map((s) => s.id);
    const [submissions, grants] = ids.length
      ? await Promise.all([
          this.submissionRepository.find({
            where: { exam: { id: examId }, student: { id: In(ids) } },
          }),
          this.grantRepository.find({
            where: { exam: { id: examId }, student: { id: In(ids) } },
            relations: ['student'],
          }),
        ])
      : [[], []];
    const extraByStudent = new Map(
      grants.map((g) => [g.student.id, g.extraAttempts]),
    );

    const items = students.map((student) => {
      const mine = submissions.filter((s) => s.student.id === student.id);
      const summary = summarizeAttempts(
        exam,
        mine,
        extraByStudent.get(student.id) ?? 0,
      );
      return {
        student: {
          id: student.id,
          fullName: student.fullName,
          email: student.email,
        },
        attemptsUsed: summary.attemptsUsed,
        attemptsAllowed: summary.attemptsAllowed,
        bestScore: summary.bestScore,
        availability: summary.availability,
        lastStatus: summary.mySubmission?.status ?? null,
        lastSubmittedAt: summary.mySubmission?.submittedAt ?? null,
      };
    });
    return { items, total, page, limit };
  }

  async findSubmissionsForGrading(examId: string): Promise<ExamSubmission[]> {
    return this.submissionRepository.find({
      where: { exam: { id: examId }, status: ExamSubmissionStatus.GRADING },
      order: { submittedAt: 'ASC' },
    });
  }

  async findSubmissionDetail(
    examId: string,
    submissionId: string,
  ): Promise<ExamSubmission & { answers: ExamAnswer[] }> {
    const submission = await this.submissionRepository.findOne({
      where: { id: submissionId, exam: { id: examId } },
    });
    if (!submission) throw new NotFoundException('Không tìm thấy bài nộp');

    const answers = await this.answerRepository.find({
      where: { submission: { id: submissionId } },
      relations: ['question'],
      order: { question: { order: 'ASC' } },
    });

    return { ...submission, answers };
  }

  async grade(
    examId: string,
    submissionId: string,
    admin: User,
    dto: GradeExamDto,
  ): Promise<ExamSubmission> {
    return this.dataSource.transaction(async (em) => {
      const submission = await em.findOne(ExamSubmission, {
        where: { id: submissionId, exam: { id: examId } },
      });
      if (!submission) throw new NotFoundException('Không tìm thấy bài nộp');
      // Cho chấm lại bài đã chấm (sửa điểm) — bảng điểm được cập nhật chứ không nhân đôi (xem syncBestPoints).
      if (
        submission.status !== ExamSubmissionStatus.GRADING &&
        submission.status !== ExamSubmissionStatus.GRADED
      ) {
        throw new BadRequestException('Bài nộp này chưa sẵn sàng để chấm');
      }

      const answers = await em.find(ExamAnswer, {
        where: { submission: { id: submissionId } },
        relations: ['question'],
      });
      const answerById = new Map(answers.map((a) => [a.id, a]));
      const graded = new Set<string>();
      for (const scoreDto of dto.scores) {
        const answer = answerById.get(scoreDto.answerId);
        if (!answer) {
          throw new NotFoundException(
            'Có câu trả lời không hợp lệ trong danh sách chấm',
          );
        }
        if (graded.has(answer.id)) {
          throw new BadRequestException('Có câu bị chấm nhiều lần');
        }
        graded.add(answer.id);
        if (answer.question.type !== ExamQuestionType.ESSAY) {
          throw new BadRequestException(
            'Chỉ chấm điểm thủ công cho câu tự luận',
          );
        }
        if (scoreDto.score > Number(answer.question.points)) {
          throw new BadRequestException(
            `Điểm vượt quá điểm tối đa (${Number(answer.question.points)}) của câu hỏi`,
          );
        }
        answer.score = scoreDto.score;
      }

      const essays = answers.filter(
        (a) => a.question.type === ExamQuestionType.ESSAY,
      );
      if (essays.some((a) => a.score === null || a.score === undefined)) {
        throw new BadRequestException('Còn câu tự luận chưa được chấm điểm');
      }
      await em.save(essays);

      const manualScore = round2(
        essays.reduce((sum, a) => sum + Number(a.score), 0),
      );
      submission.manualScore = manualScore;
      submission.totalScore = round2(
        Number(submission.autoScore) + manualScore,
      );
      submission.status = ExamSubmissionStatus.GRADED;
      submission.gradedBy = admin;
      submission.gradedAt = new Date();
      await em.save(submission);

      await this.syncBestPoints(em, submission);
      return submission;
    });
  }

  /**
   * Điểm của một (học sinh, đề) trong bảng điểm = điểm CAO NHẤT trong các lượt đã chấm. Mỗi (học sinh, đề, topic)
   * giữ đúng một dòng `points`, liên kết bằng `points.exam_id`: có lượt mới cao hơn thì dòng được cập nhật, chấm
   * lại thấp hơn thì hạ xuống — không bao giờ sinh thêm dòng. (Điểm sửa tay bằng `PUT /points/:id` sẽ bị ghi đè ở
   * lần chấm kế tiếp của đề này.)
   */
  private async syncBestPoints(
    em: EntityManager,
    submission: ExamSubmission,
  ): Promise<void> {
    const exam = submission.exam;
    if (!exam.topics?.length) return;

    // Bảng `points` không có UNIQUE (học sinh, đề, topic) nên "đọc rồi ghi" phải được tuần tự hoá: hai admin chấm
    // đồng thời hai lượt khác nhau của cùng một học sinh sẽ cùng thấy chưa có dòng điểm và cùng tạo mới. Khoá phải
    // lấy TRƯỚC truy vấn MAX bên dưới để người vào sau thấy được lượt đã chấm của người vào trước.
    await em.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `exam-points:${exam.id}:${submission.student.id}`,
    ]);

    const row = await em
      .createQueryBuilder(ExamSubmission, 's')
      .select('MAX(s.total_score)', 'best')
      .where('s.exam_id = :examId AND s.student_id = :studentId', {
        examId: exam.id,
        studentId: submission.student.id,
      })
      .andWhere('s.status = :status', { status: ExamSubmissionStatus.GRADED })
      .getRawOne<{ best: string | null }>();
    const best = Number(row?.best ?? submission.totalScore ?? 0);

    for (const topic of exam.topics) {
      const existing = await em.findOne(Point, {
        where: {
          user: { id: submission.student.id },
          exam: { id: exam.id },
          topic: { id: topic.id },
        },
      });
      if (!existing) {
        await em.save(
          em.create(Point, {
            user: submission.student,
            topic,
            exam,
            score: best,
            note: `Điểm bài kiểm tra: ${exam.title}`,
          }),
        );
      } else if (Number(existing.score) !== best) {
        existing.score = best;
        await em.save(existing);
      }
    }
  }
}
