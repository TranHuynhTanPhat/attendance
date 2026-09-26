/**
 * Nội dung học tiếng Trung (HSK 3.0): hình dạng của `lesson.json` / `words.json` do skill
 * `soan-giao-trinh-hsk-website` soạn, được API lưu (bảng `lessons`, `words`) và web hiển thị.
 * Nguồn chân lý là hai JSON Schema ở `apps/api/src/lessons/schemas/` — sửa schema thì sửa file này.
 */

export type HskBand = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** Văn bản đa ngôn ngữ; ở dữ liệu soạn theo schema cả `vi` lẫn `en` đều có. */
export interface Localized {
  vi: string;
  en?: string;
}

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'pronoun'
  | 'particle'
  | 'measure'
  | 'phrase'
  | 'preposition'
  | 'conjunction'
  | 'numeral';

export type ExerciseSkill =
  'reading' | 'listening' | 'writing' | 'speaking' | 'grammar';

/** Nguồn âm thanh: ưu tiên file thật (`url`), không có thì đọc bằng TTS của trình duyệt (`tts`). */
export interface AudioRef {
  url?: string;
  slowUrl?: string;
  tts?: { text: string; lang: 'zh-CN' };
}

export interface WordExample {
  hanzi: string;
  pinyin: string;
  meaning: Localized;
  /** API ghép từ audio-map khi có file mp3 riêng cho câu ví dụ. */
  audio?: AudioRef;
}

export interface Word {
  /** `w-…` */
  id: string;
  hanzi: string;
  pinyin: string;
  /** Band từ vựng được giới thiệu lần đầu. */
  band: HskBand;
  partOfSpeech?: PartOfSpeech;
  meaning: Localized;
  example?: WordExample;
  audioUrl?: string | null;
  /** Bộ thủ: schema không có nhưng bản soạn thật có (mảng chuỗi, vd `["亻","尔"]`). */
  radicals?: string[];
}

export type GrammarRole =
  | 'subject'
  | 'verb'
  | 'object'
  | 'adjective'
  | 'adverb'
  | 'particle'
  | 'classifier'
  | 'measure';

export interface GrammarPatternPart {
  role: GrammarRole;
  text: string;
  gloss: Localized;
}

export interface GrammarExample {
  level: 1 | 2 | 3;
  hanzi: string;
  pinyin: string;
  meaning: Localized;
  audioUrl?: string | null;
  audio?: AudioRef;
}

export interface GrammarPoint {
  id: string;
  title: Localized;
  pattern: GrammarPatternPart[];
  explanation: Localized;
  vsVietnamese: Localized;
  commonMistakes: Localized[];
  examples: GrammarExample[];
}

export interface DialogueSpeaker {
  id: string;
  name: string;
  avatar: string;
  side: 'left' | 'right';
}

export interface DialogueLine {
  speakerId: string;
  hanzi: string;
  pinyin: string;
  meaning: Localized;
  /** URL bản ghi âm của MỘT lượt lời (thường null: giáo trình thu theo đoạn — xem `passages`). */
  audioUrl?: string | null;
  audio?: AudioRef;
}

/** Đoạn hội thoại gốc thu âm nguyên đoạn (nhiều lượt lời liên tiếp): `lines[fromLine-1 … toLine-1]`. */
export interface DialoguePassage {
  /** `l01-dialogue-p1` */
  id: string;
  hanzi?: string;
  title?: Localized;
  fromLine: number;
  toLine: number;
  audioUrl?: string | null;
}

export type WritingMode = 'trace' | 'copy' | 'identify';

export interface ChoiceOption {
  id: string;
  text: string;
}

interface ExerciseBase {
  id: string;
  skill: ExerciseSkill;
  points: number;
  explanation: Localized;
}

export interface McExercise extends ExerciseBase {
  type: 'mc';
  stem: string;
  options: ChoiceOption[];
  answerId: string;
}

export interface FillInExercise extends ExerciseBase {
  type: 'fill-in';
  sentence: string;
  pinyinHint?: string;
  accepted: string[];
  toneless?: boolean;
}

export interface OrderExercise extends ExerciseBase {
  type: 'order';
  tokens: string[];
  answer: string[];
}

export interface ListenExercise extends ExerciseBase {
  type: 'listen';
  skill: 'listening';
  /** `tts` luôn có (đường lùi); `fileUrl` là bản ghi âm thật, ưu tiên phát khi có. */
  audio: AudioRef & { fileUrl?: string | null };
  options: ChoiceOption[];
  answerId: string;
}

export interface MatchingExercise extends ExerciseBase {
  type: 'matching';
  /** Cột phải KHÔNG lưu sẵn xáo — trình render tự xáo. */
  pairs: { left: string; right: string }[];
}

export interface TrueFalseExercise extends ExerciseBase {
  type: 'true-false';
  statement: string;
  answer: boolean;
}

export type Exercise =
  | McExercise
  | FillInExercise
  | OrderExercise
  | ListenExercise
  | MatchingExercise
  | TrueFalseExercise;

export type LessonBlock = { id: string } & (
  | { type: 'vocabulary'; wordIds: string[] }
  | { type: 'grammar'; points: GrammarPoint[] }
  | {
      type: 'dialogue';
      speakers: DialogueSpeaker[];
      lines: DialogueLine[];
      passages?: DialoguePassage[];
    }
  | { type: 'writing'; chars: string[]; mode: WritingMode }
  | { type: 'exercises'; items: Exercise[] }
);

export type LessonBlockType = LessonBlock['type'];

