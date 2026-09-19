import { Component, computed, signal } from '@angular/core';
import { LucideInfo, LucideTriangleAlert } from '@lucide/angular';
import { GrammarExample, GrammarPoint } from '../../../core/models/learning/content.model';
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

/**
 * Màn Ngữ pháp: công thức câu dạng khối màu theo vai trò, hộp "So sánh với tiếng Việt" (info) và
 * "Lỗi thường gặp" (warning) có màu nền riêng, ví dụ xếp theo độ khó và hiện dần bằng "hiện thêm".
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
    LucideInfo,
    LucideTriangleAlert,
  ],
  templateUrl: './grammar.html',
})
export class Grammar extends LessonScreen<'grammar'> {
  protected readonly blockType = 'grammar' as const;

  protected readonly block = computed(() => this.blockOf(this.lesson()));
  /** Độ khó tối đa đang hiện của từng điểm ngữ pháp (mặc định: mức thấp nhất). */
  private readonly shownLevel = signal<Record<string, Level>>({});

  constructor() {
    super();
    this.load();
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
}
