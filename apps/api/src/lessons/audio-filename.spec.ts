import type { Lesson, ListenExercise } from '@attendx/shared-types';
import {
  type AudioSlot,
  audioSlots,
  deriveAudioAlias,
  describeSlotNames,
  expectedFileSuffix,
  matchAudioFilename,
} from './audio-filename';

const lesson = (passageCount: number, mediaCount: number): Lesson => ({
  schemaVersion: 1,
  id: 'hsk3-l01',
  band: 3,
  order: 1,
  title: { vi: 'x', en: 'x' },
  summary: { vi: 'x' },
  blocks: [
    {
      id: 'l01-dialogue',
      type: 'dialogue',
      speakers: [],
      lines: [],
      passages: Array.from({ length: passageCount }, (_, i) => ({
        id: `l01-dialogue-p${i + 1}`,
        fromLine: i + 1,
        toLine: i + 1,
        audioUrl: null,
      })),
    },
  ],
  media: {
    audio: Array.from({ length: mediaCount }, (_, i) => ({
      url: null,
      kind: 'pronunciation' as const,
      title: { vi: `bản ghi ${i}` },
    })),
  },
});

describe('audioSlots', () => {
  it('đoạn hội thoại trước, media.audio tiếp sau, đúng thứ tự khai báo', () => {
    const slots = audioSlots(lesson(4, 1));
    expect(slots).toMatchObject([
      { target: 'blocks[dialogue].passages[0].audioUrl', kind: 'passage' },
      { target: 'blocks[dialogue].passages[1].audioUrl', kind: 'passage' },
      { target: 'blocks[dialogue].passages[2].audioUrl', kind: 'passage' },
      { target: 'blocks[dialogue].passages[3].audioUrl', kind: 'passage' },
      {
        target: 'media.audio[0].url',
        kind: 'media',
        alias: 'pronunciation',
      },
    ]);
  });

  it('bài không có hội thoại/media.audio thì phần tương ứng rỗng', () => {
    expect(audioSlots(lesson(0, 0))).toEqual([]);
    expect(audioSlots(lesson(2, 0))).toHaveLength(2);
    expect(audioSlots(lesson(0, 2))).toMatchObject([
      { target: 'media.audio[0].url', kind: 'media' },
      { target: 'media.audio[1].url', kind: 'media' },
    ]);
  });
});

describe('matchAudioFilename — quy ước docs/hsk3-l01 (4 đoạn hội thoại + 1 bản ghi ngữ âm)', () => {
  const slots = audioSlots(lesson(4, 1));

  it('khớp cả 5 file đúng tên như bản soạn thật, không phân biệt hoa/thường', () => {
    const names = [
      'hsk3-l01-dialogue-p1.mp3',
      'hsk3-l01-dialogue-p2.mp3',
      'hsk3-l01-dialogue-p3.MP3',
      'hsk3-l01-dialogue-p4.mp3',
      'hsk3-l01-reading-t5.mp3',
    ];
    const results = names.map((n) => matchAudioFilename(n, slots));
    expect(results.map((r) => (r.matched ? r.target : null))).toEqual([
      'blocks[dialogue].passages[0].audioUrl',
      'blocks[dialogue].passages[1].audioUrl',
      'blocks[dialogue].passages[2].audioUrl',
      'blocks[dialogue].passages[3].audioUrl',
      'media.audio[0].url',
    ]);
  });

  it('`expectedFileSuffix` khớp đúng quy ước dùng ở trên (p1..p4 rồi t5)', () => {
    expect([0, 1, 2, 3, 4].map((i) => expectedFileSuffix(slots, i))).toEqual([
      'p1',
      'p2',
      'p3',
      'p4',
      't5',
    ]);
  });

  it('không có đuôi -p<N>/-t<N> thì không khớp và KHÔNG phải lỗi (file khác việc, vd ảnh bìa lẫn vào)', () => {
    for (const name of [
      'note.txt',
      'cover.mp3',
      'hsk3-l01-intro.mp3',
      'l01-1.mp3',
    ]) {
      expect(matchAudioFilename(name, slots)).toEqual({
        matched: false,
        issue: null,
      });
    }
  });

  it('số vượt quá tổng số khe là LỖI, không phải bỏ qua im lặng', () => {
    const r = matchAudioFilename('hsk3-l01-extra-t6.mp3', slots);
    expect(r.matched).toBe(false);
    expect((r as { issue: string }).issue).toMatch(/vượt quá tổng số khe/);
  });

  it('chữ cái sai loại khe (vd đặt p cho khe media, hoặc t cho khe hội thoại) là LỖI', () => {
    const wrongLetterForMedia = matchAudioFilename(
      'hsk3-l01-reading-p5.mp3',
      slots,
    );
    expect(wrongLetterForMedia.matched).toBe(false);
    expect((wrongLetterForMedia as { issue: string }).issue).toMatch(
      /không phải "p5"/,
    );

    const wrongLetterForPassage = matchAudioFilename(
      'hsk3-l01-dialogue-t1.mp3',
      slots,
    );
    expect(wrongLetterForPassage.matched).toBe(false);
    expect((wrongLetterForPassage as { issue: string }).issue).toMatch(
      /không phải "t1"/,
    );
  });

  it('bài không có đoạn hội thoại: mọi bản ghi media bắt đầu từ t1', () => {
    const noDialogue = audioSlots(lesson(0, 2));
    expect(matchAudioFilename('hsk2-l03-word-t1.mp3', noDialogue)).toEqual({
      matched: true,
      target: 'media.audio[0].url',
    });
    expect(matchAudioFilename('hsk2-l03-word-p1.mp3', noDialogue).matched).toBe(
      false,
    );
  });
});

