import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User, UserRole } from './user.entity';
import { UpdateUserDto } from 'src/auth/dto/update.dto';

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

  async findById(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng');
    return user;
  }

  async findAll(): Promise<User[]> {
    return this.usersRepository.find();
  }
}
