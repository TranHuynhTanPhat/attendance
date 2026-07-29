import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Exam } from './exam.entity';
import { ExamQuestion, ExamQuestionType } from './exam-question.entity';
import { ExamQuestionOption } from './exam-question-option.entity';
import { ExamSubmission, ExamSubmissionStatus } from './exam-submission.entity';
import { ExamAnswer } from './exam-answer.entity';
import { Topic } from '../points/topic.entity';
import { Point } from '../points/point.entity';
import { User, UserRole } from '../users/user.entity';
import { CreateExamDto } from './dto/create-exam.dto';
import { CreateExamQuestionDto } from './dto/create-exam-question.dto';
import { SubmitExamDto } from './dto/submit-exam.dto';
import { GradeExamDto } from './dto/grade-exam.dto';
import { ClassesService } from '../classes/classes.service';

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
    @InjectRepository(Topic)
    private readonly topicRepository: Repository<Topic>,
    @InjectRepository(Point)
    private readonly pointRepository: Repository<Point>,
    private readonly classesService: ClassesService,
  ) {}

  // ─── Exam CRUD ────────────────────────────────────────────────────────────

  async findExamOrFail(id: string): Promise<Exam> {
    const exam = await this.examRepository.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('Không tìm thấy đề kiểm tra');
    return exam;
  }

  async create(dto: CreateExamDto, currentUser: User): Promise<Exam> {
    const cls = await this.classesService.classExists(dto.classId);
    const topics = await this.topicRepository.find({
      where: { id: In(dto.topicIds) },
    });
    if (topics.length !== dto.topicIds.length) {
      throw new NotFoundException('Có topic không tồn tại trong danh sách');
    }
    const exam = this.examRepository.create({
      title: dto.title,
      description: dto.description,
      class: cls,
      topics,
      createdBy: currentUser,
      openAt: dto.openAt ? new Date(dto.openAt) : null,
      closeAt: dto.closeAt ? new Date(dto.closeAt) : null,
    });
    return this.examRepository.save(exam);
  }

  async update(id: string, dto: Partial<CreateExamDto>): Promise<Exam> {
    const exam = await this.findExamOrFail(id);
    const { classId, topicIds, openAt, closeAt, ...rest } = dto;
    Object.assign(exam, rest);
    if (classId) exam.class = await this.classesService.classExists(classId);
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
    return this.examRepository.save(exam);
  }

  async remove(id: string): Promise<{ message: string }> {
    const exam = await this.findExamOrFail(id);
    await this.examRepository.remove(exam);
    return { message: 'Xóa đề kiểm tra thành công' };
  }

  async findAll(
    currentUser: User,
  ): Promise<(Exam & { mySubmission?: ExamSubmission | null })[]> {
    if (currentUser.role === UserRole.ADMIN) {
      return this.examRepository.find({ order: { createdAt: 'DESC' } });
    }

    const classIds = await this.classesService.findClassIdsForUser(
      currentUser.id,
    );
    if (classIds.length === 0) return [];

    const exams = await this.examRepository.find({
      where: { class: { id: In(classIds) } },
      order: { createdAt: 'DESC' },
    });
    if (exams.length === 0) return [];

    const submissions = await this.submissionRepository.find({
      where: {
        student: { id: currentUser.id },
        exam: { id: In(exams.map((e) => e.id)) },
      },
    });
    const submissionByExamId = new Map(submissions.map((s) => [s.exam.id, s]));

    return exams.map((exam) => ({
      ...exam,
      mySubmission: submissionByExamId.get(exam.id) ?? null,
    }));
  }

  async findOne(id: string, currentUser: User) {
    const exam = await this.findExamOrFail(id);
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

    const mySubmission = await this.submissionRepository.findOne({
      where: { exam: { id }, student: { id: currentUser.id } },
    });
    if (!mySubmission) {
      return { ...exam, questions: questionsWithOptions, mySubmission: null };
    }

    const myAnswers = await this.answerRepository.find({
      where: { submission: { id: mySubmission.id } },
      relations: ['question'],
    });
    return {
      ...exam,
      questions: questionsWithOptions,
      mySubmission: { ...mySubmission, answers: myAnswers },
    };
  }

  // ─── Questions ────────────────────────────────────────────────────────────

  async addQuestion(
    examId: string,
    dto: CreateExamQuestionDto,
  ): Promise<ExamQuestion> {
    const exam = await this.findExamOrFail(examId);
    if (
      dto.type === ExamQuestionType.MULTIPLE_CHOICE &&
      !dto.options?.some((o) => o.isCorrect)
    ) {
      throw new BadRequestException(
        'Câu trắc nghiệm phải có ít nhất 1 đáp án đúng',
      );
    }

    const question = this.questionRepository.create({
      exam,
      type: dto.type,
      content: dto.content,
      points: dto.points,
      order: dto.order,
    });
    await this.questionRepository.save(question);

    if (dto.type === ExamQuestionType.MULTIPLE_CHOICE && dto.options) {
      const options = dto.options.map((o) =>
        this.optionRepository.create({
          question,
          content: o.content,
          isCorrect: o.isCorrect,
        }),
      );
      await this.optionRepository.save(options);
    }

    return question;
  }

  // ─── Submission & chấm bài ───────────────────────────────────────────────

  async submit(
    examId: string,
    student: User,
    dto: SubmitExamDto,
  ): Promise<ExamSubmission> {
    const exam = await this.findExamOrFail(examId);

    const existing = await this.submissionRepository.findOne({
      where: { exam: { id: examId }, student: { id: student.id } },
    });
    if (existing)
      throw new ConflictException('Bạn đã nộp bài kiểm tra này rồi');

    const questions = await this.questionRepository.find({
      where: { exam: { id: examId } },
    });
    const questionMap = new Map(questions.map((q) => [q.id, q]));

    const submission = this.submissionRepository.create({
      exam,
      student,
      status: ExamSubmissionStatus.SUBMITTED,
      autoScore: 0,
    });
    await this.submissionRepository.save(submission);

    let autoScore = 0;
    const answers: ExamAnswer[] = [];
    for (const answerDto of dto.answers) {
      const question = questionMap.get(answerDto.questionId);
      if (!question) {
        throw new BadRequestException(
          'Có câu trả lời không thuộc đề kiểm tra này',
        );
      }

      if (question.type === ExamQuestionType.MULTIPLE_CHOICE) {
        const selectedOption = answerDto.selectedOptionId
          ? await this.optionRepository.findOne({
              where: { id: answerDto.selectedOptionId },
            })
          : null;
        const isCorrect = !!selectedOption?.isCorrect;
        const score = isCorrect ? Number(question.points) : 0;
        autoScore += score;
        answers.push(
          this.answerRepository.create({
            submission,
            question,
            selectedOption,
            isCorrect,
            score,
          }),
        );
      } else {
        answers.push(
          this.answerRepository.create({
            submission,
            question,
            essayText: answerDto.essayText ?? '',
            isCorrect: null,
            score: null,
          }),
        );
      }
    }
    await this.answerRepository.save(answers);

    submission.autoScore = autoScore;
    const hasEssay = questions.some((q) => q.type === ExamQuestionType.ESSAY);
    if (!hasEssay) {
      submission.status = ExamSubmissionStatus.GRADED;
      submission.totalScore = autoScore;
      await this.submissionRepository.save(submission);
      await this.applyPointsForGradedSubmission(submission);
    } else {
      submission.status = ExamSubmissionStatus.GRADING;
      await this.submissionRepository.save(submission);
    }

    return submission;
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
    const submission = await this.submissionRepository.findOne({
      where: { id: submissionId, exam: { id: examId } },
    });
    if (!submission) throw new NotFoundException('Không tìm thấy bài nộp');

    const answers = await this.answerRepository.find({
      where: { submission: { id: submissionId } },
      relations: ['question'],
    });
    const answerMap = new Map(answers.map((a) => [a.id, a]));

    for (const scoreDto of dto.scores) {
      const answer = answerMap.get(scoreDto.answerId);
      if (!answer)
        throw new NotFoundException(
          'Có câu trả lời không hợp lệ trong danh sách chấm',
        );
      answer.score = scoreDto.score;
    }
    await this.answerRepository.save(Array.from(answerMap.values()));

    const manualScore = answers
      .filter((a) => a.question.type === ExamQuestionType.ESSAY)
      .reduce((sum, a) => sum + Number(a.score ?? 0), 0);

    submission.manualScore = manualScore;
    submission.totalScore = Number(submission.autoScore) + manualScore;
    submission.status = ExamSubmissionStatus.GRADED;
    submission.gradedBy = admin;
    submission.gradedAt = new Date();
    await this.submissionRepository.save(submission);

    await this.applyPointsForGradedSubmission(submission);
    return submission;
  }

  private async applyPointsForGradedSubmission(
    submission: ExamSubmission,
  ): Promise<void> {
    const exam = submission.exam;
    if (!exam.topics?.length) return;
    const points = exam.topics.map((topic) =>
      this.pointRepository.create({
        user: submission.student,
        topic,
        score: submission.totalScore ?? 0,
        note: `Điểm bài kiểm tra: ${exam.title}`,
      }),
    );
    await this.pointRepository.save(points);
  }
}
