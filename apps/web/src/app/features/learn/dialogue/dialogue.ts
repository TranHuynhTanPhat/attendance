import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { AudioButton } from '../../../shared/ui/learning/audio-button';
import { LucideMic, LucidePause, LucidePlay } from '@lucide/angular';
import { AudioService } from '../../../core/audio/audio.service';
import {
  DIALOGUE_SPEEDS,
  DialogueToggles,
  LearnerSettingsStore,
} from '../../../core/settings/learner-settings.store';
import { LineGroup, groupDialogueLines } from '../../../core/learning/dialogue-groups';
import { DialoguePassage } from '../../../core/models/learning/content.model';
import { Button } from '../../../shared/ui/button/button';
import { HanziText } from '../../../shared/ui/learning/hanzi-text';
import { TonePinyin } from '../../../shared/ui/learning/tone-pinyin';
import { Segmented, SegmentedOption } from '../../../shared/ui/segmented/segmented';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { ToggleChip } from '../../../shared/ui/toggle-chip/toggle-chip';
import { BlockFooter } from '../shared/block-footer';
import { LessonHeader } from '../shared/lesson-header';
import { LessonScreen } from '../shared/lesson-screen';
import { RolePlay } from './role-play';

type Stage = 'listen' | 'roleplay';

/**
 * Màn Hội thoại: bong bóng chat trái/phải, 3 công tắc độc lập (Hán / pinyin / nghĩa) để một hội thoại
 * phục vụ cả luyện nghe, luyện đọc và tra nghĩa. Bấm câu → phát + highlight; có "phát tất cả",
 * tốc độ 0.75×/1×/1.25× (được nhớ trong cài đặt) và thanh tua theo chỉ số câu. Nút "🎤 Luyện nói theo
 * vai" chuyển sang `RolePlay` — hoạt động THÊM (không chặn hoàn thành khối, giống Luyện phát âm).
 */
@Component({
  selector: 'app-dialogue',
  imports: [
    LessonHeader,
    AudioButton,
    BlockFooter,
    StateBlock,
    HanziText,
    TonePinyin,
    ToggleChip,
    Segmented,
    Button,
    RolePlay,
    LucidePlay,
    LucidePause,
    LucideMic,
  ],
  templateUrl: './dialogue.html',
})
export class Dialogue extends LessonScreen<'dialogue'> {
  protected readonly blockType = 'dialogue' as const;

  private readonly audio = inject(AudioService);
  private readonly learner = inject(LearnerSettingsStore);

  protected readonly stage = signal<Stage>('listen');
  protected readonly toggles = this.learner.dialogue;
  protected readonly block = computed(() => this.blockOf(this.lesson()));
  protected readonly speakers = computed(
    () => new Map((this.block()?.speakers ?? []).map((s) => [s.id, s])),
  );
  /** Mỗi đoạn hội thoại gốc một khối, audio của đoạn nằm ngay đầu khối (xem `groupDialogueLines`). */
  protected readonly groups = computed<LineGroup[]>(() => {
    const block = this.block();
    return block ? groupDialogueLines(block.lines, block.passages) : [];
  });
  protected readonly canRolePlay = computed(() => (this.block()?.speakers.length ?? 0) >= 2);

  protected readonly speed = this.learner.dialogueSpeed;
  protected readonly speedOptions: SegmentedOption<number>[] = DIALOGUE_SPEEDS.map((s) => ({
    value: s,
    label: `${s}×`,
  }));
  protected readonly activeLine = signal(-1);
  protected readonly playingAll = signal(false);
  private sequence: { cancel(): void } | null = null;

  constructor() {
    super();
    this.load();
    inject(DestroyRef).onDestroy(() => {
      this.sequence?.cancel();
      this.audio.stop();
    });
  }

  protected lineKey(index: number): string {
    return `dlg:${this.lessonId}:${index}`;
  }

  protected setToggle(key: keyof DialogueToggles, value: boolean): void {
    this.learner.setDialogueToggle(key, value);
  }

  /** Bấm một câu: dừng "phát tất cả" (nếu có) rồi phát đúng câu đó và highlight. */
  protected playLine(index: number): void {
    const line = this.block()?.lines[index];
    if (!line) return;
    this.stopAll();
    this.activeLine.set(index);
    void this.audio.play(this.lineKey(index), line.audio, { speed: this.speed() });
  }

  /** Bấm phát bản ghi của một đoạn: dừng "phát tất cả" các lượt lời (TTS) đang chạy để hai nguồn không chồng tiếng. */
  protected onPassageAudioStart(): void {
    this.stopAll();
    this.activeLine.set(-1);
  }

  protected passageLabel(passage: DialoguePassage): string {
    return passage.title ? this.i18n.loc(passage.title) : passage.id;
  }

  protected toggleAll(): void {
    if (this.playingAll()) {
      this.stopAll();
      return;
    }
    const count = this.block()?.lines.length ?? 0;
    const active = this.activeLine();
    this.startFrom(active >= 0 && active < count - 1 ? active : 0);
  }

  protected setSpeed(speed: number): void {
    this.learner.setDialogueSpeed(speed);
    // Tốc độ áp dụng từ dòng kế tiếp; đang "phát tất cả" thì chạy lại từ dòng hiện tại cho rõ ràng.
    if (this.playingAll()) this.startFrom(Math.max(0, this.activeLine()));
  }

  protected seek(index: number): void {
    this.activeLine.set(index);
    if (this.playingAll()) this.startFrom(index);
  }

  protected onSeekInput(event: Event): void {
    this.seek(Number((event.target as HTMLInputElement).value));
  }

  protected override onLoaded(): void {
    this.activeLine.set(-1);
    this.stage.set('listen');
  }

  protected startRolePlay(): void {
    this.stopAll();
    this.stage.set('roleplay');
  }

  protected backFromRolePlay(): void {
    this.stage.set('listen');
  }

  private startFrom(index: number): void {
    const lines = this.block()?.lines ?? [];
    if (index >= lines.length) return;

    this.sequence?.cancel();
    this.playingAll.set(true);
    let handle: { cancel(): void } | null = null;
    handle = this.audio.sequence(
      lines.map((line, i) => ({ key: this.lineKey(i), ref: line.audio })),
      {
        speed: this.speed(),
        startAt: index,
        onLine: (i) => this.activeLine.set(i),
        // Chỉ dòng chạy MỚI NHẤT mới được tắt cờ (lần chạy cũ bị huỷ cũng gọi onEnd, không được ghi đè).
        onEnd: () => {
          if (this.sequence === handle) this.playingAll.set(false);
        },
      },
    );
    this.sequence = handle;
  }

  private stopAll(): void {
    this.sequence?.cancel();
    this.sequence = null;
    this.playingAll.set(false);
  }
}