describe('matchAudioFilename — khoá `key` của media.audio (2026-10-04)', () => {
  const slots: AudioSlot[] = [
    { target: 'blocks[dialogue].passages[0].audioUrl', kind: 'passage' },
    { target: 'media.audio[0].url', kind: 'media', key: 'pronunciation' },
    {
      target: 'media.audio[1].url',
      kind: 'media',
      key: 'workbook-pronunciation',
    },
    { target: 'media.audio[2].url', kind: 'media' },
  ];

  it('ghép theo khoá, không cần số -t<N>', () => {
    expect(matchAudioFilename('hsk2-l01-pronunciation.mp3', slots)).toEqual({
      matched: true,
      target: 'media.audio[0].url',
    });
  });

  it('nhiều khoá cùng khớp thì lấy khoá dài nhất', () => {
    expect(
      matchAudioFilename('hsk2-l01-workbook-pronunciation.mp3', slots),
    ).toEqual({ matched: true, target: 'media.audio[1].url' });
  });

  it('không có khoá khớp thì vẫn là "không dùng" (không lỗi)', () => {
    expect(matchAudioFilename('hsk2-l01-other.mp3', slots)).toEqual({
      matched: false,
      issue: null,
    });
  });

  it('đánh số -p/-t vẫn ưu tiên và dùng được song song', () => {
    expect(matchAudioFilename('hsk2-l01-x-t4.mp3', slots)).toEqual({
      matched: true,
      target: 'media.audio[2].url',
    });
  });

  it('audioSlots mang theo key của media.audio', () => {
    const l = lesson(0, 1);
    l.media = {
      audio: [
        { key: 'abc', url: null, kind: 'other', title: { vi: 'x', en: 'x' } },
      ],
    };
    expect(audioSlots(l).find((s) => s.kind === 'media')?.key).toBe('abc');
  });
});

describe('câu nghe ghép theo audio.key (2026-10-05)', () => {
  const l = lesson(0, 1);
  l.blocks.push({
    id: 'l01-exercises',
    type: 'exercises',
    items: [
      {
        id: 'l01-e1',
        type: 'mc',
        skill: 'reading',
        points: 1,
        stem: 'x',
        options: [
          { id: 'a', text: 'a' },
          { id: 'b', text: 'b' },
        ],
        answerId: 'a',
        explanation: { vi: 'x', en: 'x' },
      },
      {
        id: 'l01-e2',
        type: 'listen',
        skill: 'listening',
        points: 1,
        audio: { key: 'workbook-q01', tts: { text: '你好', lang: 'zh-CN' } },
        options: [
          { id: 'a', text: 'a' },
          { id: 'b', text: 'b' },
        ],
        answerId: 'a',
        explanation: { vi: 'x', en: 'x' },
      },
    ],
  });

  it('tạo khe exercise trỏ tới items[i].audio.fileUrl, sau các khe p/t', () => {
    const slots = audioSlots(l);
    expect(slots.at(-1)).toEqual({
      target: 'blocks[exercises].items[1].audio.fileUrl',
      kind: 'exercise',
      key: 'workbook-q01',
    });
    expect(matchAudioFilename('hsk3-l01-workbook-q01.mp3', slots)).toEqual({
      matched: true,
      target: 'blocks[exercises].items[1].audio.fileUrl',
    });
  });

  it('khe exercise không tham gia đánh số -t<N>', () => {
    const slots = audioSlots(l);
    // chỉ có 1 khe đánh số (media), nên -t2 vượt quá dù có thêm khe exercise
    expect(matchAudioFilename('x-t2.mp3', slots).matched).toBe(false);
  });
});

