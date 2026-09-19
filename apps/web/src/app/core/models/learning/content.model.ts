import { HskBand, Localized } from './hsk.model';
import { Exercise } from './exercise.model';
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

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adj'
  | 'adv'
  | 'pron'
  | 'num'
  | 'measure'
  | 'particle'
  | 'prep'
  | 'conj'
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
  pos: PartOfSpeech;
  band: HskBand;
  meaning: Localized;
  radicals?: Radical[];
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
  audio: AudioRef;
}

export type LessonBlock = { id: string } & (
  | { type: 'vocabulary'; wordIds: string[] }
  | { type: 'grammar'; points: GrammarPoint[] }
  | { type: 'dialogue'; speakers: DialogueSpeaker[]; lines: DialogueLine[] }
  | { type: 'writing'; chars: string[]; mode: 'trace' | 'free' }
  | { type: 'exercises'; items: Exercise[] }
);

export type LessonBlockType = LessonBlock['type'];

export interface Lesson {
  schemaVersion: number;
  id: string;
  band: HskBand;
  order: number;
  title: Localized;
  summary?: Localized;
  blocks: LessonBlock[];
}

/** Dòng tóm tắt bài trong index.json (không kèm nội dung block). */
export interface LessonSummary {
  id: string;
  band: HskBand;
  order: number;
  title: Localized;
  summary?: Localized;
  /** Đường dẫn tương đối dưới /content, vd "hsk1/l01.json". */
  file: string;
  wordCount: number;
  blockTypes: LessonBlockType[];
  estMinutes: number;
}

export interface LevelSummary {
  band: HskBand;
  title: Localized;
  /** Đường dẫn file từ vựng của cấp, vd "hsk1/words.json". */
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
