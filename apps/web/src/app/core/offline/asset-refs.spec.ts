/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentIndex, Lesson, WordsFile } from '../models/learning/content.model';
import {
  collectAudioUrls,
  contentKey,
  isContentUrl,
  lessonAssetRefs,
  strokePath,
} from './asset-refs';

const dir = join(process.cwd(), 'public', 'content');
const read = <T>(rel: string): T => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as T;

describe('contentKey / isContentUrl / strokePath', () => {
  it('bỏ query ?v= khỏi khoá; chỉ /content/ mới là nội dung', () => {
    expect(contentKey('/content/hsk1/l01.json?v=3')).toBe('/content/hsk1/l01.json');
    expect(isContentUrl('/content/index.json?v=1')).toBe(true);
    expect(isContentUrl('/api/v1/users')).toBe(false);
    expect(isContentUrl('https://cdn.example.com/content/x.mp3')).toBe(false);
  });

  it('đường dẫn nét theo mã Unicode hex', () => {
    expect(strokePath('你')).toBe('/content/strokes/4f60.json');
    expect(strokePath('')).toBeNull();
  });
});

describe('collectAudioUrls', () => {
  it('gom url và slowUrl của mọi trường audio ở mọi độ sâu, bỏ trùng, bỏ TTS', () => {
    const data = {
      words: [
        {
          audio: { url: '/a.mp3', slowUrl: '/a-slow.mp3' },
          example: { audio: { url: '/ex.mp3' } },
        },
        { audio: { tts: { text: '你', lang: 'zh-CN' } } },
        { audio: { url: '/a.mp3' } },
      ],
      lines: [{ hanzi: '你', audio: { url: '/line.mp3', tts: { text: '你', lang: 'zh-CN' } } }],
    };
    expect(collectAudioUrls(data).sort()).toEqual([
      '/a-slow.mp3',
      '/a.mp3',
      '/ex.mp3',
      '/line.mp3',
    ]);
    expect(collectAudioUrls({ note: 'không có audio' })).toEqual([]);
    expect(collectAudioUrls(null)).toEqual([]);
  });
});

describe('lessonAssetRefs (nội dung mẫu thật)', () => {
  const index = read<ContentIndex>('index.json');
  const level = index.levels[0];
  const words = read<WordsFile>(level.wordsFile).words;
  const summary = level.lessons[0];
  const lesson = read<Lesson>(summary.file);
  const vocab = lesson.blocks.find((b) => b.type === 'vocabulary');
  const lessonWords = words.filter(
    (w) => vocab?.type === 'vocabulary' && vocab.wordIds.includes(w.id),
  );
  const refs = lessonAssetRefs(index, summary, lesson, lessonWords);

  it('có mục lục, file từ vựng của cấp và file bài — đều BẮT BUỘC', () => {
    const required = refs.filter((r) => !r.optional).map((r) => r.url);
    expect(required).toEqual([
      '/content/index.json',
      `/content/${level.wordsFile}`,
      `/content/${summary.file}`,
    ]);
  });

  it('có nét chữ của mọi chữ Hán trong từ của bài + chữ luyện viết; nét là tuỳ chọn', () => {
    const strokes = refs.filter((r) => r.url.startsWith('/content/strokes/'));
    expect(strokes.length).toBeGreaterThan(0);
    expect(strokes.every((r) => r.optional)).toBe(true);
    const wanted = new Set<string>();
    for (const w of lessonWords) [...w.hanzi].forEach((c) => wanted.add(strokePath(c) as string));
    for (const url of wanted) expect(strokes.map((r) => r.url)).toContain(url);
  });

  it('không trùng lặp, và MỌI file bắt buộc đều thật sự tồn tại trên đĩa (không tải ra 404)', () => {
    const urls = refs.map((r) => r.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const ref of refs.filter((r) => !r.optional)) {
      expect(existsSync(join(dir, ref.url.replace('/content/', ''))), ref.url).toBe(true);
    }
  });

  it('bài mẫu dùng TTS nên không có file âm thanh; nếu có audio.url thật thì BẮT BUỘC (không optional)', () => {
    expect(refs.some((r) => /\.(mp3|wav|ogg|m4a|webm)$/.test(r.url))).toBe(false);
    const withAudio = structuredClone(lessonWords);
    withAudio[0].audio = { url: 'https://cdn.example.com/nihao.mp3?sig=abc' };
    const out = lessonAssetRefs(index, summary, lesson, withAudio);
    expect(out.find((r) => r.url.includes('nihao.mp3'))).toEqual({
      url: 'https://cdn.example.com/nihao.mp3?sig=abc',
    });
  });
});
