import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ExamsService } from './exams.service';
import { Exam } from './exam.entity';
import { ExamQuestion, ExamQuestionType } from './exam-question.entity';
import { ExamQuestionOption } from './exam-question-option.entity';
import { ExamSubmission, ExamSubmissionStatus } from './exam-submission.entity';
import { ExamAnswer } from './exam-answer.entity';
import { ExamAttemptGrant } from './exam-attempt-grant.entity';
import { Topic } from '../points/topic.entity';
import { User, UserRole } from '../users/user.entity';
import { ClassesService } from '../classes/classes.service';

const student = { id: 'stu-1', role: UserRole.STUDENT } as User;
const admin = { id: 'adm-1', role: UserRole.ADMIN } as User;
const topic = { id: 't1' } as Topic;
const baseExam = {
  id: 'ex-1',
  title: 'Giữa kỳ',
  class: { id: 'c1' },
  topics: [topic],
  maxAttempts: 1,
  openAt: null,
  closeAt: null,
} as unknown as Exam;

const mcQuestion = {
  id: 'q1',
  type: ExamQuestionType.MULTIPLE_CHOICE,
  points: 10,
} as ExamQuestion;
const essayQuestion = {
  id: 'q2',
  type: ExamQuestionType.ESSAY,
  points: 5,
} as ExamQuestion;
const rightOption = {
  id: 'o1',
  isCorrect: true,
  question: { id: 'q1' },
} as ExamQuestionOption;
const wrongOption = {
  id: 'o2',
  isCorrect: false,
  question: { id: 'q1' },
} as ExamQuestionOption;

/**
 * EntityManager giả: ghi lại mọi thứ được `save` (kèm tên entity), `findOne` trả theo tên entity,
 * `createQueryBuilder` trả chuỗi gọi giả với `getRawOne` cấu hình được.
 */
function fakeManager() {
  const saved: { entity: string; value: Record<string, unknown> }[] = [];
  const findOneResults: Record<string, unknown> = {};
  const rawOne: { value: unknown } = { value: { best: null, max: null } };
  const qb: Record<string, jest.Mock> = {};
  for (const name of ['select', 'where', 'andWhere']) {
    qb[name] = jest.fn(() => qb);
  }
  qb.getRawOne = jest.fn(() => Promise.resolve(rawOne.value));

  const em = {
    query: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn((entity: { name: string }, data: object) => ({
      __entity: entity.name,
      ...data,
    })),
    save: jest.fn((value: unknown) => {
      const items = Array.isArray(value) ? value : [value];
      for (const item of items) {
        const record = item as Record<string, unknown>;
        saved.push({ entity: String(record.__entity), value: record });
      }
      // Giống TypeORM: cột sinh tự động (id) được điền sau khi lưu.
      if (!Array.isArray(value)) {
        (value as Record<string, unknown>).id ??= `new-${saved.length}`;
      }
      return Promise.resolve(value);
    }),
    findOne: jest.fn((entity: { name: string }) =>
      Promise.resolve(findOneResults[entity.name] ?? null),
    ),
    find: jest.fn().mockResolvedValue([]),
    createQueryBuilder: jest.fn(() => qb),
  };
  return {
    em,
    saved,
    qb,
    findOneResults,
    setRaw: (value: unknown) => (rawOne.value = value),
    of: (name: string) => saved.filter((s) => s.entity === name),
  };
}

