import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideBookText,
  LucideCheck,
  LucideChevronRight,
  LucideDynamicIcon,
  LucideLightbulb,
  LucideMessageCircle,
  LucidePenLine,
  LucideListChecks,
  LucidePlay,
  LucideRotateCcw,
  type LucideIcon,
} from '@lucide/angular';
import { ContentService } from '../../core/content/content.service';
import { I18nKey } from '../../core/i18n/dict.vi';
import { I18nService } from '../../core/i18n/i18n.service';
import { FocusChrome } from '../../core/layout/focus-chrome';
import { exercisePrompt } from '../../core/learning/exercise-text';
import { ProgressStore } from '../../core/learning/progress.store';
import { Lesson } from '../../core/models/learning/content.model';
import { versionOf } from '../../core/models/learning/hsk.model';
import { Exercise, ExerciseSkill } from '../../core/models/learning/exercise.model';
import { Button } from '../../shared/ui/button/button';
import { StateBlock } from '../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../learn/shared/lesson-screen';
import { ExercisePlayer, PlayerOutcome } from './exercise-player';
import { SKILL_ICON, SKILL_LABEL } from './skill-meta';

interface WrongGroup {
  skill: ExerciseSkill;
  icon: LucideIcon;
  label: I18nKey;
  count: number;
}

