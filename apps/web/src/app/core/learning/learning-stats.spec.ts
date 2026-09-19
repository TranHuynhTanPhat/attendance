import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../auth/auth.service';
import { LessonSummary, LevelSummary } from '../models/learning/content.model';
import { CLOCK } from '../utils/clock';
import { LearningStats } from './learning-stats';
import { levelProgress, nextLesson } from './level-progress';
import { ProgressStore } from './progress.store';
import { SrsStore } from './srs/srs.store';

const lesson = (id: string, order: number, blocks = 5): LessonSummary => ({
  id,
  band: 1,
  order,
  file: `${id}.json`,
  title: { vi: id },
  wordCount: 1,
  blockTypes: Array.from({ length: blocks }, () => 'vocabulary' as const),
  estMinutes: 10,
});
const level: LevelSummary = {
  band: 1,
  title: { vi: 'HSK 1' },
  wordsFile: 'w.json',
  lessons: [lesson('a', 1), lesson('b', 2), lesson('c', 3)],
};

describe('level-progress', () => {
  it('phần trăm = block đã xong / tổng block của cấp; đếm số bài hoàn thành', () => {
    const done = (id: string) => ({ a: 5, b: 2, c: 0 })[id] ?? 0;
    expect(levelProgress(level, done)).toEqual({
      percent: 47,
      blocksDone: 7,
      blocks: 15,
      lessonsDone: 1,
      lessons: 3,
    });
  });

  it('không vượt 100% dù dữ liệu cũ ghi nhiều block hơn hiện có', () => {
    expect(levelProgress(level, () => 99).percent).toBe(100);
  });

  it('cấp chưa có nội dung → 0, không chia cho 0', () => {
    expect(levelProgress(null, () => 0)).toEqual({
      percent: 0,
      blocksDone: 0,
      blocks: 0,
      lessonsDone: 0,
      lessons: 0,
    });
  });

  it('nextLesson ưu tiên bài đang học dở, rồi tới bài chưa học đầu tiên, hết thì null', () => {
    expect(nextLesson(level, (id) => ({ a: 5, b: 2 })[id as 'a' | 'b'] ?? 0)?.id).toBe('b');
    expect(nextLesson(level, (id) => ({ a: 5 })[id as 'a'] ?? 0)?.id).toBe('b'); // b chưa học, c chưa học → b (đứng trước)
    expect(nextLesson(level, () => 5)).toBeNull();
  });
});

describe('LearningStats', () => {
  let now = new Date(2026, 8, 19, 10, 0).getTime();
  let stats: LearningStats;
  let progress: ProgressStore;

  beforeEach(() => {
    localStorage.clear();
    now = new Date(2026, 8, 19, 10, 0).getTime();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
        { provide: CLOCK, useValue: () => now },
      ],
    });
    stats = TestBed.inject(LearningStats);
    progress = TestBed.inject(ProgressStore);
  });

  it('streak: hôm nay + hôm qua = 2; qua ngày mới mà chưa học thì vẫn giữ, bỏ 2 ngày thì mất', () => {
    progress.recordActivity('reviews');
    now = new Date(2026, 8, 20, 9, 0).getTime();
    progress.recordActivity('reviews');
    expect(stats.streak()).toEqual({ current: 2, best: 2, activeToday: true });

    now = new Date(2026, 8, 21, 8, 0).getTime(); // ngày mới, chưa học
    expect(stats.streak()).toMatchObject({ current: 2, activeToday: false }); // còn cả ngày để giữ chuỗi

    now = new Date(2026, 8, 22, 8, 0).getTime(); // bỏ lỡ nguyên ngày 21
    expect(stats.streak()).toMatchObject({ current: 0, best: 2 });
  });

  it('activitySeries: lượt học mỗi ngày trong N ngày, ngày trống là 0, đúng thứ tự cũ → mới', () => {
    progress.recordActivity('reviews', 3);
    progress.recordActivity('exercises', 2);
    progress.recordActivity('newCards', 9); // KHÔNG tính vào lượt học (đã nằm trong reviews)
    now = new Date(2026, 8, 21, 10, 0).getTime();
    progress.recordActivity('blocks');

    expect(stats.activitySeries(4)).toEqual([
      { day: '2026-09-18', value: 0 },
      { day: '2026-09-19', value: 5 },
      { day: '2026-09-20', value: 0 },
      { day: '2026-09-21', value: 1 },
    ]);
  });

  it('todayStat và totals (độ chính xác bài tập)', () => {
    progress.recordActivity('exercises', 8);
    progress.recordActivity('correct', 6);
    progress.recordActivity('reviews', 4);
    expect(stats.todayStat()).toMatchObject({ exercises: 8, correct: 6, reviews: 4 });
    expect(stats.totals()).toMatchObject({
      exercises: 8,
      correct: 6,
      accuracy: 75,
      reviews: 4,
      days: 1,
    });
  });

  it('totals khi chưa có bài tập không chia cho 0', () => {
    expect(stats.totals().accuracy).toBe(0);
  });

  it('badgeContext gom số liệu từ tiến độ, thẻ ôn và lượt thi thử', () => {
    const srs = TestBed.inject(SrsStore);
    srs.addWords(['a', 'b']);
    srs.rate('a', 'good');
    for (let i = 0; i < 5; i++) progress.markBlockDone('a', `b${i}`);
    progress.addMockAttempt({
      id: '1',
      testId: 't',
      band: 1,
      submittedAt: now,
      durationSec: 60,
      usedSec: 30,
      earned: 8,
      max: 10,
      percent: 80,
      passed: true,
      bySkill: [],
      answers: [],
      auto: false,
    });
    progress.addMockAttempt({
      id: '2',
      testId: 't',
      band: 1,
      submittedAt: now,
      durationSec: 60,
      usedSec: 30,
      earned: 2,
      max: 10,
      percent: 20,
      passed: false,
      bySkill: [],
      answers: [],
      auto: false,
    });

    expect(stats.badgeContext([level])).toMatchObject({
      wordsLearned: 1,
      blocksDone: 5,
      lessonsDone: 1,
      mockAttempts: 2,
      mockPassed: 1,
      streakBest: 1,
    });
  });
});
