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

  // ─── Points ───────────────────────────────────────────────────────────────

  async addPoint(dto: CreatePointDto): Promise<Point> {
    await this.findTopicById(dto.topicId);
    const point = this.pointRepository.create(dto);
    return this.pointRepository.save(point);
  }

  async findMyPoints(userId: string): Promise<Point[]> {
    return this.pointRepository.find({
      where: { user: { id: userId } },
      order: { createdAt: 'DESC' },
    });
  }

  async findAll(): Promise<Point[]> {
    return this.pointRepository.find({ order: { createdAt: 'DESC' } });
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
