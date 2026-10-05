import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
  OnInit,
} from '@angular/core';
import {
  LucideBookText,
  LucideCircleCheck,
  LucideCircleX,
  LucideDynamicIcon,
  LucideHeadphones,
  LucideLightbulb,
  LucideMic,
  LucidePenLine,
  type LucideIcon,
} from '@lucide/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import { FocusChrome } from '../../core/layout/focus-chrome';
import { gradeExercise } from '../../core/learning/grading';
import { ExerciseSection } from '../../core/models/learning/content.model';
import {
  Answer,
  Exercise,
  ExerciseSkill,
  GradeResult,
} from '../../core/models/learning/exercise.model';
import { cloudinaryImage } from '../../core/utils/cloudinary.util';
import { MixedText } from '../../shared/ui/learning/mixed-text';
import { Localized } from '../../core/models/learning/hsk.model';
import { Button } from '../../shared/ui/button/button';
import { ChoiceExercise } from './choice-exercise';
import { FillInExercise } from './fill-in-exercise';
import { MatchingExerciseView } from './matching-exercise';
import { OrderExercise } from './order-exercise';
import { TrueFalseExerciseView } from './true-false-exercise';

const SKILL_ICON: Record<ExerciseSkill, LucideIcon> = {
  reading: LucideBookText,
  listening: LucideHeadphones,
  writing: LucidePenLine,
  speaking: LucideMic,
  grammar: LucideLightbulb,
};

/** practice: chấm và giải thích ngay sau mỗi câu · exam: không cho biết đúng/sai, chấm cả bài khi nộp. */
export type ExerciseMode = 'practice' | 'exam';

/** Trạng thái có thể lưu/khôi phục (thi thử: tiếp tục sau khi tải lại trang). */
export interface PlayerState {
  index: number;
  answers: (Answer | null)[];
}

export interface PlayerOutcome {
  exercises: Exercise[];
  /** Câu trả lời từng câu (null = bỏ trống). */
  answers: (Answer | null)[];
  /** Kết quả chấm từng câu; câu bỏ trống tính là sai. */
  results: GradeResult[];
}

/**
 * Bộ phát bài tập: mỗi dạng bài một layout riêng, phản hồi đúng/sai + giải thích ngay (chế độ luyện tập),
 * và nút "Tiếp theo" CHỈ xuất hiện sau khi đã trả lời để tránh bấm ẩu qua bài. Tiến độ hiện ở thanh trên
 * cùng của FocusLayout qua `FocusChrome`.
 */
