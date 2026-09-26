import { AudioMapFormatError, parseAudioMap } from './audio-map.parser';

describe('parseAudioMap (định dạng thật của audio-map.json)', () => {
  it('đọc cloudinaryFolder, dialogueTracks, otherTracks theo từng bài', () => {
    const r = parseAudioMap({
      'hsk1-l01': {
        cloudinaryFolder: 'hsk-lessons/hsk1-l01/audio/',
        dialogueTracks: ['01-1.mp3', '01-2.mp3'],
        otherTracks: ['01-4.mp3'],
      },
      'hsk1-l02': { dialogueTracks: ['02-1.mp3'] },
    });
    expect(r.lessons['hsk1-l01']).toEqual({
      folder: 'hsk-lessons/hsk1-l01/audio/',
      dialogue: ['01-1.mp3', '01-2.mp3'],
      other: ['01-4.mp3'],
    });
    expect(r.lessons['hsk1-l02']).toEqual({
      folder: null,
      dialogue: ['02-1.mp3'],
      other: [],
    });
    expect(r.skipped).toBe(0);
  });

  it('bỏ qua khoá không phải id bài; đếm mục hỏng', () => {
    const r = parseAudioMap({
      schemaVersion: 1,
      'hsk1-l01': { dialogueTracks: ['a.mp3'] },
      'hsk1-l02': { dialogueTracks: 'a.mp3' },
      'hsk1-l03': 5,
    });
    expect(Object.keys(r.lessons)).toEqual(['hsk1-l01']);
    expect(r.skipped).toBe(2);
  });

  it('báo lỗi khi không nhận ra gì', () => {
    expect(() => parseAudioMap({ foo: 1 })).toThrow(AudioMapFormatError);
    expect(() => parseAudioMap([])).toThrow(AudioMapFormatError);
  });
});
