import type {
  ImportAssetKind,
  ImportFileInfo,
  ImportIssue,
  ImportUploadItem,
  Lesson,
} from '@attendx/shared-types';
import {
  AudioMapEntry,
  AudioMapFormatError,
  parseAudioMap,
} from './audio-map.parser';
import { validateTarget } from './audio-target';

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

const join = (...parts: string[]) =>
  normalizePath(parts.filter(Boolean).join('/'));
const baseName = (p: string) => p.replace(/\\/g, '/').split('/').pop() ?? p;
const stripExt = (name: string) => name.replace(/\.[^.]+$/, '');

/** Thư mục Cloudinary hợp lệ: chữ/số/`-`/`_`/`.`/`/`, không `..`, bắt buộc nằm dưới `hsk-lessons/`. */
const FOLDER_OK = /^hsk-lessons\/[A-Za-z0-9_\-./]*$/;
const NAME_OK = /^[A-Za-z0-9_\-.]+$/;
export const isValidFolder = (folder: string) =>
  FOLDER_OK.test(folder) && !folder.includes('..') && !folder.endsWith('.');
export const isValidName = (name: string) =>
  NAME_OK.test(name) && !name.includes('..');

/** `hsk-lessons/hsk1-l01/audio/x.mp3` → thư mục `hsk-lessons/hsk1-l01/audio`, tên (bỏ đuôi) `x`. */
export function splitCloudinaryPath(path: string): {
  folder: string;
  name: string;
} {
  const clean = path.replace(/^\/+/, '');
  const slash = clean.lastIndexOf('/');
  return {
    folder: slash === -1 ? '' : clean.slice(0, slash),
    name: stripExt(clean.slice(slash + 1)),
  };
}

export interface AudioAssignment {
  /** Đường dẫn file trong thư mục kéo vào. */
  path: string;
  /** Vị trí ghi URL trong lesson.json. */
  target: string;
  entry: AudioMapEntry;
}

export interface ImportResolution {
  audio: AudioAssignment[];
  pptxPath: string | null;
  images: { path: string }[];
  uploads: ImportUploadItem[];
  unusedFiles: string[];
  /** Số mục audio-map của bài / số mục ghép được file hợp lệ. */
  audioEntries: number;
  audioMatched: number;
  issues: ImportIssue[];
}

interface ResolveInput {
  lesson: Lesson;
  audioMap?: unknown;
  audioMapDir?: string;
  lessonDir: string;
  files: ImportFileInfo[];
}

/**
 * Ghép audio-map + quy tắc PowerPoint/ảnh với danh sách file của thư mục được kéo vào. Hàm thuần: dùng chung cho
 * `plan` (báo cáo) và `commit` (server tự kiểm lại, không tin client).
 * - Mỗi mục audio-map của bài: `file` phải có trong thư mục (tìm: từ thư mục audio-map → từ thư mục bài → theo TÊN
 *   trong thư mục bài, mơ hồ ⇒ lỗi); `target` phải trỏ tới một trường URL có thật trong `lesson.json`; đích Cloudinary
 *   lấy từ `cloudinary` (bỏ đuôi file — Cloudinary tự thêm đuôi vào URL).
 * - PPTX: file `.pptx` duy nhất nằm trực tiếp trong thư mục bài (nhiều hơn một ⇒ lỗi), lên `<thư mục cha của audio>/`
 *   hoặc `hsk-lessons/<id>/`. Ảnh: ảnh nằm trực tiếp trong thư mục bài.
 */
