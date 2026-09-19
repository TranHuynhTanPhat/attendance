import {
  CdkDrag,
  CdkDragDrop,
  CdkDropList,
  CdkDropListGroup,
  moveItemInArray,
  transferArrayItem,
} from '@angular/cdk/drag-drop';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { LucideRotateCcw } from '@lucide/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import {
  Answer,
  GradeResult,
  SentenceOrderExercise,
} from '../../core/models/learning/exercise.model';
import { HanziText } from '../../shared/ui/learning/hanzi-text';

interface Token {
  /** Id riêng vì một câu có thể có hai từ giống hệt nhau. */
  id: number;
  text: string;
}

/**
 * Sắp xếp câu. Chạm/bấm một từ để đặt vào câu (hoặc trả lại) là cách CHUẨN — dùng được bằng chuột, chạm
 * và bàn phím. Kéo-thả (CDK) là phần nâng cao để đổi thứ tự trực tiếp; trên màn cảm ứng có độ trễ khi giữ
 * để không tranh với thao tác cuộn trang. Vùng thả có khung viền đứt.
 */
@Component({
  selector: 'app-order-exercise',
  imports: [CdkDropListGroup, CdkDropList, CdkDrag, HanziText, LucideRotateCcw],
  template: `
    <p class="text-sm text-fg-muted">{{ i18n.t('ex.order.prompt') }}</p>

    <div cdkDropListGroup class="mt-3 space-y-4">
      <!-- Vùng thả: câu đang ghép -->
      <div
        cdkDropList
        cdkDropListOrientation="mixed"
        [cdkDropListData]="placed()"
        [cdkDropListDisabled]="locked()"
        (cdkDropListDropped)="drop($event)"
        class="flex min-h-20 flex-wrap items-center gap-2 rounded-xl border-2 border-dashed p-3 transition-colors"
        [class]="zoneClass()"
        [attr.aria-label]="i18n.t('ex.order.dropzone')"
      >
        @if (placed().length === 0) {
          <span class="px-1 text-sm text-fg-subtle">{{ i18n.t('ex.order.dropzone') }}</span>
        }
        @for (token of placed(); track token.id) {
          <button
            type="button"
            cdkDrag
            [cdkDragStartDelay]="dragDelay"
            [cdkDragDisabled]="locked()"
            [disabled]="locked()"
            (click)="unplace(token)"
            class="rounded-lg border border-line-strong bg-surface px-3 py-2 text-fg shadow-sm transition-colors hover:border-brand"
            [attr.aria-label]="token.text + ', ' + i18n.t('ex.order.remove')"
          >
            <app-hanzi [text]="token.text" size="lg" />
          </button>
        }
      </div>

      <!-- Ngân hàng từ -->
      <div
        cdkDropList
        cdkDropListOrientation="mixed"
        [cdkDropListData]="bank()"
        [cdkDropListDisabled]="locked()"
        (cdkDropListDropped)="drop($event)"
        class="flex min-h-14 flex-wrap items-center gap-2"
      >
        @for (token of bank(); track token.id) {
          <button
            type="button"
            cdkDrag
            [cdkDragStartDelay]="dragDelay"
            [cdkDragDisabled]="locked()"
            [disabled]="locked()"
            (click)="place(token)"
            class="rounded-lg border border-line bg-surface-muted px-3 py-2 text-fg transition-colors hover:border-brand"
            [attr.aria-label]="token.text + ', ' + i18n.t('ex.order.add')"
          >
            <app-hanzi [text]="token.text" size="lg" />
          </button>
        }
      </div>
    </div>

    @if (!locked() && placed().length > 0) {
      <button
        type="button"
        (click)="reset()"
        class="mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-fg-muted transition-colors hover:bg-surface-muted"
      >
        <svg lucideRotateCcw [size]="14"></svg>
        {{ i18n.t('ex.order.reset') }}
      </button>
    }
  `,
  host: { class: 'block' },
})
export class OrderExercise implements OnInit {
  protected readonly i18n = inject(I18nService);

  readonly exercise = input.required<SentenceOrderExercise>();
  readonly locked = input(false);
  readonly result = input<GradeResult | null>(null);
  /** Câu trả lời đã có (khôi phục khi tiếp tục bài thi). */
  readonly initial = input<Answer | null>(null);
  readonly answerChange = output<Answer | null>();

  protected readonly bank = signal<Token[]>([]);
  protected readonly placed = signal<Token[]>([]);
  protected readonly dragDelay = { touch: 150, mouse: 0 };

  protected readonly zoneClass = computed(() => {
    const res = this.result();
    if (!res) return 'border-line-strong bg-surface';
    return res.correct ? 'border-ok bg-ok-soft' : 'border-danger bg-danger-soft';
  });

  ngOnInit(): void {
    this.reset();
    const saved = this.initial();
    if (saved?.k !== 'order') return;
    // Khôi phục thứ tự đã ghép: lần lượt lấy từ ngân hàng theo nội dung (có thể có từ trùng nhau).
    for (const text of saved.tokens) {
      const token = this.bank().find((t) => t.text === text);
      if (token) this.place(token);
    }
  }

  protected reset(): void {
    this.bank.set(this.exercise().tokens.map((text, id) => ({ id, text })));
    this.placed.set([]);
    this.emit();
  }

  protected place(token: Token): void {
    if (this.locked()) return;
    this.bank.update((list) => list.filter((t) => t.id !== token.id));
    this.placed.update((list) => [...list, token]);
    this.emit();
  }

  protected unplace(token: Token): void {
    if (this.locked()) return;
    this.placed.update((list) => list.filter((t) => t.id !== token.id));
    this.bank.update((list) => [...list, token]);
    this.emit();
  }

  protected drop(event: CdkDragDrop<Token[]>): void {
    if (this.locked()) return;
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        event.currentIndex,
      );
    }
    // CDK sửa mảng tại chỗ → phát signal mới để giao diện cập nhật.
    this.bank.set([...this.bank()]);
    this.placed.set([...this.placed()]);
    this.emit();
  }

  /** Chỉ coi là có câu trả lời khi đã đặt hết các từ. */
  private emit(): void {
    this.answerChange.emit(
      this.bank().length === 0 ? { k: 'order', tokens: this.placed().map((t) => t.text) } : null,
    );
  }
}
