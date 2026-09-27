import type { Lesson } from '@attendx/shared-types';
import {
  audioSlots,
  expectedFileSuffix,
  matchAudioFilename,
} from './audio-filename';

const lesson = (passageCount: number, mediaCount: number): Lesson => ({
  schemaVersion: 1,
  id: 'hsk3-l01',
  band: 3,
  order: 1,
  title: { vi: 'x' },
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
    expect(slots).toEqual([
      { target: 'blocks[dialogue].passages[0].audioUrl', kind: 'passage' },
      { target: 'blocks[dialogue].passages[1].audioUrl', kind: 'passage' },
      { target: 'blocks[dialogue].passages[2].audioUrl', kind: 'passage' },
      { target: 'blocks[dialogue].passages[3].audioUrl', kind: 'passage' },
      { target: 'media.audio[0].url', kind: 'media' },
    ]);
  });

  it('bài không có hội thoại/media.audio thì phần tương ứng rỗng', () => {
    expect(audioSlots(lesson(0, 0))).toEqual([]);
    expect(audioSlots(lesson(2, 0))).toHaveLength(2);
    expect(audioSlots(lesson(0, 2))).toEqual([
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
