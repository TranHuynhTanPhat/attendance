import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  LucideChevronRight,
  LucideCircleAlert,
  LucideCircleCheck,
  LucideCircleX,
  LucideMinus,
  LucidePlay,
  LucideRotateCcw,
  LucideSquare,
} from '@lucide/angular';
import { map, switchMap } from 'rxjs';
import { AudioService } from '../../core/audio/audio.service';
import { ContentService } from '../../core/content/content.service';
import { I18nKey } from '../../core/i18n/dict.vi';
import { I18nService } from '../../core/i18n/i18n.service';
import { FocusChrome } from '../../core/layout/focus-chrome';
import { ProgressStore } from '../../core/learning/progress.store';
import { Lesson, Word } from '../../core/models/learning/content.model';
import { RecorderService, RecorderState } from '../../core/speech/recorder.service';
import {
  Analysis,
  ScoredTone,
  SyllableResult,
  analyzeUtterance,
  applySandhi,
  wholeContour,
} from '../../core/speech/tone.util';
import { envelope, trimSilence } from '../../core/speech/waveform.util';
import { Tone, syllablesOf, toneOf } from '../../core/utils/pinyin.util';
import { Button } from '../../shared/ui/button/button';
import { Card } from '../../shared/ui/card/card';
import { AudioButton } from '../../shared/ui/learning/audio-button';
import { HanziText } from '../../shared/ui/learning/hanzi-text';
import { TonePinyin } from '../../shared/ui/learning/tone-pinyin';
import { ProgressBar, ProgressTone } from '../../shared/ui/progress-bar/progress-bar';
import { StateBlock } from '../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../learn/shared/lesson-screen';
import { CalibrationPanel } from './calibration-panel';
import { RecordButton } from './record-button';
import { ToneContourChart } from './tone-contour-chart';
import { TONE_REFERENCE } from './tone-reference';
import { ToneReferenceCardView } from './tone-reference-card';
import { WaveCompare } from './wave-compare';

/** v1 chỉ chấm từ 1–2 âm tiết: tách âm tiết bằng đoạn hữu thanh kém tin cậy hơn nhiều với cụm dài. */
const MAX_SYLLABLES = 2;
const MAX_RECORD_MS = 6000;
const WAVE_BUCKETS = 32;

/** `tones`: ôn nhanh 4 thanh điệu (dữ liệu chung, không phụ thuộc bài) trước khi vào `practice` — luyện
 * nói với từ vựng thật của bài (giữ nguyên toàn bộ luồng chấm điểm cũ). */
type Stage = 'tones' | 'practice';

type Verdict = 'good' | 'close' | 'wrong' | 'neutral';

interface SyllableCard {
  text: string;
  verdict: Verdict;
  verdictLabel: string;
  targetLabel: string;
  score: number | null;
  shape: number[] | null;
  ideal: number[] | null;
  alt: string;
}

type View =
  | {
      kind: 'ok';
      overall: number | null;
      overallLabel: string;
      overallTone: ProgressTone;
      sandhi: boolean;
      cards: SyllableCard[];
    }
  | { kind: 'fail'; message: string; whole: number[] | null };

const TONE_LABEL: Record<Tone, I18nKey> = {
  1: 'pron.tone.1',
  2: 'pron.tone.2',
  3: 'pron.tone.3',
  4: 'pron.tone.4',
  5: 'pron.tone.5',
};
const FAIL_MESSAGE: Record<Extract<Analysis, { ok: false }>['reason'], I18nKey> = {
  'no-voice': 'pron.err.noVoice',
  'cannot-split': 'pron.err.cannotSplit',
  'too-short': 'pron.err.tooShort',
};
const MIC_MESSAGE: Partial<Record<RecorderState, I18nKey>> = {
  denied: 'pron.mic.denied',
  'no-device': 'pron.mic.noDevice',
  insecure: 'pron.mic.insecure',
  unsupported: 'pron.mic.unsupported',
  error: 'pron.mic.error',
};
// Bảng tra tĩnh cho Tailwind. Kết luận luôn có biểu tượng + chữ, màu chỉ là tín hiệu phụ.
const VERDICT_CLASS: Record<Verdict, string> = {
  good: 'text-ok',
  close: 'text-warn',
  wrong: 'text-danger',
  neutral: 'text-fg-muted',
};

