import { createHash } from 'crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import type {
  ImportBundle,
  ImportCommitRequest,
  ImportCommitResult,
  ImportIssue,
  ImportPlanReport,
  Lesson as WireLesson,
  LessonMedia,
  UploadedAsset,
  Word as WireWord,
} from '@attendx/shared-types';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { User } from '../users/user.entity';
import { imageKeyOf } from './lesson-media';
import { LessonsService } from './lessons.service';
import { LessonAsset, LessonAssetKind } from './lesson-asset.entity';
import { Lesson, LessonStatus } from './lesson.entity';
import {
  collectStableIds,
  crossCheckLesson,
  estimateMinutes,
  validateLessonSchema,
  validateWordSchema,
  wordIdsOf,
} from './lesson-validation';
import { setTarget } from './audio-target';
import {
  ImportResolution,
  isValidFolder,
  isValidName,
  resolveImport,
} from './import-resolver';
import { Word } from './word.entity';
import { MAX_BAND, versionOf } from './hsk-version';

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

interface Analysis {
  report: ImportPlanReport;
  lesson: WireLesson | null;
  words: Map<string, WireWord>;
  resolution: ImportResolution | null;
  existing: Lesson | null;
  wordsToWrite: { word: WireWord; row: Word | null }[];
}

/**
 * JSON có thứ tự khoá ổn định: Postgres `jsonb` lưu lại khoá theo thứ tự riêng (ngắn trước, rồi theo bảng chữ cái)
 * nên so `JSON.stringify` trực tiếp giữa dữ liệu vừa đọc từ DB và dữ liệu từ file luôn lệch → từ giống hệt bị
 * báo "khác bản cũ" ở mỗi lần import lại.
 */
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, val]) => [k, canonical(val)]),
    );
  }
  return v ?? null;
}
const json = (v: unknown) => JSON.stringify(canonical(v));

const sameWord = (row: Word, w: WireWord): boolean =>
  row.version === versionOf(w) &&
  row.hanzi === w.hanzi &&
  row.pinyin === w.pinyin &&
  row.band === w.band &&
  (row.partOfSpeech ?? null) === (w.partOfSpeech ?? null) &&
  json(row.meaning) === json(w.meaning) &&
  json(row.example) === json(w.example) &&
  json(row.radicals) === json(w.radicals);

const kindToEntity = {
  pptx: LessonAssetKind.PPTX,
  image: LessonAssetKind.IMAGE,
  audio: LessonAssetKind.AUDIO,
} as const;

@Injectable()
export class LessonImportService {
  constructor(
    @InjectRepository(Lesson) private readonly lessons: Repository<Lesson>,
    @InjectRepository(Word) private readonly words: Repository<Word>,
    private readonly dataSource: DataSource,
    private readonly cloudinary: CloudinaryService,
    private readonly lessonsService: LessonsService,
  ) {}

  /** Pha 1: phân tích, không ghi gì. */
  async plan(bundle: ImportBundle): Promise<ImportPlanReport> {
    return (await this.analyze(bundle)).report;
  }

  /**
   * Pha 2: tải MỘT file lên Cloudinary vào đúng thư mục/tên mà bước `plan` đã chỉ định. `overwrite: true` nên tải
   * lại file đã sửa thì thay nội dung; gọi lại cùng file là an toàn.
   */
  async uploadFile(
    file: Express.Multer.File,
    lessonId: string,
    kind: 'pptx' | 'image' | 'audio',
    folder: string,
    name: string,
  ): Promise<UploadedAsset> {
    if (!isValidFolder(folder) || !isValidName(name)) {
      throw new BadRequestException(
        'Thư mục hoặc tên đích Cloudinary không hợp lệ',
      );
    }
    const hash = createHash('sha256').update(file.buffer).digest('hex');
    const stored = await this.cloudinary.upload(file.buffer, name, folder, {
      overwrite: true,
    });
    return {
      url: stored.url,
      publicId: stored.publicId,
      resourceType: stored.resourceType,
      hash,
      bytes: file.size,
      mime: file.mimetype,
    };
  }

