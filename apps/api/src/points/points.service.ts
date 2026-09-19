import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Point } from './point.entity';
import { Topic } from './topic.entity';
import { CreatePointDto } from './dto/create-point.dto';
import { UpdatePointDto } from './dto/update-point.dto';
import { CreateTopicDto } from './dto/create-topic.dto';
import { UpdateTopicDto } from './dto/update-topic.dto';
import { User } from '../users/user.entity';
import { Schedule } from '../schedules/schedule.entity';
import { Exam } from '../exams/exam.entity';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { PointsQueryDto } from './dto/points-query.dto';
import { PaginatedResult } from '../common/dto/paginated-result';

@Injectable()
export class PointsService {
  constructor(
    @InjectRepository(Point)
    private readonly pointRepository: Repository<Point>,
    @InjectRepository(Topic)
    private readonly topicRepository: Repository<Topic>,
  ) {}

  // ─── Topics ───────────────────────────────────────────────────────────────

  async createTopic(dto: CreateTopicDto): Promise<Topic> {
    const existing = await this.topicRepository.findOne({
      where: { name: dto.name },
    });
    if (existing) throw new ConflictException('Tên topic đã tồn tại');
    const topic = this.topicRepository.create(dto);
    return this.topicRepository.save(topic);
  }

  async findAllTopics(
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<Topic>> {
    const { page, limit, search } = query;
    const [items, total] = await this.topicRepository.findAndCount({
      where: search ? { name: ILike(`%${search}%`) } : undefined,
      order: { name: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total, page, limit };
  }

  async findTopicById(id: string): Promise<Topic> {
    const topic = await this.topicRepository.findOne({ where: { id } });
    if (!topic) throw new NotFoundException('Không tìm thấy topic');
    return topic;
  }

  async updateTopic(id: string, dto: UpdateTopicDto): Promise<Topic> {
    const topic = await this.findTopicById(id);
    if (dto.name && dto.name !== topic.name) {
      const existing = await this.topicRepository.findOne({
        where: { name: dto.name },
      });
      if (existing) throw new ConflictException('Tên topic đã tồn tại');
    }
    Object.assign(topic, dto);
    return this.topicRepository.save(topic);
  }

  /** Số bản ghi sẽ bị xoá theo (CASCADE) hoặc bị gỡ liên kết khi xoá topic. */
  async countTopicDependents(id: string) {
    const em = this.topicRepository.manager;
    const [schedules, points, exams] = await Promise.all([
      em.count(Schedule, { where: { topic: { id } } }),
      em.count(Point, { where: { topic: { id } } }),
      em
        .createQueryBuilder(Exam, 'e')
        .innerJoin('e.topics', 't', 't.id = :id', { id })
        .getCount(),
    ]);
    return { schedules, points, exams };
  }

  /**
   * Xoá topic kéo theo (CASCADE) mọi buổi học và điểm số gắn với nó, và gỡ topic khỏi các đề kiểm tra. Còn dữ liệu
   * phụ thuộc mà chưa `force` thì trả 409 kèm số lượng để giao diện xin xác nhận.
   */
  async removeTopic(id: string, force = false): Promise<{ message: string }> {
    const topic = await this.findTopicById(id);
    if (!force) {
      const dependents = await this.countTopicDependents(id);
      if (dependents.schedules + dependents.points + dependents.exams > 0) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          message:
            `Xóa topic sẽ xóa luôn ${dependents.schedules} buổi học và ${dependents.points} điểm số, ` +
            `và gỡ topic khỏi ${dependents.exams} đề kiểm tra. Gửi lại với force=true để xác nhận.`,
          dependents,
        });
      }
    }
    await this.topicRepository.remove(topic);
    return { message: 'Xóa topic thành công' };
  }

  // ─── Points ───────────────────────────────────────────────────────────────

  async addPoint(dto: CreatePointDto): Promise<Point> {
    const { userId, topicId, ...rest } = dto;
    await this.findTopicById(topicId);
    const point = this.pointRepository.create({
      ...rest,
      user: { id: userId },
      topic: { id: topicId },
    });
    return this.pointRepository.save(point);
  }

  async findOne(id: string): Promise<Point> {
    const point = await this.pointRepository.findOne({ where: { id } });
    if (!point) throw new NotFoundException('Không tìm thấy điểm số');
    return point;
  }

  async updatePoint(id: string, dto: UpdatePointDto): Promise<Point> {
    const { userId, topicId, ...rest } = dto;
    const point = await this.findOne(id);
    Object.assign(point, rest);
    if (topicId) {
      await this.findTopicById(topicId);
      point.topic = { id: topicId } as Topic;
    }
    if (userId) point.user = { id: userId } as User;
    return this.pointRepository.save(point);
  }

  async removePoint(id: string): Promise<{ message: string }> {
    const point = await this.findOne(id);
    await this.pointRepository.remove(point);
    return { message: 'Xóa điểm số thành công' };
  }

  async findMyPoints(userId: string): Promise<Point[]> {
    return this.pointRepository.find({
      where: { user: { id: userId } },
      order: { createdAt: 'DESC' },
    });
  }

  async findAll(query: PointsQueryDto): Promise<PaginatedResult<Point>> {
    const { page, limit, search, classId } = query;
    const qb = this.pointRepository
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.user', 'user')
      .leftJoinAndSelect('p.topic', 'topic')
      .orderBy('p.createdAt', 'DESC')
      .addOrderBy('p.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    if (search) {
      qb.andWhere(
        '(user.fullName ILIKE :search OR user.email ILIKE :search OR topic.name ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (classId) {
      qb.innerJoin(
        'class_students',
        'cs',
        'cs.user_id = p.user_id AND cs.class_id = :classId',
        { classId },
      );
    }
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async getMyPointsByTopic(userId: string) {
    const points = await this.findMyPoints(userId);
    const grouped: Record<
      string,
      { topic: Topic; scores: number[]; average: number }
    > = {};

    for (const p of points) {
      const key = String(p.topic.id);
      if (!grouped[key]) {
        grouped[key] = { topic: p.topic, scores: [], average: 0 };
      }
      grouped[key].scores.push(Number(p.score));
    }

    for (const key of Object.keys(grouped)) {
      const scores = grouped[key].scores;
      grouped[key].average =
        Math.round((scores.reduce((s, v) => s + v, 0) / scores.length) * 100) /
        100;
    }

    return Object.values(grouped);
  }
}
