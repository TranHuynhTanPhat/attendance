import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { MailService } from '../mail/mail.service';
import { User, UserRole } from '../users/user.entity';

jest.mock('bcrypt');

describe('AuthService', () => {
  let service: AuthService;
  let usersService: {
    findByEmail: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    setResetToken: jest.Mock;
    findByResetTokenHash: jest.Mock;
    resetPassword: jest.Mock;
  };
  let jwtService: { sign: jest.Mock };
  let configService: { get: jest.Mock };
  let mailService: { sendPasswordResetEmail: jest.Mock };

  const mockUser = {
    id: 'user-1',
    fullName: 'Nguyen Van A',
    email: 'a@example.com',
    password: 'hashed-password',
    role: UserRole.STUDENT,
  } as User;

  beforeEach(async () => {
    usersService = {
      findByEmail: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      setResetToken: jest.fn(),
      findByResetTokenHash: jest.fn(),
      resetPassword: jest.fn(),
    };
    jwtService = { sign: jest.fn().mockReturnValue('signed-jwt') };
    configService = {
      get: jest.fn((_key: string, def?: unknown) => def),
    };
    mailService = {
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
        { provide: MailService, useValue: mailService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('login', () => {
    it('trả về user + token khi email/mật khẩu đúng', async () => {
      usersService.findByEmail.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.login({
        email: mockUser.email,
        password: 'plain-password',
      });

      expect(result).toEqual({ user: mockUser, token: 'signed-jwt' });
      expect(jwtService.sign).toHaveBeenCalledWith({
        sub: mockUser.id,
        email: mockUser.email,
        role: mockUser.role,
      });
    });

    it('ném UnauthorizedException khi thiếu email hoặc mật khẩu', async () => {
      await expect(
        service.login({ email: undefined, password: undefined }),
      ).rejects.toThrow(UnauthorizedException);
      expect(usersService.findByEmail).not.toHaveBeenCalled();
    });

    it('ném UnauthorizedException khi email không tồn tại', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await expect(
        service.login({ email: 'unknown@example.com', password: 'x' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('ném UnauthorizedException khi sai mật khẩu', async () => {
      usersService.findByEmail.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.login({ email: mockUser.email, password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('register', () => {
    it('tạo user qua UsersService và trả token', async () => {
      usersService.create.mockResolvedValue(mockUser);

      const result = await service.register({
        fullName: mockUser.fullName,
        email: mockUser.email,
        password: 'password123',
      });

      expect(usersService.create).toHaveBeenCalledWith({
        fullName: mockUser.fullName,
        email: mockUser.email,
        password: 'password123',
      });
      expect(result).toEqual({ user: mockUser, token: 'signed-jwt' });
    });
  });

  describe('changePassword', () => {
    it('gọi UsersService.update và trả thông báo thành công', async () => {
      usersService.update.mockResolvedValue(true);

      const result = await service.changePassword({
        dto: { password: 'newpass123' },
        id: mockUser.id,
      });

      expect(usersService.update).toHaveBeenCalledWith({
        dto: { password: 'newpass123' },
        id: mockUser.id,
      });
      expect(result).toEqual({ message: 'Cập nhật thông tin thành công' });
    });
  });

  describe('forgotPassword', () => {
    it('trả thông báo chung và không gửi email khi email không tồn tại', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      const result = await service.forgotPassword({
        email: 'notfound@example.com',
      });

      expect(result.message).toMatch(/Nếu email tồn tại/);
      expect(usersService.setResetToken).not.toHaveBeenCalled();
      expect(mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('tạo token, lưu hash + hạn dùng, và gửi email khi user tồn tại', async () => {
      usersService.findByEmail.mockResolvedValue(mockUser);
      configService.get.mockImplementation((key: string, def?: unknown) =>
        key === 'FRONTEND_URL' ? 'http://localhost:4200' : def,
      );

      const before = Date.now();
      const result = await service.forgotPassword({ email: mockUser.email });
      const after = Date.now();

      expect(usersService.setResetToken).toHaveBeenCalledTimes(1);
      const [userId, tokenHash, expiresAt] = usersService.setResetToken.mock
        .calls[0] as [string, string, Date];
      expect(userId).toBe(mockUser.id);
      expect(tokenHash).toEqual(expect.any(String));
      expect(tokenHash).toHaveLength(64); // sha256 hex digest
      expect(expiresAt).toBeInstanceOf(Date);
      // TTL phải xấp xỉ 30 phút
      const ttlMs = expiresAt.getTime() - before;
      expect(ttlMs).toBeGreaterThan(29 * 60 * 1000);
      expect(ttlMs).toBeLessThanOrEqual(30 * 60 * 1000 + (after - before));

      expect(mailService.sendPasswordResetEmail).toHaveBeenCalledWith(
        mockUser.email,
        mockUser.fullName,
        expect.stringContaining('http://localhost:4200/reset-password?token='),
      );
      expect(result.message).toMatch(/Nếu email tồn tại/);
    });

    it('trả cùng một thông báo chung dù email tồn tại hay không (chống dò email)', async () => {
      usersService.findByEmail.mockResolvedValueOnce(null);
      const r1 = await service.forgotPassword({ email: 'a@a.com' });

      usersService.findByEmail.mockResolvedValueOnce(mockUser);
      const r2 = await service.forgotPassword({ email: mockUser.email });

      expect(r1.message).toEqual(r2.message);
    });
  });

  describe('resetPassword', () => {
    it('đặt lại mật khẩu thành công khi token còn hạn', async () => {
      const futureDate = new Date(Date.now() + 10 * 60 * 1000);
      usersService.findByResetTokenHash.mockResolvedValue({
        ...mockUser,
        resetPasswordExpiresAt: futureDate,
      });

      const result = await service.resetPassword({
        token: 'raw-token',
        password: 'newpass123',
      });

      expect(usersService.resetPassword).toHaveBeenCalledWith(
        mockUser.id,
        'newpass123',
      );
      expect(result).toEqual({ message: 'Đặt lại mật khẩu thành công' });
    });

    it('ném BadRequestException khi không tìm thấy token', async () => {
      usersService.findByResetTokenHash.mockResolvedValue(null);

      await expect(
        service.resetPassword({ token: 'bad-token', password: 'newpass123' }),
      ).rejects.toThrow(BadRequestException);
      expect(usersService.resetPassword).not.toHaveBeenCalled();
    });

    it('ném BadRequestException khi token đã hết hạn', async () => {
      const pastDate = new Date(Date.now() - 1000);
      usersService.findByResetTokenHash.mockResolvedValue({
        ...mockUser,
        resetPasswordExpiresAt: pastDate,
      });

      await expect(
        service.resetPassword({ token: 'expired', password: 'newpass123' }),
      ).rejects.toThrow(BadRequestException);
      expect(usersService.resetPassword).not.toHaveBeenCalled();
    });

    it('băm token đầu vào bằng sha256 trước khi tra cứu (không lưu token thô)', async () => {
      const crypto = jest.requireActual<typeof import('crypto')>('crypto');
      usersService.findByResetTokenHash.mockResolvedValue(null);

      await expect(
        service.resetPassword({ token: 'raw-token', password: 'x' }),
      ).rejects.toThrow(BadRequestException);

      const expectedHash = crypto
        .createHash('sha256')
        .update('raw-token')
        .digest('hex');
      expect(usersService.findByResetTokenHash).toHaveBeenCalledWith(
        expectedHash,
      );
    });
  });
});