describe('câu nghe ghép theo số câu -q<N> (nhãn [BT 听力 N])', () => {
  const listen = (id: string, n: number | null): ListenExercise => ({
    id,
    type: 'listen',
    skill: 'listening',
    points: 1,
    audio: { tts: { text: '你好', lang: 'zh-CN' } },
    options: [
      { id: 'a', text: 'a' },
      { id: 'b', text: 'b' },
    ],
    answerId: 'a',
    explanation: {
      vi: n === null ? 'Câu nghe thường.' : `[BT 听力 ${n}] Lời thoại…`,
      en: n === null ? 'Plain.' : `[WB Listening ${n}] Dialogue…`,
    },
  });
  const withItems = (ns: (number | null)[]) => {
    const l = lesson(0, 0);
    l.blocks.push({
      id: 'l02-exercises',
      type: 'exercises',
      items: ns.map((n, i) => listen(`l02-e${i + 1}`, n)),
    });
    return audioSlots(l);
  };

  it('q07 và q7 đều ghép vào câu [BT 听力 7], không cần audio.key', () => {
    const slots = withItems([null, 6, 7]);
    const expected = {
      matched: true,
      target: 'blocks[exercises].items[2].audio.fileUrl',
    };
    expect(matchAudioFilename('hsk3-l02-workbook-q07.mp3', slots)).toEqual(
      expected,
    );
    expect(matchAudioFilename('hsk3-l02-workbook-q7.mp3', slots)).toEqual(
      expected,
    );
  });

  it('câu nghe thường không nhãn không có khe', () => {
    expect(withItems([null, null])).toEqual([]);
  });

  it('số vượt quá các câu nghe có nhãn là LỖI; bài không có nhãn nào thì chỉ "không dùng"', () => {
    const r = matchAudioFilename(
      'hsk3-l02-workbook-q09.mp3',
      withItems([1, 2]),
    );
    expect(r.matched).toBe(false);
    expect(!r.matched && r.issue).toMatch(/không có câu nghe \[BT 听力 9\]/);
    expect(matchAudioFilename('x-q09.mp3', withItems([null]))).toEqual({
      matched: false,
      issue: null,
    });
  });
});

