import Ajv, { type ErrorObject } from 'ajv';
import type { ImportIssue, Lesson } from '@attendx/shared-types';
import { lessonSchema } from './schemas/hsk-lesson.schema';
import { wordSchema } from './schemas/hsk-word.schema';
import { workbookListeningNo } from './audio-filename';
import { imageKeyOf, imageKeys } from './lesson-media';
import { MAX_BAND, lessonIdOf, parseLessonId, versionOf } from './hsk-version';

const ajv = new Ajv({ allErrors: true, strict: false });
const validateLessonFn = ajv.compile(lessonSchema);
const validateWordFn = ajv.compile(wordSchema);

const fmt = (e: ErrorObject) =>
  `${e.instancePath || '/'} ${e.message ?? 'không hợp lệ'}${e.params && 'allowedValues' in e.params ? ` (${(e.params.allowedValues as unknown[]).join(', ')})` : ''}`;

function schemaIssues(
  errors: ErrorObject[] | null | undefined,
  prefix: string,
): ImportIssue[] {
  const seen = new Set<string>();
  const issues: ImportIssue[] = [];
  for (const e of errors ?? []) {
    // `oneOf` sinh rất nhiều lỗi con vô nghĩa (mỗi nhánh một lỗi) — chỉ giữ lỗi ở chính nhánh khớp `type` gần nhất.
    if (
      e.keyword === 'oneOf' ||
      (e.keyword === 'const' && e.instancePath.endsWith('/type'))
    )
      continue;
    const message = `${prefix}${fmt(e)}`;
    if (!seen.has(message)) {
      seen.add(message);
      issues.push({ level: 'error', message, path: e.instancePath });
    }
    if (issues.length >= 25) break;
  }
  if (issues.length === 0 && (errors?.length ?? 0) > 0)
    issues.push({ level: 'error', message: `${prefix}không đúng schema` });
  return issues;
}

export function validateLessonSchema(json: unknown): ImportIssue[] {
  return validateLessonFn(json)
    ? []
    : schemaIssues(validateLessonFn.errors, 'lesson.json: ');
}

export function validateWordSchema(json: unknown, label = ''): ImportIssue[] {
  return validateWordFn(json)
    ? []
    : schemaIssues(validateWordFn.errors, `words.json${label}: `);
}

const err = (message: string): ImportIssue => ({ level: 'error', message });
const warn = (message: string): ImportIssue => ({ level: 'warning', message });

