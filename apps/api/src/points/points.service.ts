import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Point } from './point.entity';
import { Topic } from './topic.entity';
import { CreatePointDto } from './dto/create-point.dto';
import { CreateTopicDto } from './dto/create-topic.dto';
import { User } from '../users/user.entity';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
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

  async findAllTopics(): Promise<Topic[]> {
    return this.topicRepository.find({ order: { name: 'ASC' } });
  }

  async findTopicById(id: string): Promise<Topic> {
    const topic = await this.topicRepository.findOne({ where: { id } });
    if (!topic) throw new NotFoundException('Không tìm thấy topic');
    return topic;
  }

  async updateTopic(id: string, dto: Partial<CreateTopicDto>): Promise<Topic> {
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

  async removeTopic(id: string): Promise<{ message: string }> {
    const topic = await this.findTopicById(id);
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

  async updatePoint(id: string, dto: Partial<CreatePointDto>): Promise<Point> {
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

  async findAll(query: PaginationQueryDto): Promise<PaginatedResult<Point>> {
    const { page, limit } = query;
    const [items, total] = await this.pointRepository.findAndCount({
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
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
