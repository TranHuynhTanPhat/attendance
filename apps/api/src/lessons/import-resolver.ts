import type {
  ImportAssetKind,
  ImportFileInfo,
  ImportIssue,
  ImportUploadItem,
  Lesson,
} from '@attendx/shared-types';
import {
  audioSlots,
  describeSlotNames,
  matchAudioFilename,
} from './audio-filename';
import { imageKeyFromFileName, imageKeyOf, imageKeys } from './lesson-media';

const AUDIO_EXT = /\.(mp3|m4a|wav|ogg|aac)$/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg)$/i;
const PPTX_EXT = /\.pptx?$/i;

export function kindOfPath(path: string): ImportAssetKind | null {
  if (AUDIO_EXT.test(path)) return 'audio';
  if (PPTX_EXT.test(path)) return 'pptx';
  if (IMAGE_EXT.test(path)) return 'image';
  return null;
}

/** Chuẩn hoá đường dẫn: `\`→`/`, bỏ `./`, xử lý `..`; trả null nếu trèo ra ngoài thư mục gốc. */
export function normalizePath(path: string): string | null {
  const out: string[] = [];
  for (const part of path.replace(/\\/g, '/').split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (out.length === 0) return null;
      out.pop();
    } else out.push(part);
  }
  return out.join('/');
}

const baseName = (p: string) => p.replace(/\\/g, '/').split('/').pop() ?? p;
const stripExt = (name: string) => name.replace(/\.[^.]+$/, '');

/** Thư mục Cloudinary hợp lệ: chữ/số/`-`/`_`/`.`/`/`, không `..`, bắt buộc nằm dưới `hsk-lessons/`. */
const FOLDER_OK = /^hsk-lessons\/[A-Za-z0-9_\-./]*$/;
const NAME_OK = /^[A-Za-z0-9_\-.]+$/;
export const isValidFolder = (folder: string) =>
  FOLDER_OK.test(folder) && !folder.includes('..') && !folder.endsWith('.');
export const isValidName = (name: string) =>
  NAME_OK.test(name) && !name.includes('..');

export interface AudioAssignment {
  /** Đường dẫn file trong thư mục kéo vào. */
  path: string;
  /** Vị trí ghi URL trong lesson.json (xem `audio-target.ts`). */
  target: string;
}

export interface ImportResolution {
  audio: AudioAssignment[];
  pptxPath: string | null;
  /** Ảnh trực tiếp trong thư mục bài; `key` suy ra từ tên file (`<id>-<key>.jpg`) để ghép vào `media.images[]`. */
  images: { path: string; key: string }[];
  uploads: ImportUploadItem[];
  unusedFiles: string[];
  /** Tổng số khe audio của bài (đoạn hội thoại + `media.audio[]`) / số khe đã ghép được file. */
  audioEntries: number;
  audioMatched: number;
  issues: ImportIssue[];
}

interface ResolveInput {
  lesson: Lesson;
  lessonDir: string;
  files: ImportFileInfo[];
}

/**
 * Ghép file trong thư mục bài với bài học, HOÀN TOÀN theo tên file (không còn `audio-map.json` — xem
 * `audio-filename.ts` cho quy ước `-p<N>`/`-t<N>`). Hàm thuần: dùng chung cho `plan` (báo cáo) và `commit` (server
 * tự kiểm lại, không tin client).
 * - Audio: mọi file `.mp3/.m4a/.wav/.ogg/.aac` trong thư mục bài (đệ quy, thường nằm ở `<bài>/audio/`) được thử khớp
 *   theo tên. Đúng quy ước nhưng số/chữ cái sai khe ⇒ LỖI (không đoán); không theo quy ước ⇒ cảnh báo "không dùng",
 *   KHÔNG tải lên.
 * - PPTX: file `.pptx` duy nhất nằm trực tiếp trong thư mục bài (nhiều hơn một ⇒ lỗi) → `hsk-lessons/<id>/`.
 * - Ảnh: ảnh nằm trực tiếp trong thư mục bài → `hsk-lessons/<id>/images/`.
 */
