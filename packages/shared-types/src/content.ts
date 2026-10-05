/**
 * Nội dung học tiếng Trung (HSK 3.0): hình dạng của `lesson.json` / `words.json` do skill
 * `soan-giao-trinh-hsk-website` soạn, được API lưu (bảng `lessons`, `words`) và web hiển thị.
 * Nguồn chân lý là hai JSON Schema ở `apps/api/src/lessons/schemas/` — sửa schema thì sửa file này.
 */

export type HskBand = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/**
 * Phiên bản chuẩn HSK mà bài/từ vựng thuộc về. `3.0` (9 band) là mặc định — bài/từ không khai `version` được hiểu
 * là 3.0; `2.0` chỉ có band 1–6. Id bài: `hsk<band>-l<nn>` cho 3.0, `hsk<band>-v2-l<nn>` cho 2.0
 * (`lessonIdOf`). Hằng số/hàm cần lúc chạy ở web nằm ở `core/models/learning/hsk.model.ts`, không ở đây.
 */
export type HskVersion = '3.0' | '2.0';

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
  /** API ghép khi có file mp3 riêng cho câu ví dụ (theo tên file, xem apps/api/src/lessons/audio-filename.ts). */
  audio?: AudioRef;
}

export interface Word {
  /** `w-…` */
  id: string;
  hanzi: string;
  pinyin: string;
  /** Band từ vựng được giới thiệu lần đầu (theo `version`). */
  band: HskBand;
  /** Phiên bản chuẩn HSK; vắng ⇒ 3.0. Id từ là khoá toàn cục nên một id chỉ thuộc một phiên bản. */
  version?: HskVersion;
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
  /** Khoá ảnh trong `media.images[].key` — lựa chọn hiện kèm ảnh (nghe/đọc chọn hình A–F). */
  image?: string;
}

interface ExerciseBase {
  id: string;
  skill: ExerciseSkill;
  points: number;
  explanation: Localized;
  /** Khoá ảnh trong `media.images[].key` — ảnh đề bài của riêng câu này (nghe-xem hình đúng/sai…). */
  image?: string;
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
  audio: AudioRef & {
    fileUrl?: string | null;
    /** Khoá ngắn (`workbook-q01`): file `<id>-<key>.mp3` tự ghép vào `fileUrl` của câu. */
    key?: string;
  };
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

/**
 * Một phần (nhóm câu) của khối bài tập, theo cấu trúc sách bài tập: tên phần, đề bài chung, ảnh/ngân hàng hình
 * dùng chung và bản ghi âm cả phần. Tuỳ chọn — bài không khai `sections` vẫn là một danh sách phẳng như trước.
 */
export interface ExerciseSection {
  /** `l01-s1`… (duy nhất trong bài). */
  id: string;
  title: Localized;
  /** Đề bài chung của cả phần ("Chọn hình phù hợp với câu…"). */
  instructions?: Localized;
  skill?: ExerciseSkill;
  /** Id các bài tập thuộc phần, theo thứ tự làm bài; mỗi bài tập thuộc tối đa một phần. */
  itemIds: string[];
  /** Khoá ảnh (`media.images[].key`) hiện làm "bảng hình" chung phía trên các câu của phần. */
  images?: string[];
  /** Khoá bản ghi âm (`media.audio[].key`) của cả phần — nghe nguyên đoạn. */
  audioKey?: string;
}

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
  | { type: 'exercises'; items: Exercise[]; sections?: ExerciseSection[] }
);

export type LessonBlockType = LessonBlock['type'];

/** Bản ghi âm gắn với bài nhưng không thuộc lượt thoại/câu ví dụ/câu nghe nào (ngữ âm, câu dùng trong lớp…). */
export interface LessonAudio {
  /** Khoá ngắn (`workbook-listening`) — file `<id>-<key>.mp3` tự ghép vào bản ghi này; `sections[].audioKey` trỏ tới. */
  key?: string;
  url: string | null;
  kind: 'pronunciation' | 'classroom' | 'other';
  hanzi?: string;
  /** Phiên âm của `hanzi` (không có trong schema gốc — tuỳ chọn, hiện dưới chữ Hán nếu có). */
  pinyin?: string;
  title: Localized;
}

export interface LessonMedia {
  pptxUrl?: string | null;
  /** `key` = tên định danh ảnh (`listen-p2-a`) mà bài tập/phần tham chiếu; file `<id>-<key>.jpg` tự ghép vào đây. */
  images?: { url: string; alt?: string; key?: string }[];
  audio?: LessonAudio[];
}

export interface Lesson {
  schemaVersion: number;
  /** `hsk<band>-l<nn>` (3.0) hoặc `hsk<band>-v2-l<nn>` (2.0) */
  id: string;
  /** Phiên bản chuẩn HSK; vắng ⇒ 3.0 (API ghi tường minh khi nhập). */
  version?: HskVersion;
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
  version: HskVersion;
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
  version: HskVersion;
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
  version: HskVersion;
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

/**
 * Mọi thứ server cần để nhập MỘT bài — server tự ghép audio theo TÊN FILE (quy ước `-p<N>`/`-t<N>`, xem
 * `apps/api/src/lessons/audio-filename.ts`); client chỉ liệt kê file, không tự chọn vị trí ghép.
 */
export interface ImportBundle {
  /** Nội dung `lesson.json`. */
  lesson: unknown;
  /** Từ vựng liên quan (gộp `all-words.json` + `words.json` của bài). */
  words?: unknown[];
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

/** File cần tải lên: vai trò và đích trên Cloudinary do SERVER quyết định (luôn `hsk-lessons/<id>/...`). */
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
  /** File thật sự cần tải (chỉ những file khớp được quy ước đặt tên hoặc quy tắc pptx/ảnh). */
  uploads: ImportUploadItem[];
  unusedFiles: string[];
  /** Tổng số khe audio của bài (đoạn hội thoại + `media.audio[]`) / số khe đã ghép được file. */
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
