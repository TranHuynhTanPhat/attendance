import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type {
  ClassLessonRow,
  ContentIndex,
  HskBand,
  Lesson as WireLesson,
  LessonBlockType,
  LessonOpeningRow,
  LessonSummary as WireLessonSummary,
  LevelSummary,
  Word as WireWord,
} from '@attendx/shared-types';
import { Class } from '../classes/class.entity';
import { ClassesService } from '../classes/classes.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { PaginatedResult } from '../common/dto/paginated-result';
import { User, UserRole } from '../users/user.entity';
import { LessonsAdminQueryDto } from './dto/lessons-admin-query.dto';
import { WordsQueryDto } from './dto/content-query.dto';
import { LessonAsset } from './lesson-asset.entity';
import { LessonOpening } from './lesson-opening.entity';
import { Lesson, LessonStatus } from './lesson.entity';
import { Word } from './word.entity';
import { HSK_VERSIONS } from './hsk-version';

const ELEMENTARY = { vi: 'Sơ cấp', en: 'Elementary' };
const INTERMEDIATE = { vi: 'Trung cấp', en: 'Intermediate' };
const ADVANCED = { vi: 'Cao cấp', en: 'Advanced' };

/** HSK 2.0 có 6 cấp: 1–2 sơ cấp, 3–4 trung cấp, 5–6 cao cấp. */
const LEVEL_TITLES_V2: Record<number, { vi: string; en: string }> = {
  1: ELEMENTARY,
  2: ELEMENTARY,
  3: INTERMEDIATE,
  4: INTERMEDIATE,
  5: ADVANCED,
  6: ADVANCED,
};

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
    version: w.version,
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
    version: l.version,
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
    @InjectRepository(LessonOpening)
    private readonly openings: Repository<LessonOpening>,
    private readonly cloudinary: CloudinaryService,
    private readonly classes: ClassesService,
  ) {}

  /**
   * Mục lục: chỉ bài đã đăng, gom theo (phiên bản, band). Admin thấy MỌI bài đã đăng; học sinh chỉ thấy bài đã được
   * MỞ cho (một trong) các lớp mình thuộc (`LessonOpening`) — không thuộc lớp nào thì mục lục rỗng.
   */
  async index(user: User): Promise<ContentIndex> {
    const qb = this.lessons
      .createQueryBuilder('l')
      .where('l.status = :status', { status: LessonStatus.PUBLISHED })
      .orderBy('l.version', 'DESC')
      .addOrderBy('l.band', 'ASC')
      .addOrderBy('l.order', 'ASC');

    if (user.role !== UserRole.ADMIN) {
      const classIds = await this.classes.findClassIdsForUser(user.id);
      if (classIds.length === 0) return { levels: [] };
      qb.innerJoin(
        'lesson_openings',
        'lo',
        'lo.lesson_id = l.id AND lo.class_id IN (:...classIds)',
        { classIds },
      ).distinct(true);
    }

    const rows = await qb.getMany();
    const levels = new Map<string, LevelSummary>();
    for (const row of rows) {
      const key = `${row.version}:${row.band}`;
      let level = levels.get(key);
      if (!level) {
        const t = (row.version === '2.0'
          ? LEVEL_TITLES_V2[row.band]
          : LEVEL_TITLES[row.band]) ?? { vi: '', en: '' };
        const label = row.version === '2.0' ? ' (2.0)' : '';
        level = {
          version: row.version,
          band: row.band as HskBand,
          title: {
            vi: `HSK ${row.band}${label} · ${t.vi}`,
            en: `HSK ${row.band}${label} · ${t.en}`,
          },
          lessons: [],
        };
        levels.set(key, level);
      }
      level.lessons.push(toWireSummary(row));
    }
    // Thứ tự phiên bản theo `HSK_VERSIONS` (3.0 trước), trong mỗi phiên bản theo band tăng dần.
    return {
      levels: [...levels.values()].sort(
        (a, b) =>
          HSK_VERSIONS.indexOf(a.version) - HSK_VERSIONS.indexOf(b.version) ||
          a.band - b.band,
      ),
    };
  }

  /**
   * Nguyên `lesson.json` (đã có `media`). Bài nháp chỉ trả khi `includeDraft` (admin xem trước, xem
   * `LessonsController.lesson`). Học sinh còn phải thuộc một lớp đã được MỞ bài này (như `index`).
   */
  async getLesson(
    id: string,
    user: User,
    includeDraft: boolean,
  ): Promise<WireLesson> {
    const row = await this.lessons.findOne({ where: { id } });
    if (!row || (row.status !== LessonStatus.PUBLISHED && !includeDraft)) {
      throw new NotFoundException('Không tìm thấy bài học');
    }
    if (user.role !== UserRole.ADMIN) {
      const classIds = await this.classes.findClassIdsForUser(user.id);
      const opened =
        classIds.length > 0 &&
        (await this.openings.exist({
          where: { lesson: { id }, class: { id: In(classIds) } },
        }));
      if (!opened) throw new NotFoundException('Không tìm thấy bài học');
    }
    return row.content;
  }

  /** [Admin] Mở một bài đã đăng cho một lớp (mở lại lớp đã mở sẵn là no-op, không lỗi). */
  async openForClass(
    lessonId: string,
    classId: string,
    admin: User,
  ): Promise<LessonOpeningRow> {
    const lesson = await this.lessons.findOne({ where: { id: lessonId } });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học');
    await this.classes.classExists(classId);

    const existing = await this.openings.findOne({
      where: { lesson: { id: lessonId }, class: { id: classId } },
    });
    const opening =
      existing ??
      (await this.openings.save(
        this.openings.create({
          lesson: { id: lessonId } as Lesson,
          class: { id: classId } as Class,
          openedBy: admin,
        }),
      ));
    const full = await this.openings.findOne({ where: { id: opening.id } });
    if (!full) throw new NotFoundException('Không tìm thấy bài học');
    return this.toWireOpeningRow(full);
  }

  /** [Admin] Đóng (ẩn) một bài đã mở của một lớp. 404 nếu bài chưa từng được mở cho lớp đó. */
  async closeForClass(
    lessonId: string,
    classId: string,
  ): Promise<{ message: string }> {
    const existing = await this.openings.findOne({
      where: { lesson: { id: lessonId }, class: { id: classId } },
    });
    if (!existing) {
      throw new NotFoundException('Bài học chưa được mở cho lớp này');
    }
    await this.openings.remove(existing);
    return { message: 'Đã đóng bài học cho lớp' };
  }

  /** [Admin] Các lớp đang thấy được một bài, mới nhất trước — cho màn quản trị bài học. */
  async listOpeningsForLesson(lessonId: string): Promise<LessonOpeningRow[]> {
    const lesson = await this.lessons.findOne({ where: { id: lessonId } });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học');
    const rows = await this.openings.find({
      where: { lesson: { id: lessonId } },
      order: { openedAt: 'DESC' },
    });
    return rows.map((r) => this.toWireOpeningRow(r));
  }

  /** [Admin] Mọi bài đã đăng kèm đã mở cho MỘT lớp cụ thể chưa — cho tab "Bài học" của lớp. */
  async listLessonsForClass(classId: string): Promise<ClassLessonRow[]> {
    await this.classes.classExists(classId);
    const [lessons, openings] = await Promise.all([
      this.lessons.find({
        where: { status: LessonStatus.PUBLISHED },
        order: { version: 'DESC', band: 'ASC', order: 'ASC' },
      }),
      this.openings.find({ where: { class: { id: classId } } }),
    ]);
    const openedAtByLessonId = new Map(
      openings.map((o) => [o.lesson.id, o.openedAt]),
    );
    return lessons.map((l) => ({
      lessonId: l.id,
      version: l.version,
      band: l.band as HskBand,
      order: l.order,
      title: l.title,
      opened: openedAtByLessonId.has(l.id),
      openedAt: openedAtByLessonId.get(l.id)?.toISOString() ?? null,
    }));
  }

  private toWireOpeningRow(opening: LessonOpening): LessonOpeningRow {
    return {
      classId: opening.class.id,
      className: opening.class.name,
      openedAt: opening.openedAt.toISOString(),
      openedByName: opening.openedBy?.fullName ?? null,
    };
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
      where: {
        ...(query.band ? { band: query.band } : {}),
        ...(query.version ? { version: query.version } : {}),
      },
      order: { id: 'ASC' },
      take: 5000,
    });
    return rows.map(toWireWord);
  }

  async adminList(
    query: LessonsAdminQueryDto,
  ): Promise<PaginatedResult<WireLessonSummary>> {
    const { page, limit, search, version, band, status } = query;
    const qb = this.lessons
      .createQueryBuilder('l')
      .orderBy('l.version', 'DESC')
      .addOrderBy('l.band', 'ASC')
      .addOrderBy('l.order', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);
    if (version) qb.andWhere('l.version = :version', { version });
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
