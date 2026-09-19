import { Analysis, Frame, SyllableTarget, WRONG_TONE_CAP } from '../../core/speech/tone.util';
import { MIN_RMS } from '../../core/speech/recorder.service';
import {
  CALIBRATION_FORMAT,
  buildCalibrationRecord,
  calibrationFileName,
  voicedRatio,
} from './calibration';

const targets: SyllableTarget[] = [
  { text: 'nǐ', citation: 3, actual: 2 },
  { text: 'hǎo', citation: 3, actual: 3 },
];
const frames: Frame[] = [
  { t: 10.4, rms: 0.123456789, f0: 220.04 },
  { t: 26.6, rms: 0.001, f0: null },
  { t: 42, rms: 0.05, f0: null },
];
const analysis: Analysis = {
  ok: true,
  overall: 82,
  syllables: [
    {
      target: targets[0],
      skipped: false,
      score: { score: 90, detected: 2, shape: [0], ideal: [0], error: 0.4567 },
    },
    {
      target: targets[1],
      skipped: false,
      score: { score: 74, detected: 3, shape: [0], ideal: [0], error: 1.04 },
    },
  ],
};
const base = {
  speaker: '  nữ-25-laptop ',
  intent: 'correct' as const,
  word: { hanzi: '你好', pinyin: 'nǐ hǎo' },
  targets,
  frames,
  durationMs: 1234.7,
  analysis,
  now: new Date('2026-09-19T03:04:05Z'),
  userAgent: 'UA',
};

describe('buildCalibrationRecord', () => {
  const record = buildCalibrationRecord(base);

  it('có định dạng, phiên bản, thời điểm, nhãn người nói (đã trim) và ý định', () => {
    expect(record).toMatchObject({
      format: CALIBRATION_FORMAT,
      version: 1,
      createdAt: '2026-09-19T03:04:05.000Z',
      speaker: 'nữ-25-laptop',
      intent: 'correct',
      userAgent: 'UA',
      durationMs: 1235,
    });
  });

  it('ghi lại ngưỡng đang dùng để biết kết quả ứng với bản mã nào', () => {
    expect(record.thresholds).toEqual({
      wrongToneCap: WRONG_TONE_CAP,
      minRms: MIN_RMS,
      contourPoints: 12,
    });
  });

  it('CHỈ có cao độ + năng lượng theo thời gian (làm tròn), không có bất kỳ dữ liệu âm thanh nào', () => {
    expect(record.frames).toEqual([
      { t: 10, rms: 0.12346, f0: 220 },
      { t: 27, rms: 0.001, f0: null },
      { t: 42, rms: 0.05, f0: null },
    ]);
    const json = JSON.stringify(record);
    expect(json).not.toMatch(/blob:|data:audio|playbackUrl|samples/i);
  });

  it('kết quả chấm lúc thu: thanh cần đọc SAU biến điệu, thanh nghe ra, điểm, sai số', () => {
    expect(record.result).toEqual({
      ok: true,
      overall: 82,
      syllables: [
        { text: 'nǐ', expected: 2, detected: 2, score: 90, error: 0.46 },
        { text: 'hǎo', expected: 3, detected: 3, score: 74, error: 1.04 },
      ],
    });
  });

  it('không chấm được thì ghi lý do; chưa có phân tích thì ghi "no-analysis"', () => {
    expect(
      buildCalibrationRecord({ ...base, analysis: { ok: false, reason: 'cannot-split' } }).result,
    ).toEqual({
      ok: false,
      reason: 'cannot-split',
    });
    expect(buildCalibrationRecord({ ...base, analysis: null }).result).toEqual({
      ok: false,
      reason: 'no-analysis',
    });
  });

  it('nhãn người nói trống → "khong-ro"; khứ hồi JSON không mất dữ liệu', () => {
    expect(buildCalibrationRecord({ ...base, speaker: '   ' }).speaker).toBe('khong-ro');
    expect(JSON.parse(JSON.stringify(record))).toEqual(record);
  });
});

describe('calibrationFileName', () => {
  it('chỉ gồm chữ/số/gạch nối (bỏ dấu tiếng Việt và ký tự lạ), kèm ý định và thời điểm', () => {
    const name = calibrationFileName(buildCalibrationRecord(base));
    expect(name).toBe('tone-nu-25-laptop-ni-hao-correct-20260919030405.json');
    expect(name).toMatch(/^[a-z0-9.-]+$/);
  });
});

describe('voicedRatio', () => {
  it('chỉ tính các khung đủ to (≥ MIN_RMS): tỉ lệ khung có cao độ', () => {
    // khung 1 có f0, khung 2 quá nhỏ (bỏ qua), khung 3 to nhưng không dò được
    expect(voicedRatio(frames)).toBe(0.5);
    expect(voicedRatio([])).toBe(0);
    expect(voicedRatio([{ t: 0, rms: 0.0001, f0: 100 }])).toBe(0);
  });
});
