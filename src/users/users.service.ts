import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User, UserRole } from './user.entity';

export interface CreateUserDto {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  // role?: UserRole;
}
export interface UpdateUserDto {
  id: string;
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  role?: UserRole;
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
    });
    return this.usersRepository.save(user);
  }

  async update(dto: UpdateUserDto): Promise<boolean> {
    if (!dto.id) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    const user = await this.usersRepository.findOne({ where: { id: dto.id } });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    if (dto.email) {
      const existingEmail = await this.usersRepository.findOne({
        where: { email: dto.email },
      });
      if (existingEmail) {
        throw new ConflictException('Email đã được sử dụng');
      } else {
        user.email = dto.email;
      }
    }

    if (dto.phone) {
      const existingPhone = await this.usersRepository.findOne({
        where: { phone: dto.phone },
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
    await this.usersRepository.update(dto.id, user);
    return true;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { email } });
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
