import { Exercise } from '../models/learning/exercise.model';
import { ContentIndex, Lesson, Word, WordsFile } from '../models/learning/content.model';
import { MockTest } from '../models/learning/mock-test.model';
import { syllablesOf } from '../utils/pinyin.util';

export interface ContentBundle {
  index: ContentIndex;
  /** path tương đối (vd "hsk1/words.json") → nội dung file từ vựng. */
  words: Record<string, WordsFile>;
  /** path tương đối (vd "hsk1/l01.json") → nội dung bài. */
  lessons: Record<string, Lesson>;
  /** path tương đối (vd "mock/hsk1-mini.json") → nội dung đề thi thử. */
  mocks?: Record<string, MockTest>;
  /** Các chữ Hán đã có file nét dưới strokes/. */
  strokeChars: ReadonlySet<string>;
}

const isHan = (ch: string) => /\p{Script=Han}/u.test(ch);
const hanChars = (text: string): string[] => [...text].filter(isHan);

/**
 * Kiểm tra tính nhất quán của nội dung mẫu: pinyin khớp chữ Hán, id tham chiếu tồn tại, đáp án hợp lệ,
 * có dữ liệu nét cho mọi chữ. Trả về danh sách vấn đề (rỗng = ổn). Chạy trong test nên nội dung hỏng
 * bị bắt trước khi tới tay học sinh.
 */
export function lintContent(bundle: ContentBundle): string[] {
  const problems: string[] = [];
  const add = (where: string, what: string) => problems.push(`${where}: ${what}`);

  const wordIds = new Set<string>();
  const allWordChars = new Set<string>();

  for (const level of bundle.index.levels) {
    const wordsFile = bundle.words[level.wordsFile];
    if (!wordsFile) add(`index[hsk${level.band}]`, `thiếu file từ vựng ${level.wordsFile}`);

    for (const word of wordsFile?.words ?? []) checkWord(word, add, wordIds, allWordChars);

    for (const summary of level.lessons) {
      const lesson = bundle.lessons[summary.file];
      if (!lesson) {
        add(summary.id, `thiếu file bài ${summary.file}`);
        continue;
      }
      checkLesson(summary, lesson, wordIds, bundle.strokeChars, add);
    }
  }

  for (const summary of bundle.index.mockTests ?? []) {
    const test = bundle.mocks?.[summary.file];
    if (!test) add(summary.id, `thiếu file đề ${summary.file}`);
    else checkMock(summary, test, add);
  }

  for (const ch of allWordChars) {
    if (!bundle.strokeChars.has(ch))
      add(`chữ ${ch}`, 'thiếu dữ liệu nét (chạy: bun run content:strokes)');
  }
  return problems;
}

function checkWord(
  word: Word,
  add: (where: string, what: string) => void,
  ids: Set<string>,
  chars: Set<string>,
): void {
  const where = `từ ${word.id}`;
  if (ids.has(word.id)) add(where, 'id trùng');
  ids.add(word.id);
  hanChars(word.hanzi).forEach((c) => chars.add(c));

  if (hanChars(word.hanzi).length !== syllablesOf(word.pinyin).length) {
    add(where, `số âm tiết pinyin "${word.pinyin}" không khớp số chữ Hán "${word.hanzi}"`);
  }
  if (!word.meaning.vi?.trim() || !word.meaning.en?.trim()) add(where, 'thiếu nghĩa vi/en');
  if (word.example) {
    if (!word.example.hanzi.includes(word.hanzi)) add(where, 'câu ví dụ không chứa từ');
    checkSentence(`${where} (ví dụ)`, word.example.hanzi, word.example.pinyin, add);
  }
}

function checkSentence(
  where: string,
  hanzi: string,
  pinyin: string,
  add: (where: string, what: string) => void,
): void {
  const han = hanChars(hanzi).length;
  const syl = syllablesOf(pinyin).length;
  if (han !== syl)
    add(where, `"${hanzi}" có ${han} chữ Hán nhưng pinyin "${pinyin}" có ${syl} âm tiết`);
}