/** Kiểm chéo những điều schema không diễn đạt được. Giả định `lesson` đã qua schema. */
export function crossCheckLesson(lesson: Lesson): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const version = versionOf(lesson);
  if (lesson.band > MAX_BAND[version]) {
    issues.push(
      err(
        `HSK ${version} chỉ có band 1–${MAX_BAND[version]} (bài khai band=${lesson.band}).`,
      ),
    );
  }
  const parsed = parseLessonId(lesson.id);
  if (
    parsed &&
    (parsed.version !== version ||
      parsed.band !== lesson.band ||
      parsed.order !== lesson.order)
  ) {
    issues.push(
      err(
        `id "${lesson.id}" không khớp version=${version}, band=${lesson.band}, order=${lesson.order} (id đúng: "${lessonIdOf(version, lesson.band, lesson.order)}").`,
      ),
    );
  }

  const imgKeys = imageKeys(lesson.media);
  const seenImageKeys = new Set<string>();
  for (const image of lesson.media?.images ?? []) {
    const key = imageKeyOf(image);
    if (!key) continue;
    if (seenImageKeys.has(key))
      issues.push(err(`media.images có khoá ảnh trùng: "${key}".`));
    seenImageKeys.add(key);
  }
  const audioKeys = new Set<string>();
  for (const audio of lesson.media?.audio ?? []) {
    if (!audio.key) continue;
    if (audioKeys.has(audio.key))
      issues.push(err(`media.audio có khoá âm thanh trùng: "${audio.key}".`));
    audioKeys.add(audio.key);
  }
  const listenKeys = new Set<string>();
  for (const block of lesson.blocks) {
    if (block.type !== 'exercises') continue;
    for (const item of block.items) {
      const key = item.type === 'listen' ? item.audio.key : undefined;
      if (!key) continue;
      if (listenKeys.has(key) || audioKeys.has(key))
        issues.push(
          err(`Bài tập ${item.id}: audio.key "${key}" trùng khoá khác.`),
        );
      listenKeys.add(key);
    }
  }
  for (const block of lesson.blocks) {
    if (block.type !== 'exercises') continue;
    const seenNo = new Map<string, string>();
    for (const item of block.items) {
      if (item.type !== 'listen') continue;
      const no = workbookListeningNo(item.explanation)?.toString();
      if (!no) continue;
      const prev = seenNo.get(no);
      if (prev)
        issues.push(
          err(
            `Hai câu nghe cùng nhãn [BT 听力 ${no}] (${prev} và ${item.id}) — không ghép được file -q${no}.`,
          ),
        );
      seenNo.set(no, item.id);
    }
  }
  const needImage = (key: string | undefined, where: string) => {
    if (key !== undefined && !imgKeys.has(key))
      issues.push(
        err(`${where}: ảnh "${key}" không có trong media.images (thiếu key).`),
      );
  };

  const ids = new Set<string>();
  const dup = (id: string, what: string) => {
    if (ids.has(id)) issues.push(err(`Id trùng trong bài: "${id}" (${what}).`));
    ids.add(id);
  };
  const prefix = (id: string) => /^l(\d+)-/.exec(id)?.[1];

  const seenTypes = new Set<string>();
  for (const block of lesson.blocks) {
    dup(block.id, 'block');
    if (seenTypes.has(block.type))
      issues.push(
        err(
          `Bài có hơn một block "${block.type}" — mỗi loại chỉ được một block.`,
        ),
      );
    seenTypes.add(block.type);
    if (
      prefix(block.id) !== undefined &&
      Number(prefix(block.id)) !== lesson.order
    )
      issues.push(
        warn(`Block "${block.id}" có số bài khác order=${lesson.order}.`),
      );

    if (block.type === 'vocabulary') {
      if (new Set(block.wordIds).size !== block.wordIds.length)
        issues.push(err(`Block "${block.id}" có wordId lặp.`));
    } else if (block.type === 'grammar') {
      for (const p of block.points) dup(p.id, 'điểm ngữ pháp');
    } else if (block.type === 'dialogue') {
      const speakers = new Set(block.speakers.map((s) => s.id));
      if (speakers.size !== block.speakers.length)
        issues.push(err(`Block "${block.id}" có speaker id lặp.`));
      block.lines.forEach((l, i) => {
        if (!speakers.has(l.speakerId))
          issues.push(
            err(
              `Block "${block.id}" dòng ${i}: speakerId "${l.speakerId}" không có trong speakers.`,
            ),
          );
      });
    } else if (block.type === 'writing') {
      for (const ch of block.chars)
        if ([...ch].length !== 1)
          issues.push(
            warn(`Block "${block.id}": "${ch}" không phải một chữ Hán đơn.`),
          );
    } else if (block.type === 'exercises') {
      for (const ex of block.items) {
        dup(ex.id, 'bài tập');
        needImage(ex.image, `Bài tập ${ex.id}`);
        if (ex.type === 'mc' || ex.type === 'listen')
          for (const o of ex.options)
            needImage(o.image, `Bài tập ${ex.id} lựa chọn ${o.id}`);
        if (ex.type === 'mc' || ex.type === 'listen') {
          const optionIds = ex.options.map((o) => o.id);
          if (new Set(optionIds).size !== optionIds.length)
            issues.push(err(`Bài tập ${ex.id}: id lựa chọn lặp.`));
          if (!optionIds.includes(ex.answerId))
            issues.push(
              err(
                `Bài tập ${ex.id}: answerId "${ex.answerId}" không nằm trong options.`,
              ),
            );
        } else if (ex.type === 'order') {
          const a = [...ex.tokens].sort().join('\u0000');
          const b = [...ex.answer].sort().join('\u0000');
          if (a !== b)
            issues.push(
              err(`Bài tập ${ex.id}: answer phải là hoán vị của tokens.`),
            );
        } else if (ex.type === 'matching') {
          if (new Set(ex.pairs.map((p) => p.left)).size !== ex.pairs.length)
            issues.push(err(`Bài tập ${ex.id}: cột trái có mục lặp.`));
          if (new Set(ex.pairs.map((p) => p.right)).size !== ex.pairs.length)
            issues.push(
              err(
                `Bài tập ${ex.id}: cột phải có mục lặp (không thể ghép duy nhất).`,
              ),
            );
        } else if (ex.type === 'fill-in') {
          if (!ex.sentence.includes('___'))
            issues.push(
              warn(`Bài tập ${ex.id}: câu điền từ không có chỗ trống "___".`),
            );
        }
      }
      issues.push(...crossCheckSections(block, audioKeys, needImage));
    }
  }
  return issues;
}

