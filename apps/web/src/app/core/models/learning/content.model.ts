import { HskBand, HskVersion, Localized } from './hsk.model';
import { Exercise, ExerciseSkill } from './exercise.model';
import { MockTestSummary } from './mock-test.model';

/**
 * Mô hình nội dung bài học chia theo BLOCK: mỗi loại block ↔ một màn hình, để CMS sau này map 1-1
 * (Word + Lesson với danh sách block) mà không cần UI riêng cho từng bài.
 * Mọi file JSON dưới public/content mang `schemaVersion`.
 */
export const CONTENT_SCHEMA_VERSION = 1;

/** Nguồn âm thanh: ưu tiên file thật (`url`), không có thì đọc bằng TTS của trình duyệt (`tts`). */
export interface AudioRef {
  url?: string;
  /** File bản đọc chậm; thiếu thì phát `url` với tốc độ thấp hơn. */
  slowUrl?: string;
  tts?: { text: string; lang: 'zh-CN' };
}

/** Theo `hsk-word.schema.json`. */
export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'pronoun'
  | 'numeral'
  | 'measure'
  | 'particle'
  | 'preposition'
  | 'conjunction'
  | 'phrase';

export interface Radical {
  char: string;
  meaning: Localized;
}

export interface ExampleSentence {
  hanzi: string;
  /** Pinyin có dấu, các âm tiết cách nhau bằng dấu cách. */
  pinyin: string;
  meaning: Localized;
  audio: AudioRef;
}

export interface Word {
  id: string;
  hanzi: string;
  /** Pinyin có dấu thanh, các âm tiết cách nhau bằng dấu cách (vd "xiè xie"). */
  pinyin: string;
  /** Có thể thiếu (schema cho phép bỏ). */
  partOfSpeech?: PartOfSpeech;
  band: HskBand;
  /** Phiên bản chuẩn HSK mà `band` thuộc về; thiếu ⇒ 3.0 (xem `versionOf`). */
  version?: HskVersion;
  meaning: Localized;
  /** Bộ thủ: schema mới không có, chỉ còn ở nội dung tĩnh cũ — thiếu thì giao diện ẩn mục này. */
  radicals?: Radical[];
  /** URL mp3 phát âm (từ CSDL); `parseWords` dựng `audio` từ đây, rơi về TTS khi null. */
  audioUrl?: string | null;
  audio: AudioRef;
  example?: ExampleSentence;
}

/** Vai trò thành phần câu; mỗi vai trò một màu nhất quán xuyên suốt web (xem tokens.css). */
export type GrammarRole =
  | 'subject'
  | 'verb'
  | 'object'
  | 'adverb'
  | 'particle'
  | 'time'
  | 'place'
  | 'measure'
  | 'classifier'
  | 'adjective';

export interface PatternPart {
  role: GrammarRole;
  text: string;
  gloss?: Localized;
}

export interface GrammarExample {
  /** 1 = dễ, 3 = khó; xếp theo độ khó tăng dần và hiện dần bằng "hiện thêm". */
  level: 1 | 2 | 3;
  hanzi: string;
  pinyin: string;
  meaning: Localized;
  audioUrl?: string | null;
  audio: AudioRef;
}

export interface GrammarPoint {
  id: string;
  title: Localized;
  pattern: PatternPart[];
  explanation: Localized;
  /** So sánh với tiếng Việt (hộp info). */
  vsVietnamese?: Localized;
  /** Lỗi thường gặp (hộp warning). */
  commonMistakes: Localized[];
  examples: GrammarExample[];
}

export interface DialogueSpeaker {
  id: string;
  name: string;
  /** Emoji hoặc chữ cái đại diện. */
  avatar: string;
  side: 'left' | 'right';
}

export interface DialogueLine {
  speakerId: string;
  hanzi: string;
  pinyin: string;
  meaning: Localized;
  /** URL bản ghi âm của MỘT lượt lời (thường null — giáo trình thu theo đoạn, xem `DialoguePassage`). */
  audioUrl?: string | null;
  audio: AudioRef;
}