export function resolveImport(input: ResolveInput): ImportResolution {
  const lessonId = input.lesson.id;
  const issues: ImportIssue[] = [];
  const lessonDir = normalizePath(input.lessonDir) ?? '';
  const files = input.files.flatMap((f) => {
    const path = normalizePath(f.path);
    return path ? [{ path, size: f.size }] : [];
  });
  const prefix = lessonDir ? `${lessonDir.toLowerCase()}/` : '';
  const inLessonDir = (p: string) =>
    lessonDir === '' || p.toLowerCase().startsWith(prefix);
  const relInLessonDir = (p: string) =>
    lessonDir === '' ? p : p.slice(lessonDir.length + 1);
  const size = (p: string) => files.find((f) => f.path === p)?.size ?? 0;

  const slots = audioSlots(input.lesson);
  const audio: AudioAssignment[] = [];
  const usedTargets = new Set<string>();
  const unusedFiles: string[] = [];

  for (const f of files.filter(
    (f) => inLessonDir(f.path) && AUDIO_EXT.test(f.path),
  )) {
    const result = matchAudioFilename(baseName(f.path), slots);
    if (!result.matched) {
      if (result.issue)
        issues.push({ level: 'error', path: f.path, message: result.issue });
      else unusedFiles.push(f.path);
      continue;
    }
    if (usedTargets.has(result.target)) {
      issues.push({
        level: 'error',
        path: f.path,
        message: `Hai file cùng khớp vào một chỗ trong bài (${result.target}): kiểm lại số thứ tự trong tên file.`,
      });
      continue;
    }
    usedTargets.add(result.target);
    audio.push({ path: f.path, target: result.target });
  }
  if (unusedFiles.length > 0) {
    issues.push({
      level: 'warning',
      message: `${unusedFiles.length} file âm thanh trong thư mục bài không theo quy ước đặt tên ("-p<số>", "-t<số>", "-q<số câu nghe>" hoặc "-<khoá>") nên không ghép được vào bài (không tải lên): ${unusedFiles.map(baseName).join(', ')}. Tên dùng được cho bài này: ${describeSlotNames(slots) || '(bài chưa khai khe âm thanh nào)'}.`,
    });
  }

  // PPTX: file .pptx duy nhất nằm trực tiếp trong thư mục bài.
  const direct = (test: RegExp) =>
    files.filter(
      (f) =>
        inLessonDir(f.path) &&
        test.test(f.path) &&
        !relInLessonDir(f.path).includes('/'),
    );
  const pptxFiles = direct(PPTX_EXT);
  let pptxPath: string | null = null;
  if (pptxFiles.length === 1) pptxPath = pptxFiles[0].path;
  else if (pptxFiles.length > 1) {
    issues.push({
      level: 'error',
      message: `Thư mục bài có ${pptxFiles.length} file PowerPoint (${pptxFiles.map((d) => baseName(d.path)).join(', ')}) — chỉ để lại một file.`,
    });
  }
  const images = direct(IMAGE_EXT).map((f) => ({
    path: f.path,
    key: imageKeyFromFileName(baseName(f.path), lessonId),
  }));
  const seenKeys = new Map<string, string>();
  for (const img of images) {
    const other = seenKeys.get(img.key);
    if (other)
      issues.push({
        level: 'error',
        path: img.path,
        message: `Hai file ảnh cùng khoá "${img.key}" ("${baseName(other)}" và "${baseName(img.path)}") — đổi tên một file.`,
      });
    seenKeys.set(img.key, img.path);
  }
  // Ảnh được bài tập/phần tham chiếu nhưng không có file và cũng chưa có URL → báo (cảnh báo: bài vẫn nhập được).
  const haveUrl = new Set(
    (input.lesson.media?.images ?? [])
      .filter((i) => i.url)
      .flatMap((i) => {
        const k = imageKeyOf(i);
        return k ? [k] : [];
      }),
  );
  const referenced = referencedImageKeys(input.lesson);
  const declared = imageKeys(input.lesson.media);
  const missingFiles = [...referenced].filter(
    (k) => declared.has(k) && !seenKeys.has(k) && !haveUrl.has(k),
  );
  if (missingFiles.length > 0) {
    issues.push({
      level: 'warning',
      message: `${missingFiles.length} ảnh được bài tập tham chiếu nhưng chưa có file ("${lessonId}-<khoá>.jpg") trong thư mục bài: ${missingFiles.slice(0, 8).join(', ')}${missingFiles.length > 8 ? '…' : ''}`,
    });
  }

  const lessonFolder = `hsk-lessons/${lessonId}`;
  const uploads: ImportUploadItem[] = audio.map((a) => ({
    path: a.path,
    kind: 'audio',
    size: size(a.path),
    folder: `${lessonFolder}/audio`,
    name: stripExt(baseName(a.path)),
  }));
  if (pptxPath) {
    uploads.push({
      path: pptxPath,
      kind: 'pptx',
      size: size(pptxPath),
      folder: lessonFolder,
      name: baseName(pptxPath),
    });
  }
  for (const img of images) {
    uploads.push({
      path: img.path,
      kind: 'image',
      size: size(img.path),
      folder: `${lessonFolder}/images`,
      name: stripExt(baseName(img.path)),
    });
  }

  for (const u of uploads) {
    if (!isValidName(u.name) || !isValidFolder(u.folder)) {
      issues.push({
        level: 'error',
        path: u.path,
        message: `Tên/thư mục đích của "${u.path}" chứa ký tự không hợp lệ cho Cloudinary (${u.folder}/${u.name}).`,
      });
    }
  }

  return {
    audio,
    pptxPath,
    images,
    uploads,
    unusedFiles,
    audioEntries: slots.length,
    audioMatched: audio.length,
    issues,
  };
}

/** Mọi khoá ảnh mà bài tập (câu, lựa chọn) và phần bài tập tham chiếu. */
export function referencedImageKeys(lesson: Lesson): Set<string> {
  const out = new Set<string>();
  for (const block of lesson.blocks) {
    if (block.type !== 'exercises') continue;
    for (const ex of block.items) {
      if (ex.image) out.add(ex.image);
      if (ex.type === 'mc' || ex.type === 'listen')
        for (const o of ex.options) if (o.image) out.add(o.image);
    }
    for (const sec of block.sections ?? [])
      for (const k of sec.images ?? []) out.add(k);
  }
  return out;
}
