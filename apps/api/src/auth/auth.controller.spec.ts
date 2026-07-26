import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { User, UserRole } from '../users/user.entity';

describe('AuthController - changePassword', () => {
  let controller: AuthController;
  let authService: { changePassword: jest.Mock };

  beforeEach(async () => {
    authService = {
      changePassword: jest.fn().mockResolvedValue({ message: 'ok' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  const asUser = (id: string, role: UserRole) => ({ id, role }) as User;

  it('cho phép user tự đổi mật khẩu của chính mình', async () => {
    const currentUser = asUser('user-1', UserRole.STUDENT);

    await controller.changePassword(
      'user-1',
      { password: 'newpass123' },
      currentUser,
    );

    expect(authService.changePassword).toHaveBeenCalledWith({
      dto: { password: 'newpass123' },
      id: 'user-1',
    });
  });

  it('cho phép admin đổi mật khẩu của người dùng khác', async () => {
    const currentUser = asUser('admin-1', UserRole.ADMIN);

    await controller.changePassword(
      'user-2',
      { password: 'newpass123' },
      currentUser,
    );

    expect(authService.changePassword).toHaveBeenCalledWith({
      dto: { password: 'newpass123' },
      id: 'user-2',
    });
  });

  it('chặn user thường khi cố đổi mật khẩu của người khác', async () => {
    const currentUser = asUser('user-1', UserRole.STUDENT);

    await expect(
      controller.changePassword(
        'user-2',
        { password: 'newpass123' },
        currentUser,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(authService.changePassword).not.toHaveBeenCalled();
  });
});

describe('AuthController - forgotPassword / resetPassword', () => {
  let controller: AuthController;
  let authService: {
    forgotPassword: jest.Mock;
    resetPassword: jest.Mock;
  };

  beforeEach(async () => {
    authService = {
      forgotPassword: jest
        .fn()
        .mockResolvedValue({ message: 'Nếu email tồn tại...' }),
      resetPassword: jest
        .fn()
        .mockResolvedValue({ message: 'Đặt lại mật khẩu thành công' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('forgotPassword uỷ quyền cho AuthService và trả kết quả nguyên trạng', async () => {
    const dto = { email: 'a@example.com' };

    const result = await controller.forgotPassword(dto);

    expect(authService.forgotPassword).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ message: 'Nếu email tồn tại...' });
  });

  it('resetPassword uỷ quyền cho AuthService và trả kết quả nguyên trạng', async () => {
    const dto = { token: 'raw-token', password: 'newpass123' };

    const result = await controller.resetPassword(dto);

    expect(authService.resetPassword).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ message: 'Đặt lại mật khẩu thành công' });
  });
});