export function resolveImport(input: ResolveInput): ImportResolution {
  const lessonId = input.lesson.id;
  const issues: ImportIssue[] = [];
  const lessonDir = normalizePath(input.lessonDir) ?? '';
  const mapDir = normalizePath(input.audioMapDir ?? '') ?? '';
  const files = input.files.flatMap((f) => {
    const path = normalizePath(f.path);
    return path ? [{ path, size: f.size }] : [];
  });
  const byLower = new Map(files.map((f) => [f.path.toLowerCase(), f]));
  const prefix = lessonDir ? `${lessonDir.toLowerCase()}/` : '';
  const inLessonDir = (p: string) =>
    lessonDir === '' || p.toLowerCase().startsWith(prefix);
  const relInLessonDir = (p: string) =>
    lessonDir === '' ? p : p.slice(lessonDir.length + 1);

  const locate = (file: string, what: string): string | null => {
    for (const c of [join(mapDir, file), join(lessonDir, file)]) {
      const hit = c ? byLower.get(c.toLowerCase()) : undefined;
      if (hit) return hit.path;
    }
    const base = baseName(file).toLowerCase();
    const sameName = files.filter(
      (f) => inLessonDir(f.path) && baseName(f.path).toLowerCase() === base,
    );
    if (sameName.length === 1) return sameName[0].path;
    if (sameName.length > 1) {
      issues.push({
        level: 'error',
        path: file,
        message: `Tên file "${file}" (${what}) khớp ${sameName.length} file trong thư mục bài — ghi đường dẫn đầy đủ trong audio-map.`,
      });
      return null;
    }
    issues.push({
      level: 'error',
      path: file,
      message: `Không thấy file "${file}" (${what}) trong thư mục đã kéo.`,
    });
    return null;
  };

  let entries: AudioMapEntry[] = [];
  if (input.audioMap !== undefined) {
    try {
      const parsed = parseAudioMap(input.audioMap);
      entries = parsed.entries.filter((e) => e.lesson === lessonId);
      if (entries.length === 0)
        issues.push({
          level: 'warning',
          message: `audio-map không có mục nào cho bài ${lessonId} — bài nhập không kèm bản ghi âm.`,
        });
      if (parsed.skipped > 0)
        issues.push({
          level: 'warning',
          message: `audio-map có ${parsed.skipped} mục thiếu lesson/file/target/cloudinary (đã bỏ qua).`,
        });
    } catch (e) {
      if (e instanceof AudioMapFormatError)
        issues.push({ level: 'error', message: e.message });
      else throw e;
    }
  }

  const audio: AudioAssignment[] = [];
  const targets = new Set<string>();
  const destinations = new Map<string, string>();
  const uploads: ImportUploadItem[] = [];
  const size = (p: string) => files.find((f) => f.path === p)?.size ?? 0;
  const seenPath = new Set<string>();
  let audioFolder: string | null = null;

  for (const entry of entries) {
    const label = `${entry.file} → ${entry.target}`;
    if (!AUDIO_EXT.test(entry.file)) {
      issues.push({
        level: 'error',
        path: entry.file,
        message: `"${entry.file}" không phải file âm thanh (mp3/m4a/wav/ogg/aac).`,
      });
      continue;
    }
    const targetError = validateTarget(input.lesson, entry.target);
    if (targetError) {
      issues.push({
        level: 'error',
        message: `${targetError} (mục ${entry.file})`,
      });
      continue;
    }
    if (targets.has(entry.target)) {
      issues.push({
        level: 'error',
        message: `Hai mục audio-map cùng ghi vào ${entry.target}.`,
      });
      continue;
    }
    const { folder, name } = splitCloudinaryPath(entry.cloudinary);
    if (!isValidFolder(folder) || !isValidName(name)) {
      issues.push({
        level: 'error',
        message: `cloudinary "${entry.cloudinary}" (mục ${label}) không hợp lệ: phải nằm dưới "hsk-lessons/" và chỉ gồm chữ, số, - _ . /`,
      });
      continue;
    }
    const key = `${folder}/${name}`;
    const clash = destinations.get(key);
    if (clash && clash !== entry.file) {
      issues.push({
        level: 'error',
        message: `"${entry.file}" và "${clash}" cùng đích Cloudinary ${key}.`,
      });
      continue;
    }
    const path = locate(entry.file, entry.target);
    if (!path) continue;
    if (seenPath.has(path) && destinations.get(key) !== entry.file) {
      issues.push({
        level: 'error',
        path,
        message: `File "${path}" xuất hiện ở nhiều mục audio-map với đích khác nhau.`,
      });
      continue;
    }
    targets.add(entry.target);
    destinations.set(key, entry.file);
    audioFolder ??= folder;
    audio.push({ path, target: entry.target, entry });
    if (!seenPath.has(path)) {
      seenPath.add(path);
      uploads.push({ path, kind: 'audio', size: size(path), folder, name });
    }
    checkLines(input.lesson, entry, issues);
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
  const images = direct(IMAGE_EXT).map((f) => ({ path: f.path }));

  const lessonFolder = audioFolder
    ? audioFolder.replace(/\/audio$/, '')
    : `hsk-lessons/${lessonId}`;
  if (pptxPath)
    uploads.push({
      path: pptxPath,
      kind: 'pptx',
      size: size(pptxPath),
      folder: lessonFolder,
      name: baseName(pptxPath),
    });
  for (const img of images)
    uploads.push({
      path: img.path,
      kind: 'image',
      size: size(img.path),
      folder: `${lessonFolder}/images`,
      name: stripExt(baseName(img.path)),
    });

  for (const u of uploads) {
    if (!isValidName(u.name) || !isValidFolder(u.folder)) {
      issues.push({
        level: 'error',
        path: u.path,
        message: `Tên/thư mục đích của "${u.path}" chứa ký tự không hợp lệ cho Cloudinary (${u.folder}/${u.name}).`,
      });
    }
  }

  // File âm thanh trong thư mục bài mà audio-map không nhắc → cảnh báo, KHÔNG tải.
  const unusedFiles = files
    .filter(
      (f) =>
        inLessonDir(f.path) && AUDIO_EXT.test(f.path) && !seenPath.has(f.path),
    )
    .map((f) => f.path);
  if (unusedFiles.length > 0)
    issues.push({
      level: 'warning',
      message: `${unusedFiles.length} file âm thanh trong thư mục bài không được audio-map nhắc tới (không tải lên).`,
    });

  return {
    audio,
    pptxPath,
    images,
    uploads,
    unusedFiles,
    audioEntries: entries.length,
    audioMatched: audio.length,
    issues,
  };
}

/** `lines: "1-2"` của mục audio-map phải khớp `fromLine`/`toLine` của đoạn mà `target` trỏ tới (cảnh báo nếu lệch). */
function checkLines(
  lesson: Lesson,
  entry: AudioMapEntry,
  issues: ImportIssue[],
): void {
  const m = /^blocks\[dialogue\]\.passages\[(\d+)\]\.audioUrl$/.exec(
    entry.target,
  );
  const range = entry.lines ? /^(\d+)\s*-\s*(\d+)$/.exec(entry.lines) : null;
  if (!m || !range) return;
  const block = lesson.blocks.find((b) => b.type === 'dialogue');
  const passage =
    block?.type === 'dialogue' ? block.passages?.[Number(m[1])] : undefined;
  if (
    passage &&
    (passage.fromLine !== Number(range[1]) ||
      passage.toLine !== Number(range[2]))
  ) {
    issues.push({
      level: 'warning',
      message: `${entry.file}: audio-map ghi lines ${entry.lines} nhưng đoạn ${passage.id} phủ ${passage.fromLine}-${passage.toLine}.`,
    });
  }
}
