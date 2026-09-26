/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentIndex, Lesson, WordsFile } from '../models/learning/content.model';
import { MockTest } from '../models/learning/mock-test.model';
import { environment } from '../../../environments/environment';
import {
  apiLessonAssetRefs,
  collectAudioUrls,
  contentApiUrl,
  contentKey,
  isApiContentUrl,
  isContentUrl,
  lessonAssetRefs,
  mockAssetRefs,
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

describe('mockAssetRefs (đề thi thử mẫu thật)', () => {
  const index = read<ContentIndex>('index.json');
  const summary = index.mockTests[0];
  const test = read<MockTest>(summary.file);
  const refs = mockAssetRefs(summary, test);

  it('có mục lục và file đề — đều BẮT BUỘC; câu hỏi nằm trong file đề nên không cần từ vựng/nét chữ', () => {
    expect(refs.map((r) => r.url)).toEqual(['/content/index.json', `/content/${summary.file}`]);
    expect(refs.every((r) => !r.optional)).toBe(true);
  });

  it('MỌI file bắt buộc đều thật sự tồn tại trên đĩa (không tải ra 404)', () => {
    for (const ref of refs) {
      expect(existsSync(join(dir, ref.url.replace('/content/', ''))), ref.url).toBe(true);
    }
  });

  it('câu nghe có audio.url thật thì file âm thanh BẮT BUỘC (đề báo "sẵn sàng" mà thiếu tiếng là sai)', () => {
    const withAudio = structuredClone(test);
    const listening = withAudio.sections
      .flatMap((s) => s.questions)
      .find((q) => q.type === 'listen');
    expect(listening, 'đề mẫu có câu nghe').toBeTruthy();
    if (listening?.type === 'listen')
      listening.audio = { url: '/content/audio/q1.mp3', slowUrl: '/content/audio/q1-slow.mp3' };
    const out = mockAssetRefs(summary, withAudio);
    expect(out).toContainEqual({ url: '/content/audio/q1.mp3' });
    expect(out).toContainEqual({ url: '/content/audio/q1-slow.mp3' });
    expect(out.filter((r) => r.url.includes('audio')).every((r) => !r.optional)).toBe(true);
  });
});

describe('URL nội dung từ API', () => {
  it('nhận diện URL API, khoá giữ query khác `v`', () => {
    const words = contentApiUrl('words?band=2');
    expect(words).toBe(`${environment.apiUrl}content/words?band=2`);
    expect(isApiContentUrl(words)).toBe(true);
    expect(isContentUrl(words)).toBe(true);
    expect(isContentUrl(`${environment.apiUrl}users`)).toBe(false);
    expect(contentKey(`${words}&v=3`)).toBe(words);
    expect(contentKey(contentApiUrl('words?band=1'))).not.toBe(contentKey(words));
  });

  it('apiLessonAssetRefs: mục lục, bài, từ các band ≤ band bài, nét chữ, mp3', () => {
    const lesson = {
      schemaVersion: 1,
      id: 'hsk2-l01',
      band: 2,
      order: 1,
      title: { vi: 'x' },
      blocks: [
        { id: 'l01-writing', type: 'writing', chars: ['你'], mode: 'trace' },
        {
          id: 'l01-dialogue',
          type: 'dialogue',
          speakers: [],
          lines: [
            {
              speakerId: 'a',
              hanzi: '你好',
              pinyin: 'nǐ hǎo',
              meaning: { vi: 'x' },
              audio: { url: 'https://res.cloudinary.com/x/d0.mp3' },
            },
          ],
        },
      ],
    } as Lesson;
    lesson.media = {
      pptxUrl: 'https://res.cloudinary.com/x/slides.pptx',
      audio: [
        {
          url: 'https://res.cloudinary.com/x/pinyin-t4.mp3',
          kind: 'pronunciation',
          title: { vi: 'Ngữ âm' },
        },
        { url: null, kind: 'classroom', title: { vi: 'Chưa có audio' } },
      ],
    };
    const dialogue = lesson.blocks.find((b) => b.type === 'dialogue');
    if (dialogue?.type === 'dialogue') {
      dialogue.passages = [
        {
          id: 'l01-dialogue-p1',
          fromLine: 1,
          toLine: 1,
          audioUrl: 'https://res.cloudinary.com/x/dialogue-p1.mp3',
        },
        { id: 'l01-dialogue-p2', fromLine: 1, toLine: 1, audioUrl: null },
      ];
    }
    const refs = apiLessonAssetRefs(lesson, []);
    const urls = refs.map((r) => r.url);
    expect(urls).toContain(contentApiUrl('index'));
    expect(urls).toContain(contentApiUrl('lessons/hsk2-l01'));
    expect(urls).toContain(contentApiUrl('words?band=1'));
    expect(urls).toContain(contentApiUrl('words?band=2'));
    expect(urls).not.toContain(contentApiUrl('words?band=3'));
    expect(urls).toContain('/content/strokes/4f60.json');
    expect(urls).toContain('https://res.cloudinary.com/x/d0.mp3');
    // bản ghi âm cấp bài (media.audio) và cấp đoạn (passages) có trong gói; mục chưa có URL và PowerPoint thì không
    expect(urls).toContain('https://res.cloudinary.com/x/pinyin-t4.mp3');
    expect(urls).toContain('https://res.cloudinary.com/x/dialogue-p1.mp3');
    expect(urls.filter((u) => u.includes('cloudinary')).length).toBe(3);
    expect(urls).not.toContain('https://res.cloudinary.com/x/slides.pptx');
    // âm thanh KHÔNG optional, nét chữ optional
    expect(refs.find((r) => r.url.endsWith('d0.mp3'))?.optional).toBeUndefined();
    expect(refs.find((r) => r.url.includes('strokes'))?.optional).toBe(true);
  });
});