/**
 * Luyện phát âm từng từ (1–2 âm tiết) của bài: nghe mẫu → ghi âm → xem đường cao độ của mình so với đường chuẩn
 * của từng thanh. Chấm bằng phân tích cao độ ngay trên trình duyệt, chỉ mang tính THAM KHẢO (nhãn luôn hiện).
 * `RecorderService` cấp riêng cho màn này để micro được nhả ngay khi rời màn.
 */
@Component({
  selector: 'app-pronounce-screen',
  imports: [
    StateBlock,
    Button,
    Card,
    HanziText,
    TonePinyin,
    AudioButton,
    ProgressBar,
    RecordButton,
    ToneContourChart,
    ToneReferenceCardView,
    WaveCompare,
    CalibrationPanel,
    LucideChevronRight,
    LucideCircleAlert,
    LucideCircleCheck,
    LucideCircleX,
    LucideMinus,
    LucidePlay,
    LucideRotateCcw,
    LucideSquare,
  ],
  providers: [RecorderService],
  templateUrl: './pronounce-screen.html',
})
export class PronounceScreen {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressStore);
  private readonly chrome = inject(FocusChrome);
  private readonly router = inject(Router);
  private readonly audio = inject(AudioService);
  protected readonly i18n = inject(I18nService);
  protected readonly recorder = inject(RecorderService);
  private readonly route = inject(ActivatedRoute);
  protected readonly lessonId = this.route.snapshot.paramMap.get('lessonId') ?? '';
  /** `?debug=1`: hiện bảng hiệu chỉnh cho người soạn (số liệu thô + tải tệp thu). Người học bình thường không thấy. */
  protected readonly calibration = this.route.snapshot.queryParamMap.get('debug') === '1';

  protected readonly verdictClass = VERDICT_CLASS;
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly words = signal<Word[]>([]);

  // --- Thanh điệu: ôn nhanh trước khi vào luyện nói (bỏ qua được) ---
  protected readonly toneReference = TONE_REFERENCE;
  protected readonly stage = signal<Stage>('tones');
  protected readonly toneIndex = signal(0);
  protected readonly currentTone = computed(() => this.toneReference[this.toneIndex()] ?? null);
  protected readonly isLastTone = computed(() => this.toneIndex() >= this.toneReference.length - 1);

  protected readonly index = signal(0);
  protected readonly playing = signal(false);
  /** Id các từ đã được chấm ít nhất một lần (để biết có nên đánh dấu hoàn thành). */
  private readonly scoredWords = signal<ReadonlySet<string>>(new Set());
  /** Đường bao sóng âm của bản mẫu; null khi từ không có file audio thật (chỉ TTS) hoặc chưa tải xong. */
  private readonly referenceEnvelope = signal<number[] | null>(null);
  private playback: HTMLAudioElement | null = null;

  protected readonly word = computed(() => this.words()[this.index()] ?? null);
  protected readonly isLast = computed(() => this.index() >= this.words().length - 1);
  protected readonly micBlocked = computed(() =>
    ['insecure', 'unsupported'].includes(this.recorder.state()),
  );
  protected readonly micMessage = computed(() => {
    const key = MIC_MESSAGE[this.recorder.state()];
    return key ? this.i18n.t(key) : null;
  });

  protected readonly statusText = computed(() => {
    switch (this.recorder.state()) {
      case 'requesting':
        return this.i18n.t('pron.requesting');
      case 'recording':
        return this.i18n.t('pron.status.recording');
      default:
        return this.recorder.recording() ? '' : this.i18n.t('pron.status.idle');
    }
  });
  protected readonly elapsed = computed(() =>
    this.i18n.t('pron.seconds', { n: (this.recorder.elapsedMs() / 1000).toFixed(1) }),
  );

  protected readonly targets = computed(() => {
    const word = this.word();
    if (!word) return [];
    return applySandhi(syllablesOf(word.pinyin).map((text) => ({ text, tone: toneOf(text) })));
  });
  protected readonly analysis = computed<Analysis | null>(() => {
    const recording = this.recorder.recording();
    const targets = this.targets();
    return recording && targets.length > 0 ? analyzeUtterance(recording.frames, targets) : null;
  });

  protected readonly view = computed<View | null>(() => {
    const analysis = this.analysis();
    if (!analysis) return null;
    if (!analysis.ok) {
      const recording = this.recorder.recording();
      return {
        kind: 'fail',
        message: this.i18n.t(FAIL_MESSAGE[analysis.reason]),
        whole: recording && analysis.reason !== 'no-voice' ? wholeContour(recording.frames) : null,
      };
    }
    const overall = analysis.overall;
    return {
      kind: 'ok',
      overall,
      overallLabel:
        overall === null
          ? this.i18n.t('pron.overall.none')
          : this.i18n.t(
              overall >= 80
                ? 'pron.overall.good'
                : overall >= 60
                  ? 'pron.overall.ok'
                  : 'pron.overall.practice',
            ),
      overallTone:
        overall !== null && overall >= 80
          ? 'ok'
          : overall !== null && overall >= 60
            ? 'brand'
            : 'warn',
      sandhi: analysis.syllables.some((s) => s.target.citation !== s.target.actual),
      cards: analysis.syllables.map((s) => this.cardOf(s)),
    };
  });

  /** Sóng âm của bạn (đã cắt im lặng, cùng số khúc với bản mẫu) — chỉ dùng khi có bản mẫu thật để so. */
  protected readonly waveCompare = computed(() => {
    const model = this.referenceEnvelope();
    const recording = this.recorder.recording();
    if (!model || !recording) return null;
    const you = envelope(trimSilence(recording.frames.map((f) => f.rms)), WAVE_BUCKETS);
    return { model, you };
  });

  constructor() {
    this.chrome.configure({ closeTo: `/learn/${this.lessonId}` });
    inject(DestroyRef).onDestroy(() => this.stopPlayback());

    effect(() => {
      if (this.stage() === 'tones') {
        const toneTotal = this.toneReference.length;
        this.chrome.progress.set((this.toneIndex() + 1) / toneTotal);
        this.chrome.trailing.set(
          this.i18n.t('pron.toneOf', { n: this.toneIndex() + 1, total: toneTotal }),
        );
        return;
      }
      const total = this.words().length;
      const hasResult = this.view() !== null;
      this.chrome.progress.set(total === 0 ? 0 : (this.index() + (hasResult ? 1 : 0)) / total);
      this.chrome.trailing.set(
        total === 0 ? '' : this.i18n.t('pron.wordOf', { n: this.index() + 1, total }),
      );
    });
    effect(() => {
      const word = this.word();
      if (word && this.analysis()?.ok) this.scoredWords.update((set) => new Set(set).add(word.id));
    });
    effect((onCleanup) => {
      const url = this.word()?.audio?.url;
      this.referenceEnvelope.set(null);
      if (!url) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void this.loadReference(url, controller.signal);
    });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.content
      .lesson(this.lessonId)
      .pipe(
        switchMap((lesson: Lesson) => {
          this.chrome.configure({
            title: `${this.i18n.loc(lesson.title)} · ${this.i18n.t('pron.title')}`,
          });
          const vocab = lesson.blocks.find((b) => b.type === 'vocabulary');
          return this.content.words(vocab?.type === 'vocabulary' ? vocab.wordIds : []);
        }),
        map((words) => words.filter((w) => syllablesOf(w.pinyin).length <= MAX_SYLLABLES)),
      )
      .subscribe({
        next: (words) => {
          this.words.set(words);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(contentErrorMessage(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  protected nextTone(): void {
    if (!this.isLastTone()) {
      this.toneIndex.update((i) => i + 1);
      return;
    }
    this.audio.stop();
    this.stage.set('practice');
  }

  protected skipTones(): void {
    this.audio.stop();
    this.stage.set('practice');
  }

  protected async toggleRecord(): Promise<void> {
    if (this.recorder.state() === 'recording') return this.recorder.stop();
    // Đang phát mẫu/bản ghi mà bật micro thì micro thu luôn cả tiếng loa.
    this.stopPlayback();
    this.audio.stop();
    await this.recorder.start(MAX_RECORD_MS);
  }

  protected retry(): void {
    this.stopPlayback();
    this.recorder.discard();
  }

  protected togglePlayback(): void {
    if (this.playing()) return this.stopPlayback();
    const url = this.recorder.recording()?.playbackUrl;
    if (!url) return;
    this.audio.stop();
    const element = new Audio(url);
    this.playback = element;
    element.addEventListener('ended', () => this.playing.set(false));
    element.addEventListener('error', () => this.playing.set(false));
    this.playing.set(true);
    element.play().catch(() => this.playing.set(false));
  }

  protected next(): void {
    this.stopPlayback();
    this.recorder.discard();
    if (!this.isLast()) {
      this.index.update((i) => i + 1);
      return;
    }
    // Chỉ tính hoàn thành khi thật sự đã được chấm ít nhất một từ (bỏ qua hết thì không).
    if (this.scoredWords().size > 0) this.progress.markPronounced(this.lessonId);
    void this.router.navigate(['/learn', this.lessonId]);
  }

  private stopPlayback(): void {
    this.playback?.pause();
    this.playback = null;
    this.playing.set(false);
  }

  private cardOf(result: SyllableResult): SyllableCard {
    const { target, score, skipped } = result;
    const targetLabel = this.i18n.t(
      target.citation === target.actual ? 'pron.target' : 'pron.target.sandhi',
      {
        tone: this.i18n.t(TONE_LABEL[target.actual]),
      },
    );
    if (skipped || !score) {
      return {
        text: target.text,
        verdict: 'neutral',
        verdictLabel: this.i18n.t('pron.verdict.neutral'),
        targetLabel,
        score: null,
        shape: null,
        ideal: null,
        alt: '',
      };
    }
    const right = score.detected === (target.actual as ScoredTone);
    const heard = this.i18n.t(TONE_LABEL[score.detected]);
    const verdict: Verdict = !right ? 'wrong' : score.score >= 80 ? 'good' : 'close';
    return {
      text: target.text,
      verdict,
      verdictLabel: !right
        ? this.i18n.t('pron.verdict.wrong', { tone: heard })
        : this.i18n.t(verdict === 'good' ? 'pron.verdict.good' : 'pron.verdict.close'),
      targetLabel,
      score: score.score,
      shape: score.shape,
      ideal: score.ideal,
      alt: this.i18n.t('pron.chart.alt', {
        syllable: target.text,
        heard,
        target: this.i18n.t(TONE_LABEL[target.actual]),
      }),
    };
  }

  /** Tải + giải mã bản mẫu để lấy đường bao. Lỗi thì bỏ qua: phần so sóng âm chỉ là phụ. */
  private async loadReference(url: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) return;
      const data = await response.arrayBuffer();
      const Context =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context || signal.aborted) return;
      const context = new Context();
      try {
        const decoded = await context.decodeAudioData(data);
        if (signal.aborted) return;
        this.referenceEnvelope.set(envelope(trimSilence(decoded.getChannelData(0)), WAVE_BUCKETS));
      } finally {
        void context.close().catch(() => undefined);
      }
    } catch {
      /* không có bản mẫu để so: bỏ qua */
    }
  }
}
