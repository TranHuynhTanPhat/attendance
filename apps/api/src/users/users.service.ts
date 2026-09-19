import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Not, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User, UserRole } from './user.entity';
import { UpdateUserDto } from '../auth/dto/update.dto';
import { CreateStudentDto } from './dto/create-student.dto';
import { UsersQueryDto } from './dto/users-query.dto';
import { generateTemporaryPassword } from './temporary-password';
import { PaginatedResult } from '../common/dto/paginated-result';

export interface CreateUserDto {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  // role?: UserRole;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  async create(dto: CreateUserDto): Promise<User> {
    const existingEmail = await this.usersRepository.findOne({
      where: { email: dto.email },
    });
    if (existingEmail) {
      throw new ConflictException('Email đã được sử dụng');
    }

    if (dto.phone) {
      const existingPhone = await this.usersRepository.findOne({
        where: { phone: dto.phone },
      });
      if (existingPhone) {
        throw new ConflictException('Số điện thoại đã được sử dụng');
      }
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);
    const user = this.usersRepository.create({
      ...dto,
      password: hashedPassword,
      role: UserRole.STUDENT,
    });
    return this.usersRepository.save(user);
  }

  /**
   * Admin tạo tài khoản học sinh. Mật khẩu do hệ thống sinh và trả về đúng MỘT lần trong response — không lưu bản
   * rõ, không ghi log, không gửi email (quyết định sản phẩm đã chốt).
   */
  async createStudent(
    dto: CreateStudentDto,
  ): Promise<{ user: User; temporaryPassword: string }> {
    const temporaryPassword = generateTemporaryPassword();
    const user = await this.create({ ...dto, password: temporaryPassword });
    return { user, temporaryPassword };
  }

  async update({
    dto,
    id,
  }: {
    dto: UpdateUserDto;
    id: string;
  }): Promise<boolean> {
    if (!id) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    if (dto.fullName) {
      user.fullName = dto.fullName;
    }

    if (dto.email) {
      const existingEmail = await this.usersRepository.findOne({
        where: { email: dto.email, id: Not(id) },
      });
      if (existingEmail) {
        throw new ConflictException('Email đã được sử dụng');
      } else {
        user.email = dto.email;
      }
    }

    if (dto.phone) {
      const existingPhone = await this.usersRepository.findOne({
        where: { phone: dto.phone, id: Not(id) },
      });
      if (existingPhone) {
        throw new ConflictException('Số điện thoại đã được sử dụng');
      } else {
        user.phone = dto.phone;
      }
    }

    if (dto.password) {
      const hashedPassword = await bcrypt.hash(dto.password, 10);
      user.password = hashedPassword;
    }
    await this.usersRepository.update(id, user);
    return true;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { email } });
  }

  async setResetToken(
    id: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.usersRepository.update(id, {
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: expiresAt,
    });
  }

  async findByResetTokenHash(tokenHash: string): Promise<User | null> {
    return this.usersRepository.findOne({
      where: { resetPasswordTokenHash: tokenHash },
    });
  }

  async resetPassword(id: string, newPassword: string): Promise<void> {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.usersRepository.update(id, {
      password: hashedPassword,
      resetPasswordTokenHash: null,
      resetPasswordExpiresAt: null,
    });
  }

  /** Xoá token quên mật khẩu đã hết hạn (chỉ còn là rác trong DB). Trả về số dòng đã dọn. */
  async clearExpiredResetTokens(now: Date = new Date()): Promise<number> {
    const result = await this.usersRepository.update(
      { resetPasswordExpiresAt: LessThan(now) },
      { resetPasswordTokenHash: null, resetPasswordExpiresAt: null },
    );
    return result.affected ?? 0;
  }

  async findById(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng');
    return user;
  }

  async findAll(query: UsersQueryDto): Promise<PaginatedResult<User>> {
    const { page, limit, search, role } = query;
    const qb = this.usersRepository
      .createQueryBuilder('u')
      .orderBy('u.fullName', 'ASC')
      .addOrderBy('u.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);
    if (role) qb.andWhere('u.role = :role', { role });
    if (search) {
      qb.andWhere('(u.fullName ILIKE :search OR u.email ILIKE :search)', {
        search: `%${search}%`,
      });
    }
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }
}