/** Đoạn hội thoại gốc thu âm nguyên đoạn: `lines[fromLine-1 … toLine-1]` (đếm từ 1, gồm cả lượt cuối). */
export interface DialoguePassage {
  id: string;
  hanzi?: string;
  title?: Localized;
  fromLine: number;
  toLine: number;
  audioUrl?: string | null;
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

/**
 * Một phần (nhóm câu) của khối bài tập theo cấu trúc sách bài tập: tên phần, đề bài chung, bảng hình và bản ghi
 * âm cả phần. `gallery`/`audio` do `parseLesson` dựng từ khoá `images`/`audioKey` (chỉ khi file đã có URL).
 */
export interface ExerciseSection {
  id: string;
  title: Localized;
  instructions?: Localized;
  skill?: ExerciseSkill;
  itemIds: string[];
  images?: string[];
  audioKey?: string;
  gallery?: { url: string; alt?: string }[];
  audio?: AudioRef;
}

/**
 * trace: tô theo nét mờ · copy: chữ mẫu cạnh khung trống, chép lại · identify: cho pinyin + nghĩa, chọn đúng chữ Hán.
 * `free` là giá trị cũ của nội dung tĩnh (viết không có nét mờ) — coi như `copy`.
 */
export type WritingMode = 'trace' | 'copy' | 'identify' | 'free';

export type LessonBlockType = LessonBlock['type'];

/** Bản ghi âm gắn với bài nhưng không thuộc lượt thoại/câu ví dụ/câu nghe nào (ngữ âm, câu dùng trong lớp…). */
export interface LessonAudio {
  /** Khoá ngắn (`workbook-listening`) để `ExerciseSection.audioKey` trỏ tới. */
  key?: string;
  /** null cho tới khi bài được import kèm audio. */
  url: string | null;
  kind: 'pronunciation' | 'classroom' | 'other';
  hanzi?: string;
  /** Phiên âm của `hanzi` (tuỳ chọn, ngoài schema gốc) — hiện dưới chữ Hán nếu có. */
  pinyin?: string;
  title: Localized;
}

/** Tài liệu đính kèm bài (URL Cloudinary do import điền vào). */
export interface LessonMedia {
  pptxUrl?: string | null;
  images?: { url: string; alt?: string; key?: string }[];
  audio?: LessonAudio[];
}

export interface Lesson {
  schemaVersion: number;
  id: string;
  /** Thiếu ⇒ 3.0. */
  version?: HskVersion;
  band: HskBand;
  order: number;
  title: Localized;
  summary?: Localized;
  blocks: LessonBlock[];
  media?: LessonMedia;
}

/** Dòng tóm tắt bài trong index.json (không kèm nội dung block). */
export interface LessonSummary {
  id: string;
  /** `parseIndex`/`parseApiIndex` luôn điền; thiếu ⇒ 3.0. */
  version?: HskVersion;
  band: HskBand;
  order: number;
  title: Localized;
  summary?: Localized;
  /** Đường dẫn tương đối dưới /content, vd "hsk1/l01.json". Rỗng với bài lấy từ API (không có file tĩnh). */
  file: string;
  /** Bài có PowerPoint đính kèm (từ API). */
  hasSlides?: boolean;
  wordCount: number;
  blockTypes: LessonBlockType[];
  estMinutes: number;
}

export interface LevelSummary {
  /** `parseIndex`/`parseApiIndex` luôn điền; thiếu ⇒ 3.0. Một band có thể xuất hiện ở cả hai phiên bản. */
  version?: HskVersion;
  band: HskBand;
  title: Localized;
  /** Đường dẫn file từ vựng của cấp, vd "hsk1/words.json". Rỗng với cấp lấy từ API. */
  wordsFile: string;
  lessons: LessonSummary[];
}

export interface ContentIndex {
  schemaVersion: number;
  levels: LevelSummary[];
  /** Đề thi thử; thiếu thì coi như rỗng. */
  mockTests: MockTestSummary[];
}

export interface WordsFile {
  schemaVersion: number;
  words: Word[];
}