/** Bản ghi âm gắn với bài nhưng không thuộc lượt thoại/câu ví dụ/câu nghe nào (ngữ âm, câu dùng trong lớp…). */
export interface LessonAudio {
  url: string | null;
  kind: 'pronunciation' | 'classroom' | 'other';
  hanzi?: string;
  /** Phiên âm của `hanzi` (không có trong schema gốc — tuỳ chọn, hiện dưới chữ Hán nếu có). */
  pinyin?: string;
  title: Localized;
}

export interface LessonMedia {
  pptxUrl?: string | null;
  images?: { url: string; alt?: string }[];
  audio?: LessonAudio[];
}

export interface Lesson {
  schemaVersion: number;
  /** `hsk<band>-l<nn>` */
  id: string;
  band: HskBand;
  order: number;
  title: Localized;
  summary: Localized;
  blocks: LessonBlock[];
  media?: LessonMedia;
}

export type LessonStatus = 'draft' | 'published';

/** Dòng tóm tắt bài trong mục lục (không kèm block). */
export interface LessonSummary {
  id: string;
  band: HskBand;
  order: number;
  title: Localized;
  summary: Localized;
  status: LessonStatus;
  wordCount: number;
  blockTypes: LessonBlockType[];
  estMinutes: number;
  hasSlides: boolean;
  updatedAt: string;
}

export interface LevelSummary {
  band: HskBand;
  title: Localized;
  lessons: LessonSummary[];
}

/**
 * Một lớp đã được MỞ một bài học cụ thể (`POST/DELETE .../lessons/:id/open`) — học sinh của lớp đó mới
 * thấy bài trong `ContentIndex`/`GET .../lessons/:id`. Dòng trong "Các lớp đã mở bài này" (màn bài học).
 */
export interface LessonOpeningRow {
  classId: string;
  className: string;
  openedAt: string;
  /** Tên admin đã mở; null nếu tài khoản đó đã bị xoá (`openedBy` FK `SET NULL`). */
  openedByName: string | null;
}

/** Một dòng bài học trong màn "Bài học" của một lớp cụ thể — chỉ bài `published`, kèm đã mở cho lớp này chưa. */
export interface ClassLessonRow {
  lessonId: string;
  band: HskBand;
  order: number;
  title: Localized;
  opened: boolean;
  openedAt: string | null;
}

export interface ContentIndex {
  levels: LevelSummary[];
}

/* ---------- Import (admin) ---------- */

/** Một file trong thư mục được kéo vào: đường dẫn tương đối (dùng `/`) từ thư mục gốc được kéo. */
export interface ImportFileInfo {
  path: string;
  size: number;
}

export type ImportAssetKind = 'pptx' | 'image' | 'audio';

/** Mọi thứ server cần để nhập MỘT bài — server tự phân tích audio-map và ghép file (client chỉ liệt kê file). */
export interface ImportBundle {
  /** Nội dung `lesson.json`. */
  lesson: unknown;
  /** Từ vựng liên quan (gộp `all-words.json` + `words.json` của bài). */
  words?: unknown[];
  /** Nội dung nguyên văn `audio-map.json` (một file cho cả bộ). */
  audioMap?: unknown;
  /** Thư mục chứa audio-map, `''` nếu ở gốc. Đường dẫn trong map tính từ đây. */
  audioMapDir?: string;
  /** Thư mục của bài (chứa lesson.json, slides.pptx, audio/), vd `hsk1-l01`. */
  lessonDir: string;
  /** Toàn bộ file trong thư mục được kéo (không cần nội dung). */
  files: ImportFileInfo[];
  /** Ghi đè từ đã có cùng id (mặc định giữ bản cũ). */
  overwriteWords?: boolean;
  /** Cho phép đổi/mất id block-bài tập của bài đã đăng. */
  force?: boolean;
}

export type ImportPlanRequest = ImportBundle;

export interface ImportIssue {
  level: 'error' | 'warning';
  message: string;
  path?: string;
}

/** File cần tải lên: vai trò và đích trên Cloudinary do SERVER quyết định (theo `cloudinaryFolder` của audio-map). */
export interface ImportUploadItem {
  path: string;
  kind: ImportAssetKind;
  size: number;
  /** Thư mục đích trên Cloudinary, vd `hsk-lessons/hsk1-l01/audio`. */
  folder: string;
  /** Tên (public_id không gồm thư mục), vd `01-1`; pptx giữ đuôi `.pptx`. */
  name: string;
}

export interface ImportPlanReport {
  lessonId: string | null;
  ok: boolean;
  issues: ImportIssue[];
  newWords: string[];
  existingWords: string[];
  changedWords: string[];
  /** File thật sự cần tải (chỉ những file được audio-map/quy tắc media nhắc tới). */
  uploads: ImportUploadItem[];
  unusedFiles: string[];
  /** Số mục audio-map của bài / số mục đã ghép được file. */
  audioEntries: number;
  audioMatched: number;
  lessonExists: boolean;
  lessonPublished: boolean;
  /** Id block/bài tập/điểm ngữ pháp có ở bản cũ nhưng không còn ở bản mới. */
  removedIds: string[];
  mediaChange?: { from: string | null; to: string | null };
}

export interface UploadedAsset {
  url: string;
  publicId: string;
  resourceType: 'image' | 'video' | 'raw';
  hash: string;
  bytes: number;
  mime: string;
}

export interface ImportCommitRequest extends ImportBundle {
  /** path → asset đã tải ở pha files. */
  uploaded: Record<string, UploadedAsset>;
}

export interface ImportCommitResult {
  lessonId: string;
  status: LessonStatus;
  wordsCreated: number;
  wordsUpdated: number;
  assetsLinked: number;
  /** `lesson.json` đã điền `media` — tác giả tải về/ghi đè lại vào thư mục soạn. */
  lesson: Lesson;
}
