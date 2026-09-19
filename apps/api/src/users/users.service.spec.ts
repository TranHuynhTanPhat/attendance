import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service';
import { User, UserRole } from './user.entity';

describe('UsersService', () => {
  let service: UsersService;
  let repo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
    createQueryBuilder: jest.Mock;
  };

  beforeEach(async () => {
    repo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((data: object) => ({ ...data })),
      save: jest.fn((u: object) => Promise.resolve({ id: 'new-1', ...u })),
      update: jest.fn().mockResolvedValue({ affected: 0 }),
      createQueryBuilder: jest.fn(),
    };
    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: repo },
      ],
    }).compile();
    service = module.get(UsersService);
  });

  describe('createStudent', () => {
    it('sinh mật khẩu tạm, chỉ lưu bản BĂM, trả bản rõ đúng một lần; vai trò luôn là student', async () => {
      const { user, temporaryPassword } = await service.createStudent({
        fullName: 'Nguyen Van A',
        email: 'a@x.vn',
      });

      expect(temporaryPassword).toHaveLength(12);
      const stored = (
        repo.create.mock.calls[0] as [Record<string, unknown>]
      )[0];
      expect(stored.password).not.toBe(temporaryPassword);
      await expect(
        bcrypt.compare(temporaryPassword, stored.password as string),
      ).resolves.toBe(true);
      expect(stored.role).toBe(UserRole.STUDENT);
      expect(user.id).toBe('new-1');
    });

    it('mỗi học sinh một mật khẩu khác nhau', async () => {
      const a = await service.createStudent({ fullName: 'A', email: 'a@x.vn' });
      const b = await service.createStudent({ fullName: 'B', email: 'b@x.vn' });
      expect(a.temporaryPassword).not.toBe(b.temporaryPassword);
    });

    it('email đã dùng → 409 và KHÔNG có mật khẩu nào được trả về', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 'existing' });
      await expect(
        service.createStudent({ fullName: 'A', email: 'a@x.vn' }),
      ).rejects.toThrow(ConflictException);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    function queryBuilder(result: [User[], number]) {
      const qb: Record<string, jest.Mock> = {};
      for (const name of [
        'orderBy',
        'addOrderBy',
        'skip',
        'take',
        'andWhere',
      ]) {
        qb[name] = jest.fn(() => qb);
      }
      qb.getManyAndCount = jest.fn().mockResolvedValue(result);
      repo.createQueryBuilder.mockReturnValue(qb);
      return qb;
    }

    it('phân trang, không lọc khi không có role/search', async () => {
      const qb = queryBuilder([[], 0]);
      const result = await service.findAll({ page: 3, limit: 20 });
      expect(qb.skip).toHaveBeenCalledWith(40);
      expect(qb.take).toHaveBeenCalledWith(20);
      expect(qb.andWhere).not.toHaveBeenCalled();
      expect(result).toEqual({ items: [], total: 0, page: 3, limit: 20 });
    });

    it('lọc theo vai trò và tìm theo tên/email (không phân biệt hoa thường)', async () => {
      const qb = queryBuilder([[], 0]);
      await service.findAll({
        page: 1,
        limit: 10,
        role: UserRole.ADMIN,
        search: 'an',
      });
      expect(qb.andWhere).toHaveBeenCalledWith('u.role = :role', {
        role: UserRole.ADMIN,
      });
      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('ILIKE'),
        { search: '%an%' },
      );
    });
  });

  describe('clearExpiredResetTokens', () => {
    it('xoá token quên mật khẩu đã hết hạn và trả về số dòng đã dọn', async () => {
      repo.update.mockResolvedValue({ affected: 3 });
      await expect(service.clearExpiredResetTokens()).resolves.toBe(3);
      const [criteria, patch] = repo.update.mock.calls[0] as [
        Record<string, unknown>,
        Record<string, unknown>,
      ];
      expect(criteria).toHaveProperty('resetPasswordExpiresAt');
      expect(patch).toEqual({
        resetPasswordTokenHash: null,
        resetPasswordExpiresAt: null,
      });
    });
  });
});
