import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { LessonAudio } from '../../../core/models/learning/content.model';
import { AudioButton } from './audio-button';
import { MixedText } from './mixed-text';
import { TonePinyin } from './tone-pinyin';

/**
 * Danh sách bản ghi âm gắn với bài (`lesson.media.audio[]`) thuộc MỘT loại (ngữ âm / câu dùng trong lớp / khác).
 * Mỗi bản ghi một dòng riêng với nút phát riêng: chữ Hán của mục (tiêu đề gốc trong sách) cỡ lớn làm dòng chính, bản dịch
 * (`title`) làm chú thích; không có chữ Hán thì `title` là dòng chính. Mục chưa có URL bị ẩn. Phát được cả khi
 * ngoại tuyến nếu bài đã tải (nguồn qua `AUDIO_SOURCE_RESOLVER`).
 */
@Component({
  selector: 'app-track-list',
  imports: [AudioButton, MixedText, TonePinyin],
  template: `
    @if (items().length > 0) {
      <section class="space-y-2" [attr.aria-label]="title()">
        <h3 class="text-sm font-medium text-fg-muted">{{ title() }}</h3>
        <ul class="space-y-3">
          @for (item of items(); track item.url) {
            <li class="flex items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-3">
              <app-audio-button
                [ref]="{ url: item.url ?? '' }"
                [audioKey]="'audio:' + item.url"
                [subject]="i18n.loc(item.title)"
              />
              <!-- Mỗi bản ghi một dòng riêng: chữ chính to, dễ đọc khi vừa nghe vừa đọc theo; bản dịch làm chú thích -->
              <div class="min-w-0 flex-1">
                @if (item.hanzi) {
                  <p class="text-xl font-medium leading-snug text-fg">
                    <app-mixed-text [text]="item.hanzi" size="md" />
                  </p>
                  @if (item.pinyin) {
                    <p class="text-base"><app-tone-pinyin [pinyin]="item.pinyin" /></p>
                  }
                  <p class="mt-0.5 text-sm text-fg-muted">{{ i18n.loc(item.title) }}</p>
                } @else {
                  <p class="text-lg font-medium leading-snug text-fg">{{ i18n.loc(item.title) }}</p>
                }
              </div>
            </li>
          }
        </ul>
      </section>
    }
  `,
  host: { class: 'block' },
})
export class TrackList {
  protected readonly i18n = inject(I18nService);

  readonly audio = input.required<readonly LessonAudio[]>();
  readonly kind = input.required<LessonAudio['kind']>();
  readonly title = input.required<string>();

  protected readonly items = computed(() =>
    this.audio().filter((a) => a.kind === this.kind() && !!a.url),
  );
}