@Component({
  selector: 'app-exercise-player',
  imports: [
    ChoiceExercise,
    FillInExercise,
    OrderExercise,
    MatchingExerciseView,
    TrueFalseExerciseView,
    MixedText,
    LucideDynamicIcon,
    Button,
    LucideCircleCheck,
    LucideCircleX,
  ],
  templateUrl: './exercise-player.html',
})
export class ExercisePlayer implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly chrome = inject(FocusChrome);

  readonly items = input.required<Exercise[]>();
  readonly mode = input<ExerciseMode>('practice');
  /** Tên phần thi của TỪNG câu (thi thử), hiện nhỏ phía trên câu hỏi. */
  readonly sections = input<Localized[]>([]);
  /** Các phần của khối bài tập (nếu bài soạn có `sections`): hiện thẻ phần phía trên câu hỏi. */
  readonly groups = input<ExerciseSection[]>([]);
  /** Trạng thái để khôi phục (câu đang làm + câu trả lời đã có). */
  readonly initial = input<PlayerState | null>(null);
  readonly finished = output<PlayerOutcome>();
  /** Phát khi câu trả lời hoặc vị trí đổi ở chế độ thi, để nơi dùng lưu lại. */
  readonly stateChange = output<PlayerState>();

  protected readonly index = signal(0);
  private readonly answers = signal<(Answer | null)[]>([]);
  private readonly results = signal<(GradeResult | null)[]>([]);
  /** Câu trả lời đang soạn của câu hiện tại (chưa chấm). */
  protected readonly draft = signal<Answer | null>(null);

  // `read: ElementRef` là bắt buộc: `#nextBtn` nằm trên phần tử có component `Button`, nếu không có nó
  // thì viewChild trả về instance component (không có `nativeElement`).
  private readonly nextButton = viewChild('nextBtn', { read: ElementRef<HTMLButtonElement> });

  protected readonly current = computed(() => this.items()[this.index()] ?? null);
  protected readonly position = computed(() =>
    this.i18n.t('practice.position', { n: this.index() + 1, total: this.items().length }),
  );
  protected readonly savedAnswer = computed(() => this.answers()[this.index()] ?? null);
  protected readonly sectionLabel = computed(() => {
    const section = this.sections()[this.index()];
    return section ? this.i18n.loc(section) : '';
  });
  /** Phần chứa câu hiện tại + vị trí câu trong phần ("Câu 2/5") và số thứ tự phần ("Phần 3/11"). */
  protected readonly group = computed(() => {
    const id = this.current()?.id;
    const groups = this.groups();
    const group = groups.find((g) => g.itemIds.includes(id ?? ''));
    if (!group) return null;
    const members = this.items().filter((i) => group.itemIds.includes(i.id));
    return {
      section: group,
      number: groups.indexOf(group) + 1,
      total: groups.length,
      position: members.findIndex((i) => i.id === id) + 1,
      size: members.length,
    };
  });
  protected readonly skillIcon = SKILL_ICON;
  protected readonly photo = (url: string) => cloudinaryImage(url, 900);
  protected readonly zoom = (url: string) => cloudinaryImage(url, 1600);
  /** Danh sách 1 phần tử: `@for ... track id` tạo lại renderer cho mỗi câu (reset state của renderer). */
  protected readonly currentList = computed(() =>
    this.current() ? [this.current() as Exercise] : [],
  );
  protected readonly result = computed(() => this.results()[this.index()] ?? null);
  protected readonly locked = computed(() => this.mode() === 'practice' && this.result() !== null);
  protected readonly isLast = computed(() => this.index() === this.items().length - 1);
  /** Điền từ / sắp xếp / nối cặp cần bấm "Kiểm tra"; trắc nghiệm, nghe-chọn và đúng/sai chấm ngay khi chọn. */
  protected readonly needsCheck = computed(() => {
    const type = this.current()?.type;
    return type === 'fill-in' || type === 'order' || type === 'matching';
  });

  constructor() {
    effect(() => {
      const total = this.items().length;
      const done = this.index() + (this.locked() ? 1 : 0);
      this.chrome.progress.set(total === 0 ? 0 : done / total);
      // Luyện tập: số câu ở góc phải thanh trên. Thi: góc phải thuộc về ĐỒNG HỒ (MockTake ghi vào đó), nên số câu
      // hiện ngay trong bài (`position`) — hai nơi cùng ghi `chrome.trailing` sẽ đè mất nhau.
      if (this.mode() === 'practice') {
        this.chrome.trailing.set(this.i18n.t('practice.position', { n: this.index() + 1, total }));
      }
    });

    // Sau khi chấm, đưa focus tới nút "Tiếp theo" để người dùng bàn phím đi tiếp được ngay.
    effect(() => {
      if (this.locked()) {
        const button = this.nextButton();
        untracked(() => queueMicrotask(() => button?.nativeElement.focus()));
      }
    });
  }

  ngOnInit(): void {
    const items = this.items();
    const initial = this.initial();
    const answers = items.map((_, i) => initial?.answers[i] ?? null);
    this.answers.set(answers);
    this.results.set(items.map(() => null));
    const index = Math.min(Math.max(initial?.index ?? 0, 0), Math.max(items.length - 1, 0));
    this.index.set(index);
    this.draft.set(answers[index] ?? null);
  }

  /** Đáp án đúng hiển thị khi trả lời sai (đúng/sai cần dịch thành chữ, các dạng khác dùng `expected` của hàm chấm). */
  protected expectedLabel(exercise: Exercise, result: GradeResult | null): string {
    if (exercise.type === 'true-false') {
      return this.i18n.t(exercise.answer ? 'ex.tf.true' : 'ex.tf.false');
    }
    return result?.expected ?? '';
  }

  protected onAnswer(answer: Answer | null): void {
    this.draft.set(answer);
    if (this.mode() === 'exam') {
      this.store(answer);
    } else if (answer && !this.needsCheck()) {
      this.check(); // trắc nghiệm / nghe-chọn: chấm ngay khi chọn
    }
  }

  protected check(): void {
    const exercise = this.current();
    const answer = this.draft();
    if (!exercise || !answer || this.locked()) return;
    this.store(answer);
    this.results.update((list) =>
      list.map((r, i) => (i === this.index() ? gradeExercise(exercise, answer) : r)),
    );
  }

  /** Trạng thái từng câu cho thanh điều hướng (chỉ luyện tập): đúng / sai / chưa làm. */
  protected readonly navItems = computed(() =>
    this.items().map((_, i) => {
      const r = this.results()[i];
      return {
        number: i + 1,
        status: r ? (r.correct ? 'correct' : 'wrong') : 'todo',
        current: i === this.index(),
      } as const;
    }),
  );

  protected goTo(i: number): void {
    if (i === this.index() || i < 0 || i >= this.items().length) return;
    this.index.set(i);
    this.draft.set(this.answers()[i] ?? null);
  }

  protected next(): void {
    if (this.isLast()) {
      this.finish();
      return;
    }
    this.index.update((i) => i + 1);
    this.draft.set(this.answers()[this.index()] ?? null);
    this.emitState();
  }

  private store(answer: Answer | null): void {
    this.answers.update((list) => list.map((a, i) => (i === this.index() ? answer : a)));
    this.emitState();
  }

  private emitState(): void {
    if (this.mode() === 'exam')
      this.stateChange.emit({ index: this.index(), answers: this.answers() });
  }

  private finish(): void {
    const exercises = this.items();
    const answers = this.answers();
    const results = exercises.map(
      (exercise, i) =>
        this.results()[i] ??
        (answers[i]
          ? gradeExercise(exercise, answers[i] as Answer)
          : { correct: false, expected: '' }),
    );
    this.finished.emit({ exercises, answers, results });
  }
}
