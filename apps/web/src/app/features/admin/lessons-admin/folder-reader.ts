import { JsonReadError, isIgnoredPath } from './folder-scanner';

/** Một file trong thư mục được kéo vào, kèm đối tượng `File` (chỉ đọc nội dung khi thật sự cần). */
export interface DroppedFile {
  /** Đường dẫn tương đối gồm cả tên thư mục gốc được kéo, dùng `/`. */
  path: string;
  size: number;
  file: File;
}

export interface DroppedFolder {
  files: DroppedFile[];
  /** Chỉ có khi kéo đúng một thư mục trên trình duyệt hỗ trợ (Chromium): dùng để ghi lại `lesson.json`. */
  rootHandle: DirectoryHandle | null;
  /** Số file bị bỏ vì là file rác của hệ điều hành. */
  ignored: number;
}

/** Tối thiểu của File System Access API (chưa có trong lib.dom của TypeScript). */
export interface DirectoryHandle {
  name: string;
  requestPermission?(options: { mode: 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
  getDirectoryHandle(name: string): Promise<DirectoryHandle>;
  getFileHandle(name: string): Promise<{
    createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
  }>;
}

/** Trần số file mỗi lượt: đủ cho vài chục bài kèm mp3, đồng thời chặn kéo nhầm cả ổ đĩa. */
export const MAX_DROPPED_FILES = 2000;

export class TooManyFilesError extends Error {}

const readEntries = (reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> =>
  new Promise((resolve, reject) => reader.readEntries(resolve, reject));

const fileOf = (entry: FileSystemFileEntry): Promise<File> =>
  new Promise((resolve, reject) => entry.file(resolve, reject));

async function walk(
  entry: FileSystemEntry,
  out: DroppedFile[],
  ignored: { n: number },
): Promise<void> {
  const path = entry.fullPath.replace(/^\/+/, '');
  if (isIgnoredPath(path)) {
    ignored.n++;
    return;
  }
  if (entry.isFile) {
    const file = await fileOf(entry as FileSystemFileEntry);
    out.push({ path, size: file.size, file });
    if (out.length > MAX_DROPPED_FILES) throw new TooManyFilesError();
    return;
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  // readEntries chỉ trả một lô (~100 mục) mỗi lần: lặp tới khi rỗng.
  for (let batch = await readEntries(reader); batch.length > 0; batch = await readEntries(reader)) {
    for (const child of batch) await walk(child, out, ignored);
  }
}

/**
 * Đọc thư mục từ sự kiện `drop`. PHẢI gọi đồng bộ trong handler (DataTransfer chỉ hợp lệ trong lúc xử lý sự kiện):
 * hàm lấy hết entry/handle ngay đầu rồi mới `await`.
 */
export async function readDataTransfer(dt: DataTransfer): Promise<DroppedFolder> {
  const items = [...dt.items].filter((i) => i.kind === 'file');
  const entries = items.map((i) => i.webkitGetAsEntry()).filter((e): e is FileSystemEntry => !!e);
  const handles = items.map((i) => {
    const getter = (i as unknown as { getAsFileSystemHandle?: () => Promise<unknown> })
      .getAsFileSystemHandle;
    return getter ? getter.call(i).catch(() => null) : Promise.resolve(null);
  });

  const files: DroppedFile[] = [];
  const ignored = { n: 0 };
  for (const entry of entries) await walk(entry, files, ignored);

  let rootHandle: DirectoryHandle | null = null;
  if (entries.length === 1 && entries[0].isDirectory) {
    const handle = (await handles[0]) as DirectoryHandle | null;
    if (handle && 'getDirectoryHandle' in handle) rootHandle = handle;
  }
  return { files, rootHandle, ignored: ignored.n };
}

/** Đọc từ `<input type="file" webkitdirectory>` (mọi trình duyệt hiện đại): đường dẫn nằm ở `webkitRelativePath`. */
export function readFileList(list: FileList): DroppedFolder {
  const files: DroppedFile[] = [];
  let ignored = 0;
  for (const file of Array.from(list)) {
    const path = (file.webkitRelativePath || file.name).replace(/^\/+/, '');
    if (isIgnoredPath(path)) ignored++;
    else files.push({ path, size: file.size, file });
  }
  if (files.length > MAX_DROPPED_FILES) throw new TooManyFilesError();
  return { files, rootHandle: null, ignored };
}

export async function readJsonFile(file: File): Promise<unknown> {
  try {
    return JSON.parse(await file.text()) as unknown;
  } catch (error) {
    return new JsonReadError(error instanceof Error ? error.message : 'lỗi không rõ');
  }
}

export type WriteBackResult = 'written' | 'denied' | 'unsupported' | 'not-found';

/**
 * Ghi đè `lesson.json` (đã điền media) vào đúng thư mục gốc người dùng đã kéo. Chỉ Chromium; phải gọi từ thao tác của
 * người dùng (xin quyền ghi). `path` gồm cả tên thư mục gốc, nên đi từ phần tử thứ hai.
 */
export async function writeBackJson(
  root: DirectoryHandle | null,
  path: string,
  json: unknown,
): Promise<WriteBackResult> {
  if (!root || !root.requestPermission) return 'unsupported';
  try {
    if ((await root.requestPermission({ mode: 'readwrite' })) !== 'granted') return 'denied';
    const parts = path.split('/').slice(1);
    const name = parts.pop();
    if (!name) return 'not-found';
    let dir = root;
    for (const part of parts) dir = await dir.getDirectoryHandle(part);
    const writable = await (await dir.getFileHandle(name)).createWritable();
    await writable.write(`${JSON.stringify(json, null, 2)}\n`);
    await writable.close();
    return 'written';
  } catch (error) {
    return error instanceof DOMException && error.name === 'NotFoundError' ? 'not-found' : 'denied';
  }
}
