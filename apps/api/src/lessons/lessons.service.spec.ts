import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { ClassesService } from '../classes/classes.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { User, UserRole } from '../users/user.entity';
import { LessonAsset } from './lesson-asset.entity';
import { LessonOpening } from './lesson-opening.entity';
import { Lesson, LessonStatus } from './lesson.entity';
import { LessonsService } from './lessons.service';
import { Word } from './word.entity';

const admin = { id: 'admin-1', role: UserRole.ADMIN } as User;
const student = { id: 'student-1', role: UserRole.STUDENT } as User;

const lessonRow = (overrides: Partial<Lesson> = {}): Lesson =>
  ({
    id: 'hsk1-l01',
    version: '3.0',
    band: 1,
    order: 1,
    title: { vi: 'Xin chào' },
    summary: { vi: 'Bài chào hỏi' },
    content: {
      schemaVersion: 1,
      id: 'hsk1-l01',
      band: 1,
      order: 1,
      blocks: [],
    },
    status: LessonStatus.PUBLISHED,
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  }) as Lesson;

const openingRow = (overrides: Partial<LessonOpening> = {}): LessonOpening =>
  ({
    id: 'opening-1',
    lesson: lessonRow(),
    class: { id: 'class-1', name: 'Lớp A' },
    openedBy: { id: 'admin-1', fullName: 'Admin A' },
    openedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  }) as LessonOpening;

