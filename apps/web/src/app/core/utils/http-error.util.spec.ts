import { apiErrorDependents, apiErrorMessage, apiErrorStatus } from './http-error.util';

describe('http-error.util', () => {
  it('apiErrorMessage: chuỗi, mảng (nối bằng dấu phẩy) và dự phòng', () => {
    expect(apiErrorMessage({ error: { message: 'Sai rồi' } })).toBe('Sai rồi');
    expect(apiErrorMessage({ error: { message: ['a', 'b'] } })).toBe('a, b');
    expect(apiErrorMessage({}, 'dự phòng')).toBe('dự phòng');
    expect(apiErrorMessage(null, 'dự phòng')).toBe('dự phòng');
  });

  it('apiErrorStatus', () => {
    expect(apiErrorStatus({ status: 409 })).toBe(409);
    expect(apiErrorStatus(null)).toBeUndefined();
  });

  it('apiErrorDependents: lấy số bản ghi phụ thuộc từ lỗi 409, null nếu không có', () => {
    expect(apiErrorDependents({ error: { dependents: { schedules: 2, points: 5 } } })).toEqual({
      schedules: 2,
      points: 5,
    });
    expect(apiErrorDependents({ error: { message: 'x' } })).toBeNull();
    expect(apiErrorDependents(null)).toBeNull();
    expect(apiErrorDependents({ error: { dependents: 'lạ' } })).toBeNull();
  });
});