  /** Pha 3: kiểm lại toàn bộ rồi ghi DB trong một transaction, điền `media` (pptx, ảnh, bản ghi âm) vào lesson. */
  async commit(
    req: ImportCommitRequest,
    user: User,
  ): Promise<ImportCommitResult> {
    const a = await this.analyze(req);
    if (!a.report.ok || !a.lesson || !a.resolution) {
      throw new BadRequestException({
        message: 'Gói bài học không hợp lệ',
        issues: a.report.issues,
      });
    }
    const { lesson, resolution, existing } = a;
    const uploaded = req.uploaded ?? {};

    for (const item of resolution.uploads) {
      const asset = uploaded[item.path];
      if (!asset)
        throw new BadRequestException(`Chưa tải lên file "${item.path}"`);
      // Đích do SERVER tính từ tên file (xem `import-resolver.ts`): asset phải nằm đúng đó và thuộc cloud của mình
      // (client không tự chọn URL).
      if (
        asset.publicId !== `${item.folder}/${item.name}` ||
        !this.cloudinary.isOwnAsset(asset.url, asset.publicId)
      ) {
        throw new BadRequestException(
          `Asset của "${item.path}" không phải file do hệ thống này tải lên đúng đích`,
        );
      }
    }

    // Điền URL vào lesson.json: audio theo tên file (media.audio[N].url, passages[N].audioUrl…, xem
    // `audio-filename.ts`), pptx/ảnh theo file trong thư mục (thắng giá trị tác giả điền sẵn; không có file mới thì
    // giữ giá trị cũ).
    const finalLesson: WireLesson = structuredClone(lesson);
    finalLesson.version = versionOf(lesson); // ghi tường minh (bài cũ không có trường này ⇒ 3.0)
    for (const a of resolution.audio) {
      setTarget(finalLesson, a.target, uploaded[a.path].url);
    }
    const authored = lesson.media;
    const previous = existing?.content.media;
    finalLesson.media = {
      ...(finalLesson.media ?? {}),
      pptxUrl: resolution.pptxPath
        ? uploaded[resolution.pptxPath].url
        : (authored?.pptxUrl ?? previous?.pptxUrl ?? null),
      images: mergeImages(
        authored?.images ?? [],
        previous?.images ?? [],
        resolution.images.map((i) => ({
          key: i.key,
          url: uploaded[i.path].url,
        })),
      ),
    };
    const schemaIssues = validateLessonSchema(finalLesson);
    if (schemaIssues.length) {
      throw new BadRequestException({
        message: 'lesson.json sau khi điền URL không hợp lệ',
        issues: schemaIssues,
      });
    }

    const oldAssets: LessonAsset[] = [];
    let wordsCreated = 0;
    let wordsUpdated = 0;
    let assetsLinked = 0;
    const status = existing?.status ?? LessonStatus.DRAFT;

    await this.dataSource.transaction(async (manager) => {
      for (const { word: incoming, row } of a.wordsToWrite) {
        if (row && !req.overwriteWords) continue;
        const target = row ?? manager.create(Word, { id: incoming.id });
        target.hanzi = incoming.hanzi;
        target.pinyin = incoming.pinyin;
        target.version = versionOf(incoming);
        target.band = incoming.band;
        target.partOfSpeech = incoming.partOfSpeech ?? null;
        target.meaning = incoming.meaning;
        target.example = incoming.example ?? null;
        target.radicals = incoming.radicals?.length ? incoming.radicals : null;
        // Ghi đè không xoá mp3 của từ nếu bản soạn mới không có `audioUrl`.
        if (!row) {
          target.audioUrl = incoming.audioUrl ?? null;
          target.audioPublicId = null;
          target.audioResourceType = null;
        } else if (incoming.audioUrl) {
          target.audioUrl = incoming.audioUrl;
          target.audioPublicId = null;
          target.audioResourceType = null;
        }
        await manager.save(Word, target);
        if (row) wordsUpdated++;
        else wordsCreated++;
      }

      await manager.save(Lesson, {
        id: finalLesson.id,
        version: versionOf(finalLesson),
        band: finalLesson.band,
        order: finalLesson.order,
        title: finalLesson.title,
        summary: finalLesson.summary,
        content: finalLesson,
        schemaVersion: finalLesson.schemaVersion,
        status,
        wordCount: wordIdsOf(finalLesson).length,
        blockTypes: [...new Set(finalLesson.blocks.map((b) => b.type))],
        estMinutes: estimateMinutes(finalLesson),
        ...(existing ? {} : { createdBy: { id: user.id } as User }),
      });

      // Asset: thay toàn bộ dòng của bài
      oldAssets.push(
        ...(await manager.find(LessonAsset, {
          where: { lessonId: finalLesson.id },
        })),
      );
      await manager.delete(LessonAsset, { lessonId: finalLesson.id });
      const rows = resolution.uploads.map((item): Partial<LessonAsset> => {
        const asset = uploaded[item.path];
        // Audio: `ref` = vị trí ghi trong lesson.json (một file có thể ghi vào nhiều vị trí — lấy vị trí đầu).
        const assignment = resolution.audio.find((a) => a.path === item.path);
        return {
          lessonId: finalLesson.id,
          kind: kindToEntity[item.kind],
          ref: assignment?.target ?? null,
          url: asset.url,
          publicId: asset.publicId,
          resourceType: asset.resourceType,
          fileHash: asset.hash,
          bytes: asset.bytes,
          mime: asset.mime,
        };
      });
      if (rows.length) await manager.insert(LessonAsset, rows);
      assetsLinked = rows.length;
    });

    // Asset của lần import trước mà lần này không còn dùng → dọn (best-effort, sau khi transaction đã chốt).
    await this.lessonsService.destroyUnusedAssets(oldAssets);

    return {
      lessonId: finalLesson.id,
      status,
      wordsCreated,
      wordsUpdated,
      assetsLinked,
      lesson: finalLesson,
    };
  }

