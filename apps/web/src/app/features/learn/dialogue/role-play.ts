import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LucideChevronRight, LucideRotateCcw, LucideX } from '@lucide/angular';
import { AudioService } from '../../../core/audio/audio.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { RecorderService } from '../../../core/speech/recorder.service';
import { Analysis, analyzeUtterance, applySandhi } from '../../../core/speech/tone.util';
import { syllablesOf, toneOf } from '../../../core/utils/pinyin.util';
import { DialogueLine, DialogueSpeaker } from '../../../core/models/learning/content.model';
import { Button } from '../../../shared/ui/button/button';
import { Card } from '../../../shared/ui/card/card';
import { AudioButton } from '../../../shared/ui/learning/audio-button';
import { HanziText } from '../../../shared/ui/learning/hanzi-text';
import { TonePinyin } from '../../../shared/ui/learning/tone-pinyin';
import { ProgressBar, ProgressTone } from '../../../shared/ui/progress-bar/progress-bar';
import { RecordButton } from '../../pronunciation/record-button';

const MAX_RECORD_MS = 8000;

type Stage = 'pick' | 'lines' | 'done';

/**
 * Luyện hội thoại theo vai (sau Nghe & Đọc): chọn một vai, rồi đi từng câu — câu của người kia tự phát,
 * câu của bạn có nút ghi âm. Chấm bằng CHÍNH pipeline phân tích cao độ của màn Luyện phát âm
 * (`analyzeUtterance`/`applySandhi`) nên chỉ đáng tin với câu ngắn (giống hạn chế đã ghi ở đó) — câu dài
 * hoặc phân tích thất bại thì chỉ còn ghi âm + nghe lại, KHÔNG bịa điểm số. Không chặn hoàn thành bài:
 * đây là hoạt động thêm, giống Luyện phát âm.
 */
@Component({
  selector: 'app-role-play',
  imports: [
    Button,
    Card,
    HanziText,
    TonePinyin,
    AudioButton,
    RecordButton,
    ProgressBar,
    LucideChevronRight,
    LucideRotateCcw,
    LucideX,
  ],
  providers: [RecorderService],
  templateUrl: './role-play.html',
})
export class RolePlay {
  protected readonly i18n = inject(I18nService);
  protected readonly recorder = inject(RecorderService);
  private readonly audio = inject(AudioService);

  readonly lines = input.required<readonly DialogueLine[]>();
  readonly speakers = input.required<readonly DialogueSpeaker[]>();
  readonly back = output<void>();

  protected readonly stage = signal<Stage>('pick');
  protected readonly role = signal<string | null>(null);
  protected readonly lineIndex = signal(0);

  protected readonly speakerMap = computed(() => new Map(this.speakers().map((s) => [s.id, s])));
  protected readonly currentLine = computed(() => this.lines()[this.lineIndex()] ?? null);
  protected readonly currentSpeaker = computed(() => {
    const line = this.currentLine();
    return line ? (this.speakerMap().get(line.speakerId) ?? null) : null;
  });
  protected readonly isYourLine = computed(() => {
    const line = this.currentLine();
    return !!line && line.speakerId === this.role();
  });
  protected readonly isLastLine = computed(() => this.lineIndex() >= this.lines().length - 1);
  protected readonly progressPercent = computed(() =>
    this.lines().length === 0
      ? 0
      : Math.round(((this.lineIndex() + 1) / this.lines().length) * 100),
  );

  // --- Chấm câu của bạn: dùng lại nguyên pipeline của màn Luyện phát âm ---
  protected readonly targets = computed(() => {
    const line = this.currentLine();
    if (!line || !this.isYourLine()) return [];
    return applySandhi(syllablesOf(line.pinyin).map((text) => ({ text, tone: toneOf(text) })));
  });
  protected readonly analysis = computed<Analysis | null>(() => {
    const recording = this.recorder.recording();
    const targets = this.targets();
    return recording && targets.length > 0 ? analyzeUtterance(recording.frames, targets) : null;
  });
  protected readonly overall = computed(() => {
    const a = this.analysis();
    return a?.ok ? a.overall : null;
  });
  protected readonly overallTone = computed<ProgressTone>(() => {
    const o = this.overall();
    return o !== null && o >= 80 ? 'ok' : o !== null && o >= 60 ? 'brand' : 'warn';
  });
  /** Phân tích chạy nhưng KHÔNG tách được âm tiết đáng tin (câu dài) — chỉ còn nghe lại, không có điểm. */
  protected readonly analysisUnreliable = computed(() => {
    const a = this.analysis();
    return a !== null && !a.ok;
  });
  protected readonly micBlocked = computed(() =>
    ['insecure', 'unsupported'].includes(this.recorder.state()),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.audio.stop());
    // Câu của người kia: tự phát khi vừa hiện ra (không lặp lại khi component re-render vì phụ thuộc lineIndex/stage).
    effect(() => {
      const line = this.currentLine();
      if (this.stage() !== 'lines' || !line || line.speakerId === this.role()) return;
      void this.audio.play(this.lineKey(this.lineIndex()), line.audio);
    });
  }

  protected lineKey(i: number): string {
    return `roleplay:${i}`;
  }

  protected pickRole(id: string): void {
    this.role.set(id);
    this.lineIndex.set(0);
    this.stage.set('lines');
  }

  protected async toggleRecord(): Promise<void> {
    if (this.recorder.state() === 'recording') return this.recorder.stop();
    this.audio.stop();
    await this.recorder.start(MAX_RECORD_MS);
  }

  protected retryLine(): void {
    this.recorder.discard();
  }

  protected nextLine(): void {
    this.recorder.discard();
    this.audio.stop();
    if (this.isLastLine()) {
      this.stage.set('done');
      return;
    }
    this.lineIndex.update((i) => i + 1);
  }

  protected restart(): void {
    this.recorder.discard();
    this.audio.stop();
    this.role.set(null);
    this.lineIndex.set(0);
    this.stage.set('pick');
  }

  protected exit(): void {
    this.recorder.discard();
    this.audio.stop();
    this.back.emit();
  }
}