describe('ExamsService', () => {
  let service: ExamsService;
  let examRepo: {
    findOne: jest.Mock;
    findAndCount: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let questionRepo: { find: jest.Mock };
  let optionRepo: { find: jest.Mock };
  let submissionRepo: { find: jest.Mock; count: jest.Mock };
  let grantRepo: { find: jest.Mock; findOne: jest.Mock };
  let topicRepo: { find: jest.Mock };
  let classes: {
    findClassIdsForUser: jest.Mock;
    findStudentIds: jest.Mock;
    classExists: jest.Mock;
  };
  let dataSource: { transaction: jest.Mock; query: jest.Mock };
  let manager: ReturnType<typeof fakeManager>;
  let exam: Exam;

  beforeEach(async () => {
    manager = fakeManager();
    exam = { ...baseExam };
    examRepo = {
      findOne: jest.fn().mockImplementation(() => Promise.resolve(exam)),
      findAndCount: jest.fn(),
      create: jest.fn((data: object) => ({ ...data })),
      save: jest.fn((e: unknown) => Promise.resolve(e)),
    };
    questionRepo = { find: jest.fn().mockResolvedValue([mcQuestion]) };
    optionRepo = {
      find: jest.fn().mockResolvedValue([rightOption, wrongOption]),
    };
    submissionRepo = {
      find: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    };
    grantRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
    };
    topicRepo = { find: jest.fn().mockResolvedValue([topic]) };
    classes = {
      findClassIdsForUser: jest.fn().mockResolvedValue(['c1']),
      findStudentIds: jest.fn().mockResolvedValue(['stu-1']),
      classExists: jest.fn().mockResolvedValue({ id: 'c1' }),
    };
    dataSource = {
      transaction: jest.fn((cb: (em: unknown) => unknown) => cb(manager.em)),
      query: jest.fn(),
    };

    const module = await Test.createTestingModule({
      providers: [
        ExamsService,
        { provide: getRepositoryToken(Exam), useValue: examRepo },
        { provide: getRepositoryToken(ExamQuestion), useValue: questionRepo },
        {
          provide: getRepositoryToken(ExamQuestionOption),
          useValue: optionRepo,
        },
        {
          provide: getRepositoryToken(ExamSubmission),
          useValue: submissionRepo,
        },
        {
          provide: getRepositoryToken(ExamAnswer),
          useValue: { find: jest.fn() },
        },
        { provide: getRepositoryToken(ExamAttemptGrant), useValue: grantRepo },
        { provide: getRepositoryToken(Topic), useValue: topicRepo },
        { provide: getRepositoryToken(User), useValue: {} },
        { provide: ClassesService, useValue: classes },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();
    service = module.get(ExamsService);
  });

  describe('submit', () => {
    const goodAnswers = {
      answers: [{ questionId: 'q1', selectedOptionId: 'o1' }],
    };

    it('nộp đúng: ghi bản nộp (lượt 1) + đáp án + điểm trong MỘT transaction; chấm xong ngay khi không có tự luận', async () => {
      const result = await service.submit('ex-1', student, goodAnswers);

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        status: ExamSubmissionStatus.GRADED,
        attemptNumber: 1,
        autoScore: 10,
        totalScore: 10,
      });
      expect(manager.of('ExamAnswer')).toHaveLength(1);
      expect(manager.of('Point')).toHaveLength(1); // 1 topic → 1 dòng điểm
      expect(manager.of('Point')[0].value).toMatchObject({
        score: 10,
        exam,
      });
    });

    it('có câu tự luận: chuyển sang chờ chấm và CHƯA ghi điểm vào bảng điểm', async () => {
      questionRepo.find.mockResolvedValue([mcQuestion, essayQuestion]);
      const result = await service.submit('ex-1', student, {
        answers: [
          { questionId: 'q1', selectedOptionId: 'o1' },
          { questionId: 'q2', essayText: 'abc' },
        ],
      });
      expect(result.status).toBe(ExamSubmissionStatus.GRADING);
      expect(result.totalScore).toBeNull();
      expect(manager.of('Point')).toHaveLength(0);
    });

    it.each([
      ['câu không thuộc đề', { answers: [{ questionId: 'zzz' }] }],
      [
        'đáp án của câu khác',
        { answers: [{ questionId: 'q1', selectedOptionId: 'other' }] },
      ],
      [
        'câu trả lời trùng',
        {
          answers: [
            { questionId: 'q1', selectedOptionId: 'o1' },
            { questionId: 'q1', selectedOptionId: 'o1' },
          ],
        },
      ],
    ])(
      'bài làm sai (%s) bị từ chối TRƯỚC khi mở transaction — không để lại bản nộp rỗng',
      async (_name, dto) => {
        await expect(service.submit('ex-1', student, dto)).rejects.toThrow(
          BadRequestException,
        );
        expect(dataSource.transaction).not.toHaveBeenCalled();
        expect(manager.saved).toHaveLength(0);
      },
    );

    it('học sinh không thuộc lớp của đề → 403, không ghi gì', async () => {
      classes.findClassIdsForUser.mockResolvedValue(['lop-khac']);
      await expect(
        service.submit('ex-1', student, goodAnswers),
      ).rejects.toThrow(ForbiddenException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('admin không được nộp bài; đề không tồn tại → 404', async () => {
      await expect(service.submit('ex-1', admin, goodAnswers)).rejects.toThrow(
        ForbiddenException,
      );
      examRepo.findOne.mockResolvedValue(null);
      await expect(
        service.submit('ex-1', student, goodAnswers),
      ).rejects.toThrow(NotFoundException);
    });

    it('khoá advisory theo (đề, học sinh) được lấy TRƯỚC khi đếm lượt', async () => {
      await service.submit('ex-1', student, goodAnswers);
      expect(manager.em.query.mock.invocationCallOrder[0]).toBeLessThan(
        manager.em.count.mock.invocationCallOrder[0],
      );
      expect((manager.em.query.mock.calls as unknown[][])[0][1]).toEqual([
        `exam-submit:ex-1:${student.id}`,
      ]);
    });

    it('vi phạm UNIQUE của DB (đua) → 409 thay vì 500', async () => {
      manager.em.save.mockRejectedValueOnce({ driverError: { code: '23505' } });
      await expect(
        service.submit('ex-1', student, goodAnswers),
      ).rejects.toThrow(ConflictException);
    });

    describe('lượt làm bài', () => {
      it('maxAttempts = 1 và đã nộp → 409 "hết lượt", không ghi thêm', async () => {
        manager.em.count.mockResolvedValue(1);
        await expect(
          service.submit('ex-1', student, goodAnswers),
        ).rejects.toThrow('hết lượt');
        expect(manager.saved).toHaveLength(0);
      });

      it('maxAttempts = 3, đã nộp 2 → nộp được, đây là lượt số 3', async () => {
        exam.maxAttempts = 3;
        manager.em.count.mockResolvedValue(2);
        const result = await service.submit('ex-1', student, goodAnswers);
        expect(result.attemptNumber).toBe(3);
      });

      it('dùng hết lượt thường thì lượt kế tiếp bị chặn', async () => {
        exam.maxAttempts = 3;
        manager.em.count.mockResolvedValue(3);
        await expect(
          service.submit('ex-1', student, goodAnswers),
        ).rejects.toThrow(ConflictException);
      });

      it('được admin cấp thêm 1 lượt → nộp thêm được (lượt 2)', async () => {
        manager.em.count.mockResolvedValue(1);
        manager.findOneResults['ExamAttemptGrant'] = { extraAttempts: 1 };
        const result = await service.submit('ex-1', student, goodAnswers);
        expect(result.attemptNumber).toBe(2);
      });
    });

    describe('cửa sổ thời gian', () => {
      const day = 86_400_000;
      it('đề chưa mở → 403', async () => {
        exam.openAt = new Date(Date.now() + day);
        await expect(
          service.submit('ex-1', student, goodAnswers),
        ).rejects.toThrow('chưa mở');
      });

      it('đề đã đóng → 403', async () => {
        exam.closeAt = new Date(Date.now() - day);
        await expect(
          service.submit('ex-1', student, goodAnswers),
        ).rejects.toThrow('đã đóng');
      });

      it('đề đã đóng nhưng học sinh được mở lại → nộp được (dù chưa dùng lượt nào)', async () => {
        exam.closeAt = new Date(Date.now() - day);
        manager.findOneResults['ExamAttemptGrant'] = { extraAttempts: 1 };
        const result = await service.submit('ex-1', student, goodAnswers);
        expect(result.attemptNumber).toBe(1);
      });

      it('trong cửa sổ → nộp được', async () => {
        exam.openAt = new Date(Date.now() - day);
        exam.closeAt = new Date(Date.now() + day);
        await expect(
          service.submit('ex-1', student, goodAnswers),
        ).resolves.toBeDefined();
      });
    });

    describe('điểm = lượt cao nhất', () => {
      it('lượt đầu: tạo 1 dòng điểm gắn với đề', async () => {
        manager.setRaw({ best: '10' });
        await service.submit('ex-1', student, goodAnswers);
        expect(manager.of('Point')).toHaveLength(1);
      });

      it('lượt sau CAO hơn: cập nhật dòng điểm cũ, KHÔNG thêm dòng', async () => {
        exam.maxAttempts = 2;
        manager.em.count.mockResolvedValue(1);
        manager.findOneResults['Point'] = { __entity: 'Point', score: '4.00' };
        manager.setRaw({ best: '10' });
        await service.submit('ex-1', student, goodAnswers);
        const points = manager.of('Point');
        expect(points).toHaveLength(1);
        expect(points[0].value).toMatchObject({ score: 10 });
      });

      it('lượt sau THẤP hơn: điểm cao nhất được giữ nguyên, không ghi gì vào bảng điểm', async () => {
        exam.maxAttempts = 2;
        manager.em.count.mockResolvedValue(1);
        manager.findOneResults['Point'] = { __entity: 'Point', score: '10.00' };
        manager.setRaw({ best: '10' }); // MAX(...) vẫn là điểm lượt cũ
        await service.submit('ex-1', student, {
          answers: [{ questionId: 'q1', selectedOptionId: 'o2' }],
        });
        expect(manager.of('Point')).toHaveLength(0);
      });
    });
  });

  describe('create / update', () => {
    const base = { title: 'Đề', classId: 'c1', topicIds: ['t1'] };

    it('mặc định 1 lượt; nhận maxAttempts do giáo viên đặt', async () => {
      await service.create(base, admin);
      expect(examRepo.save).toHaveBeenLastCalledWith(
        expect.objectContaining({ maxAttempts: 1 }),
      );
      await service.create({ ...base, maxAttempts: 3 }, admin);
      expect(examRepo.save).toHaveBeenLastCalledWith(
        expect.objectContaining({ maxAttempts: 3 }),
      );
    });

    it('closeAt không sau openAt → 400', async () => {
      await expect(
        service.create(
          {
            ...base,
            openAt: '2026-09-02T00:00:00Z',
            closeAt: '2026-09-01T00:00:00Z',
          },
          admin,
        ),
      ).rejects.toThrow('sau thời điểm mở');
    });

    it('cập nhật một phần vẫn kiểm tra cửa sổ theo giá trị đang lưu', async () => {
      exam.openAt = new Date('2026-09-10T00:00:00Z');
      await expect(
        service.update('ex-1', { closeAt: '2026-09-01T00:00:00Z' }),
      ).rejects.toThrow('sau thời điểm mở');
    });

    it('gửi null để xoá giới hạn thời gian', async () => {
      exam.openAt = new Date('2026-09-10T00:00:00Z');
      exam.closeAt = new Date('2026-09-11T00:00:00Z');
      const updated = await service.update('ex-1', {
        openAt: null,
        closeAt: null,
      });
      expect(updated.openAt).toBeNull();
      expect(updated.closeAt).toBeNull();
    });

    it('đổi lớp khi đề đã có bài nộp → 409; chưa có thì đổi được', async () => {
      submissionRepo.count.mockResolvedValue(2);
      await expect(service.update('ex-1', { classId: 'c2' })).rejects.toThrow(
        ConflictException,
      );
      submissionRepo.count.mockResolvedValue(0);
      await expect(
        service.update('ex-1', { classId: 'c2' }),
      ).resolves.toBeDefined();
    });
  });

  describe('findAll', () => {
    const page = { page: 1, limit: 10 };

    it('admin: trả nguyên trang, không gắn trạng thái lượt', async () => {
      examRepo.findAndCount.mockResolvedValue([[exam], 1]);
      const result = await service.findAll(page, admin);
      expect(result).toEqual({ items: [exam], total: 1, page: 1, limit: 10 });
    });

    it('học sinh không thuộc lớp nào → trang rỗng, không truy vấn đề', async () => {
      classes.findClassIdsForUser.mockResolvedValue([]);
      const result = await service.findAll(page, student);
      expect(result.items).toEqual([]);
      expect(examRepo.findAndCount).not.toHaveBeenCalled();
    });

    it('học sinh lọc theo lớp mình KHÔNG thuộc → trang rỗng', async () => {
      const result = await service.findAll(
        { ...page, classId: 'lop-khac' },
        student,
      );
      expect(result.total).toBe(0);
      expect(examRepo.findAndCount).not.toHaveBeenCalled();
    });

    it('học sinh: mỗi đề kèm số lượt đã dùng/được phép, điểm cao nhất và availability', async () => {
      exam.maxAttempts = 2;
      examRepo.findAndCount.mockResolvedValue([[exam], 1]);
      submissionRepo.find.mockResolvedValue([
        {
          exam: { id: 'ex-1' },
          attemptNumber: 1,
          status: ExamSubmissionStatus.GRADED,
          totalScore: '7.00',
        },
      ]);
      grantRepo.find.mockResolvedValue([
        { exam: { id: 'ex-1' }, extraAttempts: 1 },
      ]);
      const { items } = await service.findAll(page, student);
      expect(items[0]).toMatchObject({
        attemptsUsed: 1,
        attemptsAllowed: 3,
        bestScore: 7,
        availability: 'open',
      });
    });
  });

  describe('reopen', () => {
    it('học sinh không thuộc lớp của đề → 400, không cấp lượt', async () => {
      classes.findStudentIds.mockResolvedValue(['nguoi-khac']);
      await expect(service.reopen('ex-1', 'stu-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(dataSource.query).not.toHaveBeenCalled();
    });

    it('cộng thêm đúng 1 lượt bằng một câu upsert nguyên tử và trả về số lượt', async () => {
      dataSource.query.mockResolvedValue([{ extra_attempts: 2 }]);
      submissionRepo.count.mockResolvedValue(1);
      const result = await service.reopen('ex-1', 'stu-1');
      expect(dataSource.query).toHaveBeenCalledTimes(1);
      const reopenCall = dataSource.query.mock.calls as [string, unknown[]][];
      expect(reopenCall[0][0]).toContain('ON CONFLICT');
      expect(reopenCall[0][1]).toEqual(['ex-1', 'stu-1']);
      expect(result).toEqual({ attemptsUsed: 1, attemptsAllowed: 3 }); // maxAttempts 1 + 2 cấp thêm
    });
  });

  describe('findOne', () => {
    it('học sinh không thuộc lớp → 403 (không lộ nội dung đề)', async () => {
      classes.findClassIdsForUser.mockResolvedValue([]);
      await expect(service.findOne('ex-1', student)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('admin xem được đề của mọi lớp', async () => {
      questionRepo.find = jest.fn().mockResolvedValue([]);
      await expect(service.findOne('ex-1', admin)).resolves.toMatchObject({
        id: 'ex-1',
      });
      expect(classes.findClassIdsForUser).not.toHaveBeenCalled();
    });
  });

  describe('addQuestion', () => {
    const base = {
      type: ExamQuestionType.MULTIPLE_CHOICE,
      content: 'Q?',
      points: 1,
      order: 1,
    };

    it.each([
      [
        'không có đáp án đúng',
        [
          { content: 'a', isCorrect: false },
          { content: 'b', isCorrect: false },
        ],
      ],
      [
        'nhiều hơn 1 đáp án đúng',
        [
          { content: 'a', isCorrect: true },
          { content: 'b', isCorrect: true },
        ],
      ],
    ])('trắc nghiệm %s → 400 và không mở transaction', async (_n, options) => {
      await expect(
        service.addQuestion('ex-1', { ...base, options }),
      ).rejects.toThrow('đúng 1 đáp án đúng');
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('ghi câu hỏi và các lựa chọn cùng một transaction', async () => {
      await service.addQuestion('ex-1', {
        ...base,
        options: [
          { content: 'a', isCorrect: true },
          { content: 'b', isCorrect: false },
        ],
      });
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(manager.of('ExamQuestion')).toHaveLength(1);
      expect(manager.of('ExamQuestionOption')).toHaveLength(2);
    });

    it('câu tự luận không cần đáp án', async () => {
      await service.addQuestion('ex-1', {
        type: ExamQuestionType.ESSAY,
        content: 'Viết',
        points: 5,
        order: 2,
      });
      expect(manager.of('ExamQuestionOption')).toHaveLength(0);
    });
  });

  describe('addQuestionsBulk', () => {
    const mc = (correct: number) => ({
      type: ExamQuestionType.MULTIPLE_CHOICE,
      content: 'Q',
      points: 1,
      options: [
        { content: 'a', isCorrect: correct === 1 },
        { content: 'b', isCorrect: correct === 2 },
      ],
    });

    it('một câu sai → 400 kèm chỉ số dòng của TẤT CẢ câu sai, KHÔNG ghi câu nào', async () => {
      const bad = {
        ...mc(1),
        options: [
          { content: 'a', isCorrect: false },
          { content: 'b', isCorrect: false },
        ],
      };
      const promise = service.addQuestionsBulk('ex-1', {
        questions: [mc(1), bad, mc(2), bad],
      });
      await expect(promise).rejects.toMatchObject({
        response: {
          errors: [
            { index: 2, message: 'Câu trắc nghiệm phải có đúng 1 đáp án đúng' },
            { index: 4, message: 'Câu trắc nghiệm phải có đúng 1 đáp án đúng' },
          ],
        },
      });
      expect(dataSource.transaction).not.toHaveBeenCalled();
      expect(manager.saved).toHaveLength(0);
    });

    it('order bỏ trống thì nối tiếp sau câu cuối hiện có; order tường minh được giữ', async () => {
      manager.setRaw({ max: 5 });
      const result = await service.addQuestionsBulk('ex-1', {
        questions: [mc(1), mc(2), { ...mc(1), order: 20 }, mc(2)],
      });
      expect(result.created).toBe(4);
      const orders = manager.of('ExamQuestion').map((q) => q.value.order);
      expect(orders).toEqual([6, 7, 20, 21]);
      expect(manager.of('ExamQuestionOption')).toHaveLength(8);
    });

    it('đề chưa có câu nào: bắt đầu từ 1', async () => {
      manager.setRaw({ max: null });
      await service.addQuestionsBulk('ex-1', { questions: [mc(1), mc(2)] });
      expect(manager.of('ExamQuestion').map((q) => q.value.order)).toEqual([
        1, 2,
      ]);
    });
  });

  describe('grade', () => {
    const submission = (status = ExamSubmissionStatus.GRADING) =>
      ({
        id: 's1',
        status,
        autoScore: '10.00',
        student,
        exam: baseExam,
      }) as unknown as ExamSubmission;
    const essayAnswer = (score: number | null = null) =>
      ({ id: 'a2', score, question: essayQuestion }) as unknown as ExamAnswer;
    const mcAnswer = {
      id: 'a1',
      score: 10,
      question: mcQuestion,
    } as unknown as ExamAnswer;

    function withData(sub: ExamSubmission | null, answers: ExamAnswer[]) {
      manager.findOneResults['ExamSubmission'] = sub;
      manager.em.find.mockResolvedValue(answers);
    }

    it('chấm tự luận: tính tổng, chuyển sang graded, ghi điểm đúng 1 dòng', async () => {
      withData(submission(), [mcAnswer, essayAnswer()]);
      manager.setRaw({ best: '14' });
      const result = await service.grade('ex-1', 's1', admin, {
        scores: [{ answerId: 'a2', score: 4 }],
      });
      expect(result).toMatchObject({
        status: ExamSubmissionStatus.GRADED,
        manualScore: 4,
        totalScore: 14,
      });
      expect(manager.of('Point')).toHaveLength(1);
    });

    it('khoá advisory theo (đề, học sinh) được lấy TRƯỚC khi đọc điểm cao nhất và dòng điểm hiện có', async () => {
      // Hồi quy của lỗi đua thật: hai admin chấm đồng thời hai lượt của cùng một học sinh → dòng điểm trùng.
      withData(submission(), [mcAnswer, essayAnswer()]);
      manager.setRaw({ best: '14' });
      await service.grade('ex-1', 's1', admin, {
        scores: [{ answerId: 'a2', score: 4 }],
      });
      const calls = manager.em.query.mock.calls as unknown[][];
      const lock = calls.findIndex(([sql]) =>
        String(sql).includes('pg_advisory_xact_lock'),
      );
      expect(lock).toBeGreaterThanOrEqual(0);
      expect(calls[lock][1]).toEqual([
        `exam-points:${baseExam.id}:${student.id}`,
      ]);
      expect(manager.em.query.mock.invocationCallOrder[lock]).toBeLessThan(
        manager.qb.getRawOne.mock.invocationCallOrder[0],
      );
      expect(manager.em.query.mock.invocationCallOrder[lock]).toBeLessThan(
        manager.em.findOne.mock.invocationCallOrder.at(-1)!,
      );
    });

    it('chấm lại bài ĐÃ chấm (sửa điểm): điểm trong bảng điểm được cập nhật, không sinh dòng mới', async () => {
      withData(submission(ExamSubmissionStatus.GRADED), [
        mcAnswer,
        essayAnswer(5),
      ]);
      manager.findOneResults['Point'] = { __entity: 'Point', score: '15.00' };
      manager.setRaw({ best: '12' }); // sau khi hạ điểm, điểm cao nhất còn 12
      await service.grade('ex-1', 's1', admin, {
        scores: [{ answerId: 'a2', score: 2 }],
      });
      const points = manager.of('Point');
      expect(points).toHaveLength(1);
      expect(points[0].value).toMatchObject({ score: 12 });
    });

    it('bài chưa sẵn sàng chấm (submitted) → 400', async () => {
      withData(submission(ExamSubmissionStatus.SUBMITTED), [essayAnswer()]);
      await expect(
        service.grade('ex-1', 's1', admin, {
          scores: [{ answerId: 'a2', score: 4 }],
        }),
      ).rejects.toThrow('chưa sẵn sàng');
    });

    it('điểm vượt điểm tối đa của câu → 400', async () => {
      withData(submission(), [essayAnswer()]);
      await expect(
        service.grade('ex-1', 's1', admin, {
          scores: [{ answerId: 'a2', score: 5.01 }],
        }),
      ).rejects.toThrow('vượt quá');
    });

    it('không chấm tay câu trắc nghiệm', async () => {
      withData(submission(), [mcAnswer, essayAnswer()]);
      await expect(
        service.grade('ex-1', 's1', admin, {
          scores: [{ answerId: 'a1', score: 0 }],
        }),
      ).rejects.toThrow('tự luận');
    });

    it('còn câu tự luận chưa chấm → 400', async () => {
      withData(submission(), [essayAnswer(null)]);
      await expect(
        service.grade('ex-1', 's1', admin, {
          scores: [{ answerId: 'a1', score: 1 }],
        }),
      ).rejects.toThrow();
    });

    it('answerId lạ → 404; bài không tồn tại → 404', async () => {
      withData(submission(), [essayAnswer()]);
      await expect(
        service.grade('ex-1', 's1', admin, {
          scores: [{ answerId: 'ghost', score: 1 }],
        }),
      ).rejects.toThrow(NotFoundException);
      withData(null, []);
      await expect(
        service.grade('ex-1', 'nope', admin, {
          scores: [{ answerId: 'a2', score: 1 }],
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
