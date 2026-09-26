import type {
  AudioTrack,
  ImportAssetKind,
  ImportFileInfo,
  ImportIssue,
  ImportUploadItem,
} from '@attendx/shared-types';
import {
  AudioMapFormatError,
  LessonAudioConfig,
  parseAudioMap,
} from './audio-map.parser';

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

/** Đích trên Cloudinary theo `cloudinaryFolder` của audio-map (mặc định `hsk-lessons/<id>/…` như quy ước của skill soạn bài). */
export function cloudinaryTarget(
  lessonId: string,
  kind: ImportAssetKind,
  path: string,
  configuredFolder: string | null,
): { folder: string; name: string } {
  const audioFolder = (
    configuredFolder ?? `hsk-lessons/${lessonId}/audio`
  ).replace(/\/+$/, '');
  const lessonFolder = audioFolder.replace(/\/audio$/, '');
  const file = baseName(path);
  if (kind === 'audio') return { folder: audioFolder, name: stripExt(file) };
  if (kind === 'pptx') return { folder: lessonFolder, name: file }; // raw: giữ đuôi để URL có .pptx
  return { folder: `${lessonFolder}/images`, name: stripExt(file) };
}

export interface ResolvedTrack extends AudioTrack {
  path: string;
}

export interface ImportResolution {
  tracks: ResolvedTrack[];
  pptxPath: string | null;
  images: { path: string }[];
  uploads: ImportUploadItem[];
  unusedFiles: string[];
  /** Số bản ghi audio-map nêu cho bài / số bản ghi ghép được file. */
  audioEntries: number;
  audioMatched: number;
  issues: ImportIssue[];
}

interface ResolveInput {
  lessonId: string;
  audioMap?: unknown;
  audioMapDir?: string;
  lessonDir: string;
  files: ImportFileInfo[];
}

/**
 * Ghép audio-map + quy tắc PowerPoint/ảnh với danh sách file của thư mục được kéo vào. Hàm thuần: dùng chung cho
 * `plan` (báo cáo) và `commit` (server tự kiểm lại, không tin client).
 * - Tên file trong audio-map tìm theo thứ tự: từ thư mục audio-map, từ thư mục bài, rồi theo TÊN trong thư mục bài
 *   (mơ hồ ⇒ lỗi).
 * - PPTX: file `.pptx` duy nhất nằm trực tiếp trong thư mục bài (nhiều hơn một ⇒ lỗi). Ảnh: ảnh nằm trực tiếp trong
 *   thư mục bài.
 */
export function resolveImport(input: ResolveInput): ImportResolution {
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

  let config: LessonAudioConfig | null = null;
  if (input.audioMap !== undefined) {
    try {
      const parsed = parseAudioMap(input.audioMap);
      config = parsed.lessons[input.lessonId] ?? null;
      if (!config)
        issues.push({
          level: 'warning',
          message: `audio-map không có mục cho bài ${input.lessonId} — bài nhập không kèm bản ghi âm.`,
        });
      if (parsed.skipped > 0)
        issues.push({
          level: 'warning',
          message: `audio-map có ${parsed.skipped} mục không hiểu được (đã bỏ qua).`,
        });
    } catch (e) {
      if (e instanceof AudioMapFormatError)
        issues.push({ level: 'error', message: e.message });
      else throw e;
    }
  }

  if (
    config?.folder !== null &&
    config?.folder !== undefined &&
    !isValidFolder(config.folder.replace(/\/+$/, ''))
  ) {
    issues.push({
      level: 'error',
      message: `cloudinaryFolder "${config.folder}" không hợp lệ (phải bắt đầu bằng "hsk-lessons/" và chỉ gồm chữ, số, - _ . /).`,
    });
  }

  const tracks: ResolvedTrack[] = [];
  const seen = new Set<string>();
  let entries = 0;
  const addTracks = (group: AudioTrack['group'], list: string[]) => {
    list.forEach((file, i) => {
      entries++;
      if (!AUDIO_EXT.test(file)) {
        issues.push({
          level: 'error',
          path: file,
          message: `"${file}" (${group}Tracks) không phải file âm thanh (mp3/m4a/wav/ogg/aac).`,
        });
        return;
      }
      const path = locate(file, `${group}Tracks[${i}]`);
      if (!path) return;
      if (seen.has(path)) {
        issues.push({
          level: 'error',
          path,
          message: `File "${path}" xuất hiện hai lần trong audio-map của bài ${input.lessonId}.`,
        });
        return;
      }
      seen.add(path);
      tracks.push({ group, index: i + 1, url: '', path });
    });
  };
  addTracks('dialogue', config?.dialogue ?? []);
  addTracks('other', config?.other ?? []);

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

  const folder = config?.folder ?? null;
  const uploads: ImportUploadItem[] = [];
  const size = (p: string) => files.find((f) => f.path === p)?.size ?? 0;
  const add = (path: string | null, kind: ImportAssetKind) => {
    if (path)
      uploads.push({
        path,
        kind,
        size: size(path),
        ...cloudinaryTarget(input.lessonId, kind, path, folder),
      });
  };
  tracks.forEach((t) => add(t.path, 'audio'));
  add(pptxPath, 'pptx');
  images.forEach((i) => add(i.path, 'image'));

  // Hai file khác nhau mà cùng đích Cloudinary (vd trùng tên ở hai thư mục con) → ghi đè lẫn nhau: chặn.
  const targets = new Map<string, string>();
  for (const u of uploads) {
    const key = `${u.folder}/${u.name}`;
    const other = targets.get(key);
    if (other && other !== u.path)
      issues.push({
        level: 'error',
        message: `"${u.path}" và "${other}" cùng đích Cloudinary ${key}.`,
      });
    targets.set(key, u.path);
    if (!isValidName(u.name) || !isValidFolder(u.folder))
      issues.push({
        level: 'error',
        path: u.path,
        message: `Tên/thư mục đích của "${u.path}" chứa ký tự không hợp lệ cho Cloudinary (${key}).`,
      });
  }

  // File âm thanh trong thư mục bài mà audio-map không nhắc → cảnh báo, KHÔNG tải.
  const used = new Set(tracks.map((t) => t.path));
  const unusedFiles = files
    .filter(
      (f) => inLessonDir(f.path) && AUDIO_EXT.test(f.path) && !used.has(f.path),
    )
    .map((f) => f.path);
  if (unusedFiles.length > 0)
    issues.push({
      level: 'warning',
      message: `${unusedFiles.length} file âm thanh trong thư mục bài không được audio-map nhắc tới (không tải lên).`,
    });

  return {
    tracks,
    pptxPath,
    images,
    uploads,
    unusedFiles,
    audioEntries: entries,
    audioMatched: tracks.length,
    issues,
  };
}
