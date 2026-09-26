import { Component, computed, signal } from '@angular/core';
import {
  LucideChevronRight,
  LucideInfo,
  LucideRotateCcw,
  LucideTriangleAlert,
} from '@lucide/angular';
import { buildGrammarPracticeQuestions } from '../../../core/learning/grammar-quiz';
import { GrammarExample, GrammarPoint, Lesson } from '../../../core/models/learning/content.model';
import { MultipleChoiceExercise } from '../../../core/models/learning/exercise.model';
import { ExercisePlayer, PlayerOutcome } from '../../practice/exercise-player';
import { Button } from '../../../shared/ui/button/button';
import { AudioButton } from '../../../shared/ui/learning/audio-button';
import { HanziText } from '../../../shared/ui/learning/hanzi-text';
import { RoleChip } from '../../../shared/ui/learning/role-chip';
import { TonePinyin } from '../../../shared/ui/learning/tone-pinyin';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { BlockFooter } from '../shared/block-footer';
import { LessonHeader } from '../shared/lesson-header';
import { LessonScreen } from '../shared/lesson-screen';

type Level = 1 | 2 | 3;
type Stage = 'points' | 'practice';

/**
 * Màn Ngữ pháp: danh sách điểm ngữ pháp bên trái (cuộn ngang trên di động), chi tiết bên phải — công
 * thức câu dạng khối màu theo vai trò, hộp "So sánh với tiếng Việt" (info) và "Lỗi thường gặp" (warning),
 * ví dụ xếp theo độ khó và hiện dần bằng "hiện thêm". Xem hết các điểm rồi sang **Luyện tập**: trắc
 * nghiệm cách đọc đúng, dựng từ chính ví dụ của từng điểm (`buildGrammarPracticeQuestions`) và chạy qua
 * `ExercisePlayer` dùng chung với khối Bài tập. Hoàn thành khối chỉ tính sau khi qua Luyện tập.
 */
@Component({
  selector: 'app-grammar',
  imports: [
    LessonHeader,
    BlockFooter,
    StateBlock,
    RoleChip,
    HanziText,
    TonePinyin,
    AudioButton,
    Button,
    ExercisePlayer,
    LucideInfo,
    LucideTriangleAlert,
    LucideChevronRight,
    LucideRotateCcw,
  ],
  templateUrl: './grammar.html',
})
export class Grammar extends LessonScreen<'grammar'> {
  protected readonly blockType = 'grammar' as const;

  protected readonly block = computed(() => this.blockOf(this.lesson()));
  protected readonly stage = signal<Stage>('points');

  protected readonly selectedId = signal<string | null>(null);
  protected readonly selectedPoint = computed<GrammarPoint | null>(() => {
    const points = this.block()?.points ?? [];
    return points.find((p) => p.id === this.selectedId()) ?? points[0] ?? null;
  });
  /** Độ khó tối đa đang hiện của từng điểm ngữ pháp (mặc định: mức thấp nhất). */
  private readonly shownLevel = signal<Record<string, Level>>({});

  /** Có ít nhất một điểm có ví dụ thì mới dựng được câu hỏi Luyện tập. */
  protected readonly hasPracticeContent = computed(() =>
    (this.block()?.points ?? []).some((p) => p.examples.length > 0),
  );
  protected readonly practiceQuestions = signal<MultipleChoiceExercise[]>([]);
  protected readonly practiceOutcome = signal<PlayerOutcome | null>(null);
  protected readonly practiceScore = computed(() => {
    const outcome = this.practiceOutcome();
    if (!outcome) return null;
    return {
      correct: outcome.results.filter((r) => r.correct).length,
      total: outcome.results.length,
    };
  });

  constructor() {
    super();
    this.load();
  }

  protected override onLoaded(lesson: Lesson): void {
    const block = this.blockOf(lesson);
    this.stage.set('points');
    this.selectedId.set(block?.points[0]?.id ?? null);
    this.practiceOutcome.set(null);
  }

  protected selectPoint(id: string): void {
    this.selectedId.set(id);
  }

  private levelsOf(point: GrammarPoint): Level[] {
    return [...new Set(point.examples.map((e) => e.level))].sort((a, b) => a - b);
  }

  private currentLevel(point: GrammarPoint): Level {
    return this.shownLevel()[point.id] ?? this.levelsOf(point)[0] ?? 1;
  }

  /** Ví dụ đang hiện, xếp theo độ khó tăng dần (giữ thứ tự gốc trong cùng mức). */
  protected visibleExamples(point: GrammarPoint): GrammarExample[] {
    const max = this.currentLevel(point);
    return point.examples
      .map((example, index) => ({ example, index }))
      .filter(({ example }) => example.level <= max)
      .sort((a, b) => a.example.level - b.example.level || a.index - b.index)
      .map(({ example }) => example);
  }

  protected hasMore(point: GrammarPoint): boolean {
    return this.levelsOf(point).some((l) => l > this.currentLevel(point));
  }

  protected showMore(point: GrammarPoint): void {
    const next = this.levelsOf(point).find((l) => l > this.currentLevel(point));
    if (next) this.shownLevel.update((s) => ({ ...s, [point.id]: next }));
  }

  protected startPractice(): void {
    this.practiceQuestions.set(buildGrammarPracticeQuestions(this.block()?.points ?? []));
    this.practiceOutcome.set(null);
    this.stage.set('practice');
  }

  protected onPracticeFinished(outcome: PlayerOutcome): void {
    const correct = outcome.results.filter((r) => r.correct).length;
    this.progress.recordActivity('exercises', outcome.results.length);
    this.progress.recordActivity('correct', correct);
    this.practiceOutcome.set(outcome);
  }
}