  private async analyze(bundle: ImportBundle): Promise<Analysis> {
    const issues: ImportIssue[] = [];
    const empty = (lessonId: string | null): Analysis => ({
      report: {
        lessonId,
        ok: false,
        issues,
        newWords: [],
        existingWords: [],
        changedWords: [],
        uploads: [],
        unusedFiles: [],
        audioEntries: 0,
        audioMatched: 0,
        lessonExists: false,
        lessonPublished: false,
        removedIds: [],
      },
      lesson: null,
      words: new Map(),
      resolution: null,
      existing: null,
      wordsToWrite: [],
    });

    const raw = bundle.lesson;
    const rawId =
      raw &&
      typeof raw === 'object' &&
      typeof (raw as { id?: unknown }).id === 'string'
        ? (raw as { id: string }).id
        : null;
    const schemaIssues = validateLessonSchema(raw);
    if (schemaIssues.length) {
      issues.push(...schemaIssues);
      return empty(rawId);
    }
    const lesson = raw as WireLesson;
    issues.push(...crossCheckLesson(lesson));

    // Từ vựng trong gói
    const words = new Map<string, WireWord>();
    (bundle.words ?? []).forEach((w, i) => {
      const wordIssues = validateWordSchema(w, `[${i}]`);
      if (wordIssues.length) return void issues.push(...wordIssues);
      const word = w as WireWord;
      // Từ không khai `version` thừa hưởng phiên bản của bài đang nhập (words.json cũ không có trường này).
      if (word.version && word.version !== versionOf(lesson)) {
        issues.push({
          level: 'error',
          message: `Từ "${word.id}" khai version ${word.version} nhưng bài là HSK ${versionOf(lesson)} — mỗi bài chỉ nhập từ cùng phiên bản.`,
        });
      }
      word.version = versionOf(lesson);
      if (word.band > MAX_BAND[word.version]) {
        issues.push({
          level: 'error',
          message: `Từ "${word.id}": HSK ${word.version} chỉ có band 1–${MAX_BAND[word.version]} (khai band=${word.band}).`,
        });
      }
      const prev = words.get(word.id);
      if (prev && json(prev) !== json(word)) {
        issues.push({
          level: 'error',
          message: `Từ "${word.id}" xuất hiện nhiều lần trong gói với nội dung khác nhau.`,
        });
      }
      if (
        word.radicals !== undefined &&
        !(
          Array.isArray(word.radicals) &&
          word.radicals.every((r) => typeof r === 'string')
        )
      ) {
        issues.push({
          level: 'error',
          message: `Từ "${word.id}": radicals phải là mảng chuỗi.`,
        });
      }
      words.set(word.id, word);
    });

    const lessonWordIds = wordIdsOf(lesson);
    const dbWords = await this.words.find({
      where: { id: In([...new Set([...lessonWordIds, ...words.keys()])]) },
    });
    const dbById = new Map(dbWords.map((r) => [r.id, r]));

    // Id từ là khoá toàn cục: một id chỉ thuộc MỘT phiên bản. Từ cùng id đã có ở phiên bản khác thì không ghi đè
    // được (sẽ làm hỏng bài của phiên bản kia) — người soạn phải đặt id riêng cho bản này (vd `w-2-nihao`).
    for (const id of new Set([...lessonWordIds, ...words.keys()])) {
      const row = dbById.get(id);
      if (row && row.version !== versionOf(lesson)) {
        issues.push({
          level: 'error',
          message: `Từ "${id}" đã thuộc HSK ${row.version} trong CSDL; bài này là HSK ${versionOf(lesson)}. Id từ là duy nhất toàn hệ thống — hãy đặt id khác cho bản ${versionOf(lesson)}.`,
        });
      }
    }

    for (const id of lessonWordIds) {
      if (!words.has(id) && !dbById.has(id)) {
        issues.push({
          level: 'error',
          message: `Từ "${id}" (trong block vocabulary) không có trong words.json/all-words.json và cũng chưa có trong CSDL.`,
        });
      }
    }

    const newWords: string[] = [];
    const existingWords: string[] = [];
    const changedWords: string[] = [];
    const wordsToWrite: Analysis['wordsToWrite'] = [];
    for (const word of words.values()) {
      const row = dbById.get(word.id) ?? null;
      wordsToWrite.push({ word, row });
      if (!row) newWords.push(word.id);
      else if (sameWord(row, word)) existingWords.push(word.id);
      else changedWords.push(word.id);
    }
    if (changedWords.length) {
      issues.push({
        level: 'warning',
        message: bundle.overwriteWords
          ? `${changedWords.length} từ đã có trong CSDL với nội dung khác — sẽ bị ghi đè (${changedWords.slice(0, 5).join(', ')}…).`
          : `${changedWords.length} từ đã có trong CSDL với nội dung khác — giữ bản cũ (bật "ghi đè từ đã có" để cập nhật): ${changedWords.slice(0, 5).join(', ')}…`,
      });
    }

    // File trong thư mục (audio ghép theo tên file, xem `audio-filename.ts`)
    const files = (Array.isArray(bundle.files) ? bundle.files : []).filter(
      (f) => f && typeof f.path === 'string' && typeof f.size === 'number',
    );
    const resolution = resolveImport({
      lesson,
      lessonDir: bundle.lessonDir,
      files,
    });
    issues.push(...resolution.issues);
    for (const item of resolution.uploads) {
      if (item.size > MAX_UPLOAD_BYTES) {
        issues.push({
          level: 'error',
          path: item.path,
          message: `File "${item.path}" nặng ${(item.size / 1048576).toFixed(1)} MB, vượt giới hạn ${MAX_UPLOAD_BYTES / 1048576} MB.`,
        });
      }
    }

    // So với bản đã có trong CSDL
    const existing = await this.lessons.findOne({ where: { id: lesson.id } });
    const clash = await this.lessons.findOne({
      where: {
        version: versionOf(lesson),
        band: lesson.band,
        order: lesson.order,
      },
    });
    if (clash && clash.id !== lesson.id) {
      issues.push({
        level: 'error',
        message: `HSK ${versionOf(lesson)} band ${lesson.band}, thứ tự ${lesson.order} đã thuộc bài "${clash.id}".`,
      });
    }
    let removedIds: string[] = [];
    if (existing) {
      const now = new Set(collectStableIds(lesson));
      removedIds = collectStableIds(existing.content).filter(
        (id) => !now.has(id),
      );
      if (removedIds.length) {
        const shown = removedIds.slice(0, 6).join(', ');
        if (existing.status === LessonStatus.PUBLISHED && !bundle.force) {
          issues.push({
            level: 'error',
            message: `Bài đã đăng, bản mới làm mất ${removedIds.length} id (${shown}…) mà tiến độ học sinh có thể đang tham chiếu. Xác nhận bằng "force" nếu chủ ý.`,
          });
        } else {
          issues.push({
            level: 'warning',
            message: `Bản mới không còn ${removedIds.length} id của bản cũ: ${shown}…`,
          });
        }
      }
    }

    const from =
      existing?.content.media?.pptxUrl ?? lesson.media?.pptxUrl ?? null;
    const report: ImportPlanReport = {
      lessonId: lesson.id,
      ok: !issues.some((i) => i.level === 'error'),
      issues,
      newWords,
      existingWords,
      changedWords,
      uploads: resolution.uploads,
      unusedFiles: resolution.unusedFiles,
      audioEntries: resolution.audioEntries,
      audioMatched: resolution.audioMatched,
      lessonExists: !!existing,
      lessonPublished: existing?.status === LessonStatus.PUBLISHED,
      removedIds,
      mediaChange: resolution.pptxPath
        ? { from, to: resolution.pptxPath }
        : undefined,
    };
    return { report, lesson, words, resolution, existing, wordsToWrite };
  }
}