describe('LessonsService', () => {
  let service: LessonsService;
  let lessons: { findOne: jest.Mock; createQueryBuilder: jest.Mock };
  let openings: {
    findOne: jest.Mock;
    find: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
    remove: jest.Mock;
    exist: jest.Mock;
  };
  let classes: { findClassIdsForUser: jest.Mock; classExists: jest.Mock };

  function queryBuilder(rows: Lesson[]) {
    const qb: Record<string, jest.Mock> = {};
    for (const name of [
      'where',
      'orderBy',
      'addOrderBy',
      'innerJoin',
      'distinct',
    ]) {
      qb[name] = jest.fn(() => qb);
    }
    qb.getMany = jest.fn().mockResolvedValue(rows);
    return qb;
  }

  beforeEach(async () => {
    lessons = {
      findOne: jest.fn().mockResolvedValue(lessonRow()),
      createQueryBuilder: jest.fn(() => queryBuilder([lessonRow()])),
    };
    openings = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      save: jest.fn((o: object) =>
        Promise.resolve({ id: 'opening-new', ...o }),
      ),
      create: jest.fn((data: object) => ({ ...data })),
      remove: jest.fn().mockResolvedValue(undefined),
      exist: jest.fn().mockResolvedValue(false),
    };
    classes = {
      findClassIdsForUser: jest.fn().mockResolvedValue([]),
      classExists: jest.fn().mockResolvedValue({ id: 'class-1' }),
    };

    const module = await Test.createTestingModule({
      providers: [
        LessonsService,
        { provide: getRepositoryToken(Lesson), useValue: lessons },
        { provide: getRepositoryToken(Word), useValue: {} },
        { provide: getRepositoryToken(LessonAsset), useValue: {} },
        { provide: getRepositoryToken(LessonOpening), useValue: openings },
        { provide: CloudinaryService, useValue: {} },
        { provide: ClassesService, useValue: classes },
      ],
    }).compile();
    service = module.get(LessonsService);
  });

  describe('openForClass', () => {
    it('bài không tồn tại → 404, không đụng tới lớp hay bảng mở', async () => {
      lessons.findOne.mockResolvedValueOnce(null);
      await expect(
        service.openForClass('hsk1-l01', 'class-1', admin),
      ).rejects.toThrow(NotFoundException);
      expect(classes.classExists).not.toHaveBeenCalled();
    });

    it('lớp không tồn tại → 404 (từ ClassesService.classExists)', async () => {
      classes.classExists.mockRejectedValueOnce(
        new NotFoundException('Không tìm thấy lớp học'),
      );
      await expect(
        service.openForClass('hsk1-l01', 'class-1', admin),
      ).rejects.toThrow(NotFoundException);
      expect(openings.save).not.toHaveBeenCalled();
    });

    it('chưa mở thì tạo mới, gắn đúng admin đã mở', async () => {
      openings.findOne
        .mockResolvedValueOnce(null) // kiểm tồn tại
        .mockResolvedValueOnce(openingRow()); // tải lại đầy đủ sau khi lưu
      const row = await service.openForClass('hsk1-l01', 'class-1', admin);
      expect(openings.create).toHaveBeenCalledWith(
        expect.objectContaining({ openedBy: admin }),
      );
      expect(openings.save).toHaveBeenCalled();
      expect(row).toEqual({
        classId: 'class-1',
        className: 'Lớp A',
        openedAt: '2026-01-01T00:00:00.000Z',
        openedByName: 'Admin A',
      });
    });

    it('đã mở sẵn thì KHÔNG tạo dòng mới (mở lại là no-op)', async () => {
      openings.findOne.mockResolvedValue(openingRow());
      await service.openForClass('hsk1-l01', 'class-1', admin);
      expect(openings.save).not.toHaveBeenCalled();
      expect(openings.create).not.toHaveBeenCalled();
    });
  });

  describe('closeForClass', () => {
    it('chưa từng mở → 404', async () => {
      openings.findOne.mockResolvedValueOnce(null);
      await expect(
        service.closeForClass('hsk1-l01', 'class-1'),
      ).rejects.toThrow(NotFoundException);
      expect(openings.remove).not.toHaveBeenCalled();
    });

    it('đã mở thì xoá dòng mở', async () => {
      const existing = openingRow();
      openings.findOne.mockResolvedValueOnce(existing);
      const result = await service.closeForClass('hsk1-l01', 'class-1');
      expect(openings.remove).toHaveBeenCalledWith(existing);
      expect(result.message).toContain('Đã đóng');
    });
  });

  describe('index', () => {
    it('admin thấy mọi bài đã đăng, không lọc theo lớp', async () => {
      const result = await service.index(admin);
      expect(classes.findClassIdsForUser).not.toHaveBeenCalled();
      expect(result.levels).toHaveLength(1);
      expect(result.levels[0].lessons[0].id).toBe('hsk1-l01');
    });

    it('tách HSK 2.0 và 3.0 thành hai mức riêng dù cùng band; 3.0 đứng trước', async () => {
      const qb = queryBuilder([
        lessonRow({
          id: 'hsk1-v2-l01',
          version: '2.0',
          title: { vi: 'Bản 2.0' },
        }),
        lessonRow(),
      ]);
      lessons.createQueryBuilder.mockReturnValueOnce(qb);
      const result = await service.index(admin);
      expect(result.levels.map((l) => [l.version, l.band])).toEqual([
        ['3.0', 1],
        ['2.0', 1],
      ]);
      expect(result.levels[1].title.vi).toBe('HSK 1 (2.0) · Sơ cấp');
      expect(result.levels[1].lessons[0].version).toBe('2.0');
    });

    it('học sinh không thuộc lớp nào → mục lục rỗng, không thật sự truy vấn bảng bài', async () => {
      classes.findClassIdsForUser.mockResolvedValueOnce([]);
      const qb = queryBuilder([lessonRow()]);
      lessons.createQueryBuilder.mockReturnValueOnce(qb);
      const result = await service.index(student);
      expect(result).toEqual({ levels: [] });
      expect(qb.getMany).not.toHaveBeenCalled();
    });

    it('học sinh thuộc lớp → lọc theo lớp đã mở qua innerJoin + distinct', async () => {
      classes.findClassIdsForUser.mockResolvedValueOnce(['class-1']);
      const qb = queryBuilder([lessonRow()]);
      lessons.createQueryBuilder.mockReturnValueOnce(qb);
      const result = await service.index(student);
      expect(qb.innerJoin).toHaveBeenCalledWith(
        'lesson_openings',
        'lo',
        expect.stringContaining('lo.class_id IN'),
        { classIds: ['class-1'] },
      );
      expect(qb.distinct).toHaveBeenCalledWith(true);
      expect(result.levels[0].lessons[0].id).toBe('hsk1-l01');
    });
  });

  describe('getLesson', () => {
    it('admin luôn thấy bài đã đăng, không kiểm tra lớp', async () => {
      const content = await service.getLesson('hsk1-l01', admin, false);
      expect(content).toEqual(lessonRow().content);
      expect(classes.findClassIdsForUser).not.toHaveBeenCalled();
    });

    it('học sinh thuộc lớp đã mở → thấy bài', async () => {
      classes.findClassIdsForUser.mockResolvedValueOnce(['class-1']);
      openings.exist.mockResolvedValueOnce(true);
      const content = await service.getLesson('hsk1-l01', student, false);
      expect(content).toEqual(lessonRow().content);
    });

    it('học sinh không thuộc lớp nào đã mở bài → 404', async () => {
      classes.findClassIdsForUser.mockResolvedValueOnce([]);
      await expect(
        service.getLesson('hsk1-l01', student, false),
      ).rejects.toThrow(NotFoundException);
      expect(openings.exist).not.toHaveBeenCalled();
    });

    it('học sinh thuộc lớp nhưng lớp đó chưa được mở bài → 404', async () => {
      classes.findClassIdsForUser.mockResolvedValueOnce(['class-1']);
      openings.exist.mockResolvedValueOnce(false);
      await expect(
        service.getLesson('hsk1-l01', student, false),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
