import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { I18nKey } from '../../../core/i18n/dict.vi';
import { GrammarRole, PatternPart } from '../../../core/models/learning/content.model';

// Bảng tra tĩnh cho Tailwind. Mỗi vai trò một màu nhất quán xuyên suốt web (tokens.css).
const BLOCK: Record<GrammarRole, string> = {
  subject: 'border-role-subject bg-role-subject-soft',
  verb: 'border-role-verb bg-role-verb-soft',
  object: 'border-role-object bg-role-object-soft',
  adverb: 'border-role-adverb bg-role-adverb-soft',
  particle: 'border-role-particle bg-role-particle-soft',
  time: 'border-role-time bg-role-time-soft',
  place: 'border-role-place bg-role-place-soft',
  measure: 'border-role-measure bg-role-measure-soft',
  adjective: 'border-role-adjective bg-role-adjective-soft',
  classifier: 'border-role-classifier bg-role-classifier-soft',
};
const LABEL: Record<GrammarRole, string> = {
  subject: 'text-role-subject',
  verb: 'text-role-verb',
  object: 'text-role-object',
  adverb: 'text-role-adverb',
  particle: 'text-role-particle',
  time: 'text-role-time',
  place: 'text-role-place',
  measure: 'text-role-measure',
  adjective: 'text-role-adjective',
  classifier: 'text-role-classifier',
};
const NAME_KEY: Record<GrammarRole, I18nKey> = {
  subject: 'grammar.role.subject',
  verb: 'grammar.role.verb',
  object: 'grammar.role.object',
  adverb: 'grammar.role.adverb',
  particle: 'grammar.role.particle',
  time: 'grammar.role.time',
  place: 'grammar.role.place',
  measure: 'grammar.role.measure',
  adjective: 'grammar.role.adjective',
  classifier: 'grammar.role.classifier',
};

/** Một thành phần trong công thức câu: khối màu theo vai trò + NHÃN CHỮ vai trò (không chỉ dựa màu). */
@Component({
  selector: 'app-role-chip',
  template: `
    <span
      class="hanzi-lg block rounded-lg border-b-4 px-4 py-1.5 text-center text-fg"
      lang="zh-Hans"
      [class]="block()"
    >
      {{ part().text }}
    </span>
    <span class="mt-1.5 text-xs font-semibold" [class]="label()">{{ roleName() }}</span>
    @if (glossText()) {
      <span class="text-[11px] text-fg-muted">{{ glossText() }}</span>
    }
  `,
  host: { class: 'inline-flex flex-col items-center text-center' },
})
export class RoleChip {
  private readonly i18n = inject(I18nService);

  readonly part = input.required<PatternPart>();

  protected readonly block = computed(() => BLOCK[this.part().role]);
  protected readonly label = computed(() => LABEL[this.part().role]);
  protected readonly roleName = computed(() => this.i18n.t(NAME_KEY[this.part().role]));
  protected readonly glossText = computed(() => this.i18n.loc(this.part().gloss));
}
