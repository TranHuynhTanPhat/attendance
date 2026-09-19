import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  ConflictException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  LEARNING_FORMAT,
  LearningService,
  MAX_STATE_BYTES,
} from './learning.service';
import { LearningState } from './learning-state.entity';

const valid = (extra: Record<string, unknown> = {}) => ({
  format: LEARNING_FORMAT,
  version: 1,
  exportedAt: '2026-09-19T00:00:00Z',
  data: { settings: {}, progress: { daily: {} }, srs: { cards: {} }, ...extra },
});
const at = new Date('2026-09-19T03:00:00Z');

describe('LearningService', () => {
  let service: LearningService;
  let repo: { findOne: jest.Mock; query: jest.Mock };

  beforeEach(async () => {
    repo = { findOne: jest.fn(), query: jest.fn() };
    const module = await Test.createTestingModule({
      providers: [
        LearningService,
        { provide: getRepositoryToken(LearningState), useValue: repo },
      ],
    }).compile();
    service = module.get(LearningService);
  });

  describe('get', () => {
    it('chưa từng đồng bộ → data null, version 0', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.get('u1')).resolves.toEqual({
        data: null,
        version: 0,
        updatedAt: null,
      });
      expect(repo.findOne).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    });

    it('đã có → trả dữ liệu, version và thời điểm', async () => {
      repo.findOne.mockResolvedValue({
        data: valid(),
        version: 4,
        updatedAt: at,
      });
      await expect(service.get('u1')).resolves.toMatchObject({
        version: 4,
        updatedAt: at,
      });
    });
  });

  describe('put — lần đầu (baseVersion = 0)', () => {
    it('INSERT ... ON CONFLICT DO NOTHING; thành công → version 1', async () => {
      repo.query.mockResolvedValue([{ version: 1, updated_at: at }]);
      await expect(service.put('u1', 0, valid())).resolves.toEqual({
        version: 1,
        updatedAt: at,
      });
      const [sql, params] = repo.query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('ON CONFLICT');
      expect(sql).toContain('DO NOTHING');
      expect(params[0]).toBe('u1');
      expect(JSON.parse(params[1] as string)).toEqual(valid());
    });

    it('đã có dòng (máy khác vừa ghi lần đầu) → 409 kèm bản hiện tại để gộp', async () => {
      repo.query.mockResolvedValue([]);
      repo.findOne.mockResolvedValue({
        data: valid({ a: 1 }),
        version: 1,
        updatedAt: at,
      });
      const error: unknown = await service
        .put('u1', 0, valid())
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toMatchObject({
        statusCode: 409,
        current: { version: 1, data: valid({ a: 1 }) },
      });
    });
  });

  describe('put — cập nhật (compare-and-swap)', () => {
    it('đúng phiên bản → UPDATE ... WHERE version = baseVersion, version + 1 (pg trả [rows, count])', async () => {
      repo.query.mockResolvedValue([[{ version: 4, updated_at: at }], 1]);
      await expect(service.put('u1', 3, valid())).resolves.toEqual({
        version: 4,
        updatedAt: at,
      });
      const [sql, params] = repo.query.mock.calls[0] as [string, unknown[]];
      expect(sql).toMatch(/WHERE "user_id" = \$1 AND "version" = \$3/);
      expect(sql).toContain('"version" = "version" + 1');
      expect(params[2]).toBe(3);
    });

    it('lệch phiên bản (0 dòng bị đổi) → 409 kèm bản hiện tại; KHÔNG ghi đè', async () => {
      repo.query.mockResolvedValue([[], 0]);
      repo.findOne.mockResolvedValue({
        data: valid(),
        version: 7,
        updatedAt: at,
      });
      const error = (await service
        .put('u1', 3, valid())
        .catch((e: unknown) => e)) as ConflictException;
      expect(error).toBeInstanceOf(ConflictException);
      expect(error.getResponse()).toMatchObject({ current: { version: 7 } });
      expect(repo.query).toHaveBeenCalledTimes(1);
    });

    it('chỉ ghi dòng của CHÍNH người dùng (user_id lấy từ token, không từ body)', async () => {
      repo.query.mockResolvedValue([[{ version: 2, updated_at: at }], 1]);
      await service.put('nguoi-dung-tu-token', 1, valid());
      expect((repo.query.mock.calls[0] as [string, unknown[]])[1][0]).toBe(
        'nguoi-dung-tu-token',
      );
    });
  });

  describe('kiểm tra dữ liệu trước khi ghi', () => {
    it.each([
      ['sai định dạng', { ...valid(), format: 'khac' }],
      [
        'thiếu phiên bản định dạng',
        { format: LEARNING_FORMAT, data: valid().data },
      ],
      ['thiếu data', { format: LEARNING_FORMAT, version: 1 }],
      [
        'data không phải object',
        { format: LEARNING_FORMAT, version: 1, data: [] },
      ],
      [
        'thiếu srs',
        {
          format: LEARNING_FORMAT,
          version: 1,
          data: { settings: {}, progress: {} },
        },
      ],
      [
        'progress là mảng',
        {
          format: LEARNING_FORMAT,
          version: 1,
          data: { settings: {}, progress: [], srs: {} },
        },
      ],
    ])('%s → 400 và không chạm DB', async (_name, data) => {
      await expect(service.put('u1', 0, data as never)).rejects.toThrow(
        BadRequestException,
      );
      expect(repo.query).not.toHaveBeenCalled();
    });

    it('quá 1 MB → 413 và không chạm DB', async () => {
      const big = valid({ pad: 'x'.repeat(MAX_STATE_BYTES) });
      await expect(service.put('u1', 0, big)).rejects.toThrow(
        PayloadTooLargeException,
      );
      expect(repo.query).not.toHaveBeenCalled();
    });

    it('sát trần (dưới 1 MB) vẫn nhận', async () => {
      repo.query.mockResolvedValue([{ version: 1, updated_at: at }]);
      const almost = valid({ pad: 'x'.repeat(MAX_STATE_BYTES - 1000) });
      await expect(service.put('u1', 0, almost)).resolves.toBeDefined();
    });
  });
});
