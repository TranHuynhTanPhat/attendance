import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type {
  ContentIndex,
  HskBand,
  Lesson as WireLesson,
  LessonBlockType,
  LessonSummary as WireLessonSummary,
  LevelSummary,
  Word as WireWord,
} from '@attendx/shared-types';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { PaginatedResult } from '../common/dto/paginated-result';
import { LessonsAdminQueryDto } from './dto/lessons-admin-query.dto';
import { WordsQueryDto } from './dto/content-query.dto';
import { LessonAsset } from './lesson-asset.entity';
import { Lesson, LessonStatus } from './lesson.entity';
import { Word } from './word.entity';

const LEVEL_TITLES: Record<number, { vi: string; en: string }> = {
  1: { vi: 'Sơ cấp', en: 'Elementary' },
  2: { vi: 'Sơ cấp', en: 'Elementary' },
  3: { vi: 'Sơ cấp', en: 'Elementary' },
  4: { vi: 'Trung cấp', en: 'Intermediate' },
  5: { vi: 'Trung cấp', en: 'Intermediate' },
  6: { vi: 'Trung cấp', en: 'Intermediate' },
  7: { vi: 'Cao cấp', en: 'Advanced' },
  8: { vi: 'Cao cấp', en: 'Advanced' },
  9: { vi: 'Cao cấp', en: 'Advanced' },
};

export function toWireWord(w: Word): WireWord {
  return {
    id: w.id,
    hanzi: w.hanzi,
    pinyin: w.pinyin,
    band: w.band as HskBand,
    ...(w.partOfSpeech
      ? { partOfSpeech: w.partOfSpeech as WireWord['partOfSpeech'] }
      : {}),
    meaning: w.meaning,
    ...(w.example ? { example: w.example } : {}),
    ...(w.radicals?.length ? { radicals: w.radicals } : {}),
    audioUrl: w.audioUrl,
  };
}

export function toWireSummary(l: Lesson): WireLessonSummary {
  return {
    id: l.id,
    band: l.band as HskBand,
    order: l.order,
    title: l.title,
    summary: l.summary,
    status: l.status,
    wordCount: l.wordCount,
    blockTypes: l.blockTypes as LessonBlockType[],
    estMinutes: l.estMinutes,
    hasSlides: !!l.content.media?.pptxUrl,
    updatedAt: l.updatedAt.toISOString(),
  };
}

@Injectable()
export class LessonsService {
  private readonly logger = new Logger(LessonsService.name);

  constructor(
    @InjectRepository(Lesson) private readonly lessons: Repository<Lesson>,
    @InjectRepository(Word) private readonly words: Repository<Word>,
    @InjectRepository(LessonAsset)
    private readonly assets: Repository<LessonAsset>,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /** Mục lục cho học sinh: chỉ bài đã đăng, gom theo band. */
  async index(): Promise<ContentIndex> {
    const rows = await this.lessons.find({
      where: { status: LessonStatus.PUBLISHED },
      order: { band: 'ASC', order: 'ASC' },
    });
    const levels = new Map<number, LevelSummary>();
    for (const row of rows) {
      let level = levels.get(row.band);
      if (!level) {
        const t = LEVEL_TITLES[row.band] ?? { vi: '', en: '' };
        level = {
          band: row.band as HskBand,
          title: {
            vi: `HSK ${row.band} · ${t.vi}`,
            en: `HSK ${row.band} · ${t.en}`,
          },
          lessons: [],
        };
        levels.set(row.band, level);
      }
      level.lessons.push(toWireSummary(row));
    }
    return { levels: [...levels.values()] };
  }

  /** Nguyên `lesson.json` (đã có `media`). Bài nháp chỉ trả khi `includeDraft` (admin xem trước). */
  async getLesson(id: string, includeDraft: boolean): Promise<WireLesson> {
    const row = await this.lessons.findOne({ where: { id } });
    if (!row || (row.status !== LessonStatus.PUBLISHED && !includeDraft)) {
      throw new NotFoundException('Không tìm thấy bài học');
    }
    return row.content;
  }

  async getWords(query: WordsQueryDto): Promise<WireWord[]> {
    const ids = query.ids
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids && ids.length > 0) {
      const rows = await this.words.find({
        where: { id: In(ids.slice(0, 500)) },
      });
      return rows.map(toWireWord);
    }
    const rows = await this.words.find({
      where: query.band ? { band: query.band } : {},
      order: { id: 'ASC' },
      take: 5000,
    });
    return rows.map(toWireWord);
  }

  async adminList(
    query: LessonsAdminQueryDto,
  ): Promise<PaginatedResult<WireLessonSummary>> {
    const { page, limit, search, band, status } = query;
    const qb = this.lessons
      .createQueryBuilder('l')
      .orderBy('l.band', 'ASC')
      .addOrderBy('l.order', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);
    if (band) qb.andWhere('l.band = :band', { band });
    if (status) qb.andWhere('l.status = :status', { status });
    if (search) {
      qb.andWhere(
        `(l.id ILIKE :q OR l.title->>'vi' ILIKE :q OR l.title->>'en' ILIKE :q)`,
        { q: `%${search}%` },
      );
    }
    const [items, total] = await qb.getManyAndCount();
    return { items: items.map(toWireSummary), total, page, limit };
  }

  async setStatus(
    id: string,
    status: LessonStatus,
  ): Promise<WireLessonSummary> {
    const row = await this.lessons.findOne({ where: { id } });
    if (!row) throw new NotFoundException('Không tìm thấy bài học');
    row.status = status;
    return toWireSummary(await this.lessons.save(row));
  }

  /** Xoá bài đã đăng cần `force` (học sinh đang có thể có tiến độ). Xoá luôn asset Cloudinary không còn ai dùng. */
  async remove(id: string, force: boolean): Promise<{ message: string }> {
    const row = await this.lessons.findOne({
      where: { id },
      relations: { assets: true },
    });
    if (!row) throw new NotFoundException('Không tìm thấy bài học');
    if (row.status === LessonStatus.PUBLISHED && !force) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message:
          'Bài đã đăng cho học sinh. Xoá sẽ làm mất bài khỏi lộ trình và tiến độ liên quan. Gửi lại với force=true để xác nhận.',
        dependents: { published: 1, assets: row.assets.length },
      });
    }
    const assets = row.assets;
    await this.lessons.remove(row);
    await this.destroyUnusedAssets(assets);
    return { message: 'Xóa bài học thành công' };
  }

  /** Xoá khỏi Cloudinary các asset không còn dòng `lesson_assets`/`words` nào tham chiếu (best-effort). */
  async destroyUnusedAssets(
    assets: Pick<LessonAsset, 'publicId' | 'resourceType'>[],
  ): Promise<void> {
    const seen = new Set<string>();
    for (const { publicId, resourceType } of assets) {
      if (!publicId || !resourceType || seen.has(publicId)) continue;
      seen.add(publicId);
      const used =
        (await this.assets.exist({ where: { publicId } })) ||
        (await this.words.exist({ where: { audioPublicId: publicId } }));
      if (used) continue;
      await this.cloudinary
        .destroy(publicId, resourceType)
        .catch((err: Error) =>
          this.logger.warn(`Không xoá được asset ${publicId}: ${err.message}`),
        );
    }
  }
}