function checkLesson(
  summary: ContentIndex['levels'][number]['lessons'][number],
  lesson: Lesson,
  wordIds: Set<string>,
  strokeChars: ReadonlySet<string>,
  add: (where: string, what: string) => void,
): void {
  const where = lesson.id;
  if (lesson.id !== summary.id) add(where, `id khác index (${summary.id})`);
  if (lesson.band !== summary.band) add(where, 'band khác index');
  if (lesson.blocks.map((b) => b.type).join() !== summary.blockTypes.join()) {
    add(where, 'blockTypes trong index không khớp các block thật');
  }

  const blockIds = new Set<string>();
  for (const block of lesson.blocks) {
    if (blockIds.has(block.id)) add(where, `block id trùng ${block.id}`);
    blockIds.add(block.id);

    switch (block.type) {
      case 'vocabulary': {
        const unique = new Set(block.wordIds);
        if (unique.size !== block.wordIds.length) add(block.id, 'wordIds bị lặp');
        if (unique.size !== summary.wordCount)
          add(block.id, `wordCount (${summary.wordCount}) ≠ số từ (${unique.size})`);
        for (const id of block.wordIds)
          if (!wordIds.has(id)) add(block.id, `từ "${id}" không tồn tại`);
        break;
      }
      case 'grammar':
        for (const point of block.points) {
          if (point.pattern.length === 0) add(point.id, 'thiếu công thức');
          if (!point.explanation.vi.trim()) add(point.id, 'thiếu giải thích');
          for (const ex of point.examples)
            checkSentence(`${point.id} (ví dụ)`, ex.hanzi, ex.pinyin, add);
        }
        break;
      case 'dialogue': {
        const speakers = new Set(block.speakers.map((s) => s.id));
        block.lines.forEach((line, i) => {
          if (!speakers.has(line.speakerId))
            add(`${block.id}[${i}]`, `người nói "${line.speakerId}" không tồn tại`);
          checkSentence(`${block.id}[${i}]`, line.hanzi, line.pinyin, add);
        });
        break;
      }
      case 'writing':
        for (const ch of block.chars) {
          if (!strokeChars.has(ch)) add(block.id, `chữ "${ch}" thiếu dữ liệu nét`);
        }
        break;
      case 'exercises': {
        const ids = new Set<string>();
        for (const ex of block.items) {
          if (ids.has(ex.id)) add(block.id, `câu hỏi trùng id ${ex.id}`);
          ids.add(ex.id);
          checkExercise(ex, add);
        }
        break;
      }
    }
  }
}

function checkExercise(ex: Exercise, add: (where: string, what: string) => void): void {
  if (!ex.explanation.vi.trim()) add(ex.id, 'thiếu giải thích');
  switch (ex.type) {
    case 'mc':
    case 'listen': {
      const optionIds = ex.options.map((o) => o.id);
      if (new Set(optionIds).size !== optionIds.length) add(ex.id, 'id đáp án trùng');
      if (!optionIds.includes(ex.answerId))
        add(ex.id, `answerId "${ex.answerId}" không nằm trong đáp án`);
      if (ex.options.length < 2) add(ex.id, 'cần ít nhất 2 đáp án');
      break;
    }
    case 'fill-in':
      if (!ex.sentence.includes('___')) add(ex.id, 'câu thiếu chỗ trống "___"');
      if (ex.accepted.length === 0) add(ex.id, 'thiếu đáp án chấp nhận');
      break;
    case 'order':
      if ([...ex.tokens].sort().join('|') !== [...ex.answer].sort().join('|')) {
        add(ex.id, 'answer không phải hoán vị của tokens');
      }
      if (ex.tokens.join('') === ex.answer.join(''))
        add(ex.id, 'tokens đã đúng thứ tự (không cần sắp xếp)');
      break;
  }
}

function checkMock(
  summary: NonNullable<ContentIndex['mockTests']>[number],
  test: MockTest,
  add: (where: string, what: string) => void,
): void {
  const where = test.id;
  if (test.id !== summary.id) add(where, `id khác index (${summary.id})`);
  if (test.durationSec !== summary.durationSec) add(where, 'durationSec khác index');
  if (test.passPercent < 1 || test.passPercent > 100) add(where, 'passPercent phải trong 1–100');

  const questions = test.sections.flatMap((s) => s.questions);
  if (questions.length !== summary.questionCount)
    add(where, `questionCount (${summary.questionCount}) ≠ số câu thật (${questions.length})`);
  if (test.sections.map((s) => s.skill).join() !== summary.skills.join())
    add(where, 'skills trong index không khớp các phần thi');

  const ids = new Set<string>();
  for (const section of test.sections) {
    for (const ex of section.questions) {
      if (ids.has(ex.id)) add(where, `câu hỏi trùng id ${ex.id}`);
      ids.add(ex.id);
      if (ex.skill !== section.skill)
        add(ex.id, `kỹ năng "${ex.skill}" nằm trong phần "${section.skill}"`);
      if (ex.type === 'listen' && !ex.audio.tts?.text && !ex.audio.url)
        add(ex.id, 'câu nghe thiếu nguồn âm thanh');
      checkExercise(ex, add);
    }
  }
}
