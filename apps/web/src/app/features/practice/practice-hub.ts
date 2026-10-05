import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronRight, LucideDynamicIcon, LucidePlay } from '@lucide/angular';
import { ContentService } from '../../core/content/content.service';
import { I18nKey } from '../../core/i18n/dict.vi';
import { I18nService } from '../../core/i18n/i18n.service';
import { buildExerciseOutline } from '../../core/learning/exercise-outline';
import { ProgressStore } from '../../core/learning/progress.store';
import { Lesson, LevelSummary } from '../../core/models/learning/content.model';
import {
  HskBand,
  HskVersion,
  MAX_BAND,
  bandsOf,
  findLevel,
  versionOf,
} from '../../core/models/learning/hsk.model';
import { ExerciseType } from '../../core/models/learning/exercise.model';
import { LearnerSettingsStore } from '../../core/settings/learner-settings.store';
import { Button } from '../../shared/ui/button/button';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented/segmented';
import { StateBlock } from '../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../learn/shared/lesson-screen';
import { SKILL_ICON } from './skill-meta';

const TYPE_LABEL: Record<ExerciseType, I18nKey> = {
  mc: 'ex.type.mc',
  'fill-in': 'ex.type.fillIn',
  order: 'ex.type.order',
  listen: 'ex.type.listen',
  matching: 'ex.type.matching',
  'true-false': 'ex.type.trueFalse',
};

/** Trang Bài tập: chọn cấp + bài, xem danh sách câu theo phần, rồi làm cả bài hoặc riêng một phần. */
@Component({
  selector: 'app-practice-hub',
  imports: [
    RouterLink,
    Button,
    Segmented,
    StateBlock,
    LucideDynamicIcon,
    LucideChevronRight,
    LucidePlay,
  ],
  templateUrl: './practice-hub.html',
})
export class PracticeHub {
  private readonly content = inject(ContentService);
  private readonly learner = inject(LearnerSettingsStore);
  protected readonly progress = inject(ProgressStore);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly levels = signal<LevelSummary[]>([]);
  protected readonly version = signal<HskVersion>(this.learner.hskVersion());
  protected readonly band = signal<HskBand>(this.learner.band());
  protected readonly selectedId = signal<string | null>(null);

  protected readonly lessonLoading = signal(false);
  protected readonly lessonError = signal<string | null>(null);
  protected readonly lesson = signal<Lesson | null>(null);

  protected readonly skillIcon = SKILL_ICON;
  /** Chỉ hiện bộ chọn phiên bản khi mục lục thật sự có nhiều hơn một phiên bản. */
  protected readonly versionOptions = computed<SegmentedOption<HskVersion>[]>(() => {
    const present = new Set(this.levels().map((l) => versionOf(l)));
    return (['3.0', '2.0'] as const)
      .filter((v) => present.has(v))
      .map((v) => ({ value: v, label: `HSK ${v}` }));
  });
  protected readonly bandOptions = computed<SegmentedOption<HskBand>[]>(() =>
    bandsOf(this.version()).map((b) => ({ value: b, label: String(b) })),
  );

  /** Chỉ những bài có khối bài tập mới chọn được. */
  protected readonly lessons = computed(() =>
    (findLevel(this.levels(), this.band(), this.version())?.lessons ?? []).filter((l) =>
      l.blockTypes.includes('exercises'),
    ),
  );

  protected readonly block = computed(() => {
    const block = this.lesson()?.blocks.find((b) => b.type === 'exercises');
    return block?.type === 'exercises' ? block : null;
  });
  protected readonly outline = computed(() => {
    const block = this.block();
    return block ? buildExerciseOutline(block.items, block.sections) : [];
  });
  protected readonly total = computed(() => this.block()?.items.length ?? 0);
  protected readonly done = computed(() => {
    const block = this.block();
    const id = this.selectedId();
    return !!block && !!id && this.progress.isBlockDone(id, block.id);
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.content.levels().subscribe({
      next: (levels) => {
        this.levels.set(levels);
        this.loading.set(false);
        this.selectFirst();
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  protected setVersion(version: HskVersion): void {
    this.version.set(version);
    this.band.update((b) => Math.min(b, MAX_BAND[version]) as HskBand);
    this.learner.setVersion(version);
    this.selectFirst();
  }

  protected setBand(band: HskBand): void {
    this.band.set(band);
    this.selectFirst();
  }

  protected select(id: string): void {
    if (id === this.selectedId() && !this.lessonError()) return;
    this.selectedId.set(id);
    this.loadLesson(id);
  }

  protected typeLabel(type: ExerciseType): I18nKey {
    return TYPE_LABEL[type];
  }

  protected reloadLesson(): void {
    const id = this.selectedId();
    if (id) this.loadLesson(id);
  }

  private selectFirst(): void {
    const first = this.lessons()[0];
    if (!first) {
      this.selectedId.set(null);
      this.lesson.set(null);
      this.lessonError.set(null);
      return;
    }
    this.select(first.id);
  }

  private loadLesson(id: string): void {
    this.lesson.set(null);
    this.lessonError.set(null);
    this.lessonLoading.set(true);
    this.content.lesson(id).subscribe({
      next: (lesson) => {
        // Bỏ kết quả của lần chọn cũ nếu người dùng đã chuyển sang bài khác trong lúc chờ.
        if (this.selectedId() !== id) return;
        this.lesson.set(lesson);
        this.lessonLoading.set(false);
      },
      error: (err) => {
        if (this.selectedId() !== id) return;
        this.lessonError.set(contentErrorMessage(err, this.i18n));
        this.lessonLoading.set(false);
      },
    });
  }
}