describe('tên gợi ý suy ra từ nội dung media.audio (không cần key)', () => {
  const entries = [
    {
      url: null,
      kind: 'pronunciation' as const,
      hanzi: '双音节词语的重音',
      title: {
        vi: 'Ngữ âm giáo trình: Trọng âm của từ có hai âm tiết',
        en: 'Textbook pronunciation: Stress in disyllabic words',
      },
    },
    {
      url: null,
      kind: 'other' as const,
      hanzi: '一、听力',
      title: {
        vi: 'Sách bài tập — Phần nghe (一、听力, toàn bộ)',
        en: 'Workbook — Listening section (complete)',
      },
    },
    {
      url: null,
      kind: 'pronunciation' as const,
      hanzi: '三、语音',
      title: {
        vi: 'Sách bài tập — Phần ngữ âm (nghe và đọc theo)',
        en: 'Workbook — Pronunciation (listen and repeat)',
      },
    },
  ];
  const slots = (() => {
    const l = lesson(0, 0);
    l.id = 'hsk2-l03';
    l.media = { audio: entries };
    return audioSlots(l);
  })();

  it('suy ra pronunciation / workbook-listening / workbook-pronunciation', () => {
    expect(entries.map(deriveAudioAlias)).toEqual([
      'pronunciation',
      'workbook-listening',
      'workbook-pronunciation',
    ]);
  });

  it('3 file đặt tên tự nhiên ghép đúng khe, không cần key hay -t<N>', () => {
    const target = (f: string) => {
      const r = matchAudioFilename(f, slots);
      return r.matched ? r.target : null;
    };
    expect(target('hsk2-l03-pronunciation.mp3')).toBe('media.audio[0].url');
    expect(target('hsk2-l03-workbook-listening.mp3')).toBe(
      'media.audio[1].url',
    );
    expect(target('hsk2-l03-workbook-pronunciation.mp3')).toBe(
      'media.audio[2].url',
    );
    expect(target('HSK2-L03_Workbook_Listening.MP3')).toBe(
      'media.audio[1].url',
    );
  });

  it('phần tên thừa không bị nhầm sang bản ghi ngắn hơn; không khớp thì không dùng', () => {
    const noWorkbook = (() => {
      const l = lesson(0, 0);
      l.media = { audio: [entries[0]] };
      return audioSlots(l);
    })();
    expect(
      matchAudioFilename('hsk2-l03-workbook-pronunciation.mp3', noWorkbook)
        .matched,
    ).toBe(false);
  });

  it('hai bản ghi cùng tên gợi ý: tên trần không ghép (mơ hồ), -t<k> ghép theo thứ tự', () => {
    const l = lesson(0, 0);
    l.media = { audio: [entries[0], { ...entries[0] }] };
    const two = audioSlots(l);
    expect(matchAudioFilename('x-l01-pronunciation.mp3', two).matched).toBe(
      false,
    );
    expect(matchAudioFilename('x-l01-pronunciation-t2.mp3', two)).toEqual({
      matched: true,
      target: 'media.audio[1].url',
    });
  });

  it('describeSlotNames liệt kê tên dùng được cho thông báo', () => {
    expect(describeSlotNames(slots)).toBe(
      't1/pronunciation, t2/workbook-listening, t3/workbook-pronunciation',
    );
  });
});

describe('nhóm bản ghi cùng tên: workbook-listening-t1..t3 (HSK4) không đụng đoạn hội thoại', () => {
  const part = (n: number) => ({
    url: null,
    kind: 'other' as const,
    hanzi: '一、听力',
    title: {
      vi: `Sách bài tập — Phần nghe ${n}`,
      en: `Workbook — Listening part ${n}`,
    },
  });
  const slots = (() => {
    const l = lesson(5, 0); // 5 đoạn (3 hội thoại + 2 đoạn văn) như HSK4
    l.media = { audio: [part(1), part(2), part(3)] };
    return audioSlots(l);
  })();
  const target = (f: string) => {
    const r = matchAudioFilename(f, slots);
    return r.matched ? r.target : r;
  };

  it('t1..t3 ghép vào 3 bản ghi theo thứ tự, không bị coi là khe toàn cục 1–3 (đoạn hội thoại)', () => {
    expect(target('hsk4-l01-workbook-listening-t1.mp3')).toBe(
      'media.audio[0].url',
    );
    expect(target('hsk4-l01-workbook-listening-t3.mp3')).toBe(
      'media.audio[2].url',
    );
    // tên cũ đặt nhầm hậu tố p cũng ghép đúng nhóm, không đè lên passage-p1..p3
    expect(target('hsk4-l01-workbook-listening-p2.mp3')).toBe(
      'media.audio[1].url',
    );
  });

  it('passage-p<k> / dialogue-p<k> vẫn là đoạn hội thoại', () => {
    expect(target('hsk4-l01-passage-p4.mp3')).toBe(
      'blocks[dialogue].passages[3].audioUrl',
    );
  });

  it('số vượt nhóm là LỖI; tên trần (mơ hồ) không ghép', () => {
    const r = matchAudioFilename('hsk4-l01-workbook-listening-t4.mp3', slots);
    expect(!r.matched && r.issue).toMatch(/có 3 bản ghi "workbook-listening"/);
    expect(
      matchAudioFilename('hsk4-l01-workbook-listening.mp3', slots).matched,
    ).toBe(false);
  });
});