type ExercisesBlock = Extract<Lesson['blocks'][number], { type: 'exercises' }>;

/** Kiểm các `sections` của khối bài tập: id duy nhất, itemIds có thật và không thuộc hai phần, khoá ảnh/âm thanh có thật. */
function crossCheckSections(
  block: ExercisesBlock,
  audioKeys: Set<string>,
  needImage: (key: string | undefined, where: string) => void,
): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const sections = block.sections ?? [];
  const itemIds = new Set(block.items.map((i) => i.id));
  const owner = new Map<string, string>();
  const sectionIds = new Set<string>();
  for (const sec of sections) {
    if (sectionIds.has(sec.id))
      issues.push(err(`Phần bài tập "${sec.id}" khai báo hai lần.`));
    sectionIds.add(sec.id);
    for (const id of sec.itemIds) {
      if (!itemIds.has(id))
        issues.push(
          err(`Phần "${sec.id}": bài tập "${id}" không có trong items.`),
        );
      const prev = owner.get(id);
      if (prev === sec.id)
        issues.push(err(`Phần "${sec.id}": bài tập "${id}" lặp.`));
      else if (prev !== undefined)
        issues.push(
          err(`Bài tập "${id}" nằm trong hai phần ("${prev}" và "${sec.id}").`),
        );
      owner.set(id, sec.id);
    }
    for (const key of sec.images ?? []) needImage(key, `Phần "${sec.id}"`);
    if (sec.audioKey !== undefined && !audioKeys.has(sec.audioKey))
      issues.push(
        err(
          `Phần "${sec.id}": audioKey "${sec.audioKey}" không có trong media.audio (thiếu key).`,
        ),
      );
  }
  if (sections.length > 0) {
    const loose = block.items.filter((i) => !owner.has(i.id)).map((i) => i.id);
    if (loose.length > 0)
      issues.push(
        warn(
          `${loose.length} bài tập chưa thuộc phần nào (${loose.slice(0, 5).join(', ')}${loose.length > 5 ? '…' : ''}) — sẽ hiện không có tiêu đề phần.`,
        ),
      );
  }
  return issues;
}

/** Mọi id bền vững mà tiến độ/thống kê của học sinh có thể tham chiếu: block, điểm ngữ pháp, bài tập. */
export function collectStableIds(lesson: Lesson): string[] {
  const out: string[] = [];
  for (const block of lesson.blocks) {
    out.push(block.id);
    if (block.type === 'grammar') block.points.forEach((p) => out.push(p.id));
    if (block.type === 'exercises') block.items.forEach((i) => out.push(i.id));
  }
  return out;
}

export function wordIdsOf(lesson: Lesson): string[] {
  return lesson.blocks.flatMap((b) =>
    b.type === 'vocabulary' ? b.wordIds : [],
  );
}

/** Ước lượng thời gian học (phút, làm tròn lên bội của 5, tối thiểu 10). */
export function estimateMinutes(lesson: Lesson): number {
  let min = 3;
  for (const b of lesson.blocks) {
    if (b.type === 'vocabulary') min += b.wordIds.length * 0.5;
    else if (b.type === 'grammar') min += b.points.length * 3;
    else if (b.type === 'dialogue') min += b.lines.length * 0.4;
    else if (b.type === 'writing') min += b.chars.length * 0.7;
    else min += b.items.length * 0.7;
  }
  return Math.max(10, Math.ceil(min / 5) * 5);
}
