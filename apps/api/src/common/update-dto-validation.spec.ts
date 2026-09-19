import {
  ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';
import { UpdateClassDto } from '../classes/dto/update-class.dto';
import { UpdateScheduleDto } from '../schedules/dto/update-schedule.dto';
import { UpdateTopicDto } from '../points/dto/update-topic.dto';
import { UpdatePointDto } from '../points/dto/update-point.dto';
import { UpdateDocumentDto } from '../documents/dto/update-document.dto';
import { UpdateExamDto } from '../exams/dto/update-exam.dto';

/**
 * Hồi quy: các endpoint PUT từng nhận `Partial<CreateXDto>`. `Partial<>` biên dịch ra metatype `Object` nên
 * ValidationPipe BỎ QUA hoàn toàn (không whitelist, không kiểm tra kiểu) rồi service `Object.assign` mọi field
 * vào entity. Các test này dùng đúng cấu hình pipe của `main.ts`.
 */
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const run = (metatype: ArgumentMetadata['metatype'], body: unknown) =>
  pipe.transform(body, { type: 'body', metatype });

describe.each([
  ['UpdateClassDto', UpdateClassDto, { name: 'Lớp A' }],
  ['UpdateScheduleDto', UpdateScheduleDto, { title: 'Buổi 1' }],
  ['UpdateTopicDto', UpdateTopicDto, { name: 'Topic' }],
  ['UpdatePointDto', UpdatePointDto, { score: 90 }],
  ['UpdateDocumentDto', UpdateDocumentDto, { title: 'Tài liệu' }],
  ['UpdateExamDto', UpdateExamDto, { title: 'Đề 1' }],
])('%s', (_name, dto, valid) => {
  it('nhận cập nhật một phần hợp lệ (mọi field đều tuỳ chọn)', async () => {
    await expect(run(dto, valid)).resolves.toBeDefined();
    await expect(run(dto, {})).resolves.toBeDefined();
  });

  it('từ chối field không khai báo (chặn ghi đè id/createdAt/... qua Object.assign)', async () => {
    await expect(
      run(dto, { ...valid, id: 'x', createdAt: '2020-01-01' }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('tiền đề của bug', () => {
  it('metatype `Object` (kiểu Partial<> biên dịch ra) không được ValidationPipe kiểm tra gì cả', async () => {
    const body = { id: 'x', createdAt: 'y', bất_kỳ: 1 };
    await expect(run(Object, body)).resolves.toEqual(body);
  });
});

describe('kiểu dữ liệu vẫn được kiểm tra khi cập nhật một phần', () => {
  it('sai kiểu → 400', async () => {
    await expect(run(UpdateExamDto, { title: 123 })).rejects.toThrow(
      BadRequestException,
    );
    await expect(run(UpdatePointDto, { score: 'cao' })).rejects.toThrow(
      BadRequestException,
    );
    await expect(run(UpdateClassDto, { name: '' })).rejects.toThrow(
      BadRequestException,
    );
  });
});
