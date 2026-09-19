import { Component, computed, input } from '@angular/core';

export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

const PADDING: Record<CardPadding, string> = {
  none: '',
  sm: ' p-3',
  md: ' p-4 sm:p-5',
  lg: ' p-5 sm:p-6',
};

/** Khung thẻ chuẩn: `rounded-xl border border-line bg-surface`. */
@Component({
  selector: 'app-card',
  template: '<ng-content />',
  host: { '[class]': 'classes()' },
})
export class Card {
  readonly padding = input<CardPadding>('md');

  protected readonly classes = computed(
    () => `block rounded-xl border border-line bg-surface${PADDING[this.padding()]}`,
  );
}