/** Bài tập tổng hợp của một bài: chạy bộ phát bài tập rồi tổng kết (điểm, đã học được gì, cần ôn lại gì). */
@Component({
  selector: 'app-practice-screen',
  imports: [
    ExercisePlayer,
    StateBlock,
    Button,
    RouterLink,
    LucideDynamicIcon,
    LucideRotateCcw,
    LucideChevronRight,
    LucideCheck,
    LucidePlay,
    LucideListChecks,
  ],
  templateUrl: './practice-screen.html',
})
export class PracticeScreen {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressStore);
  private readonly chrome = inject(FocusChrome);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute).snapshot;
  protected readonly lessonId = this.route.paramMap.get('lessonId') ?? '';
  /** `?section=<id>` (từ trang Bài tập): chỉ làm riêng một phần của bài. */
  private readonly sectionId = this.route.queryParamMap.get('section');

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly lesson = signal<Lesson | null>(null);
  protected readonly outcome = signal<PlayerOutcome | null>(null);
  /** Tăng mỗi lần làm lại để tạo mới bộ phát bài tập. */
  protected readonly attempt = signal(0);
  /** Bài kế tiếp theo `order` trong cùng cấp (hoặc bài đầu cấp sau); null nếu đã là bài cuối cùng. */
  protected readonly nextLessonId = signal<string | null>(null);

  protected readonly block = computed(() => {
    const block = this.lesson()?.blocks.find((b) => b.type === 'exercises');
    return block?.type === 'exercises' ? block : null;
  });
  /** Phần được chọn qua `?section=`; id lạ → undefined (làm cả bài). */
  private readonly onlySection = computed(() =>
    this.sectionId ? this.block()?.sections?.find((s) => s.id === this.sectionId) : undefined,
  );
  /** true: đang ở màn chọn câu hỏi; false: đang làm / đã xong. `?section=` hợp lệ hoặc bài chỉ có ≤ 1 câu thì bỏ qua màn này. */
  protected readonly picking = signal(false);
  /** Id các câu được chọn để làm (mặc định: tất cả). */
  protected readonly selected = signal<ReadonlySet<string>>(new Set());

  protected readonly allItems = computed(() => this.block()?.items ?? []);
  /** Các nhóm hiện ở màn chọn: từng phần của bài + (nếu có) nhóm "câu khác" chưa thuộc phần nào. */
  protected readonly pickGroups = computed(() => {
    const items = this.allItems();
    const byId = new Map(items.map((e, i) => [e.id, { exercise: e, number: i + 1 }]));
    const sections = this.block()?.sections ?? [];
    const used = new Set<string>();
    const groups = sections.map((section) => {
      const questions = section.itemIds.flatMap((id) => byId.get(id) ?? []);
      for (const q of questions) used.add(q.exercise.id);
      return { id: section.id, title: section.title, skill: section.skill, questions };
    });
    const rest = items.flatMap((e) => (used.has(e.id) ? [] : (byId.get(e.id) ?? [])));
    if (rest.length > 0 || groups.length === 0)
      groups.push({ id: '_rest', title: { vi: '', en: '' }, skill: undefined, questions: rest });
    return groups.filter((g) => g.questions.length > 0);
  });

  protected readonly playItems = computed<Exercise[]>(() => {
    const items = this.allItems();
    const only = this.onlySection();
    if (only) {
      const ids = new Set(only.itemIds);
      return items.filter((e) => ids.has(e.id));
    }
    const picked = this.selected();
    return items.filter((e) => picked.has(e.id));
  });
  protected readonly playGroups = computed(() => {
    const only = this.onlySection();
    if (only) return [only];
    const ids = new Set(this.playItems().map((e) => e.id));
    return (this.block()?.sections ?? []).filter((s) => s.itemIds.some((id) => ids.has(id)));
  });
  /** Chỉ làm một phần thì không tính là xong cả khối bài tập. */
  private readonly partial = computed(
    () => this.playItems().length < (this.block()?.items.length ?? 0),
  );
  protected readonly skillIcon = SKILL_ICON;
  protected readonly attempts = computed(() => [this.attempt()]);

  /** Những gì bài này đã dạy, đếm thẳng từ các block — không cần tải thêm dữ liệu. */
  protected readonly learned = computed(() => {
    const lesson = this.lesson();
    const words = lesson?.blocks.find((b) => b.type === 'vocabulary');
    const grammar = lesson?.blocks.find((b) => b.type === 'grammar');
    const dialogue = lesson?.blocks.find((b) => b.type === 'dialogue');
    const writing = lesson?.blocks.find((b) => b.type === 'writing');
    return {
      words: words?.type === 'vocabulary' ? words.wordIds.length : 0,
      grammar: grammar?.type === 'grammar' ? grammar.points.length : 0,
      dialogueLines: dialogue?.type === 'dialogue' ? dialogue.lines.length : 0,
      chars: writing?.type === 'writing' ? writing.chars.length : 0,
    };
  });

  protected readonly summary = computed(() => {
    const outcome = this.outcome();
    if (!outcome) return null;
    const correct = outcome.results.filter((r) => r.correct).length;
    const total = outcome.results.length;
    const wrong = outcome.exercises
      .map((exercise, i) => ({
        exercise,
        result: outcome.results[i],
        prompt: exercisePrompt(exercise),
      }))
      .filter((row) => !row.result.correct);

    const bySkill = new Map<ExerciseSkill, number>();
    for (const row of wrong)
      bySkill.set(row.exercise.skill, (bySkill.get(row.exercise.skill) ?? 0) + 1);
    const wrongGroups: WrongGroup[] = [...bySkill.entries()].map(([skill, count]) => ({
      skill,
      count,
      icon: SKILL_ICON[skill],
      label: SKILL_LABEL[skill],
    }));

    const correctIds = new Set(
      outcome.exercises.filter((_, i) => outcome.results[i].correct).map((e) => e.id),
    );
    const played = new Set(outcome.exercises.map((e) => e.id));
    const sections = this.playGroups().map((section) => ({
      id: section.id,
      title: section.title,
      total: section.itemIds.filter((id) => played.has(id)).length,
      correct: section.itemIds.filter((id) => correctIds.has(id)).length,
    }));

    return {
      correct,
      total,
      sections,
      percent: total === 0 ? 0 : Math.round((correct / total) * 100),
      wrong,
      wrongGroups,
    };
  });

  protected readonly icons: Record<'words' | 'grammar' | 'dialogue' | 'writing', LucideIcon> = {
    words: LucideBookText,
    grammar: LucideLightbulb,
    dialogue: LucideMessageCircle,
    writing: LucidePenLine,
  };

  constructor() {
    this.chrome.configure({ closeTo: `/learn/${this.lessonId}` });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.content.lesson(this.lessonId).subscribe({
      next: (lesson) => {
        this.lesson.set(lesson);
        const block = lesson.blocks.find((b) => b.type === 'exercises');
        const items = block?.type === 'exercises' ? block.items : [];
        this.selected.set(new Set(items.map((e) => e.id)));
        const hasOnly =
          !!this.sectionId &&
          block?.type === 'exercises' &&
          !!block.sections?.some((s) => s.id === this.sectionId);
        this.picking.set(!hasOnly && items.length > 1);
        this.chrome.configure({
          title: `${this.i18n.loc(lesson.title)} · ${this.i18n.t('block.exercises')}`,
        });
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  protected onFinished(outcome: PlayerOutcome): void {
    const total = outcome.results.length;
    const correct = outcome.results.filter((r) => r.correct).length;
    this.progress.recordActivity('exercises', total);
    this.progress.recordActivity('correct', correct);
    const block = this.block();
    if (block && !this.partial()) this.progress.markBlockDone(this.lessonId, block.id);
    this.chrome.progress.set(1);
    this.chrome.trailing.set('');
    this.outcome.set(outcome);
    const lesson = this.lesson();
    if (lesson) this.loadNextLessonId(lesson);
  }

  protected groupIds(group: { questions: { exercise: Exercise }[] }): string[] {
    return group.questions.map((q) => q.exercise.id);
  }

  protected isSelected(id: string): boolean {
    return this.selected().has(id);
  }

  protected toggle(id: string): void {
    this.selected.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  protected groupState(ids: string[]): 'all' | 'some' | 'none' {
    const picked = this.selected();
    const n = ids.filter((id) => picked.has(id)).length;
    return n === 0 ? 'none' : n === ids.length ? 'all' : 'some';
  }

  protected toggleGroup(ids: string[]): void {
    const all = this.groupState(ids) === 'all';
    this.selected.update((set) => {
      const next = new Set(set);
      for (const id of ids) {
        if (all) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  protected selectAll(on: boolean): void {
    this.selected.set(new Set(on ? this.allItems().map((e) => e.id) : []));
  }

  protected start(): void {
    if (this.playItems().length === 0) return;
    this.attempt.update((n) => n + 1);
    this.picking.set(false);
  }

  protected repick(): void {
    this.outcome.set(null);
    this.chrome.progress.set(0);
    this.chrome.trailing.set('');
    this.picking.set(true);
  }

  protected retry(): void {
    this.outcome.set(null);
    this.attempt.update((n) => n + 1);
  }

  /** Bài kế tiếp theo `order`: cùng cấp trước, hết cấp thì bài đầu của cấp kế (theo `band` tăng dần). */
  private loadNextLessonId(lesson: Lesson): void {
    this.content.levels().subscribe((levels) => {
      // Chỉ trong CÙNG phiên bản HSK: hết HSK 2.0 band 6 không nhảy sang HSK 3.0 band 1.
      const version = versionOf(lesson);
      const sorted = levels
        .filter((lv) => versionOf(lv) === version)
        .sort((a, b) => a.band - b.band);
      const levelIndex = sorted.findIndex((lv) => lv.band === lesson.band);
      if (levelIndex < 0) return;

      const lessons = [...sorted[levelIndex].lessons].sort((a, b) => a.order - b.order);
      const lessonIndex = lessons.findIndex((l) => l.id === lesson.id);
      if (lessonIndex >= 0 && lessonIndex < lessons.length - 1) {
        this.nextLessonId.set(lessons[lessonIndex + 1].id);
        return;
      }

      for (let i = levelIndex + 1; i < sorted.length; i++) {
        const first = [...sorted[i].lessons].sort((a, b) => a.order - b.order)[0];
        if (first) {
          this.nextLessonId.set(first.id);
          return;
        }
      }
      this.nextLessonId.set(null);
    });
  }
}