type MediaImage = NonNullable<LessonMedia['images']>[number];

/**
 * Danh sách `media.images[]` sau import: giữ ảnh tác giả khai (`key`, `alt`), điền URL theo thứ tự ưu tiên
 * file mới tải lên > URL tác giả điền sẵn > URL của bản đã lưu cùng khoá; file không khớp ảnh nào thì thêm mới
 * (`{ url, key }`). Ảnh KHÔNG có `key` (bản soạn cũ) vẫn được giữ nguyên như trước.
 */
export function mergeImages(
  authored: MediaImage[],
  previous: MediaImage[],
  uploads: { key: string; url: string }[],
): MediaImage[] {
  const uploadByKey = new Map(uploads.map((u) => [u.key, u.url]));
  const previousByKey = new Map(
    previous.flatMap((p) => {
      const k = imageKeyOf(p);
      return k && p.url ? [[k, p.url] as const] : [];
    }),
  );
  const used = new Set<string>();
  const merged = authored.map((img) => {
    const key = imageKeyOf(img);
    if (!key) return img;
    used.add(key);
    const url =
      uploadByKey.get(key) ?? (img.url || previousByKey.get(key) || '');
    return { ...img, key, url };
  });
  for (const u of uploads) {
    if (!used.has(u.key)) merged.push({ key: u.key, url: u.url });
  }
  // Không khai ảnh nào và không có file mới: giữ nguyên bản đã lưu (hành vi cũ).
  return merged.length === 0 ? previous : merged;
}
