import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AudioTrack } from '../../../core/models/learning/content.model';
import { AudioButton } from './audio-button';

/**
 * Danh sách bản ghi âm NGUYÊN ĐOẠN của bài (bài khoá / bản ghi khác) lấy từ `lesson.media.audioTracks`. Mỗi dòng một
 * nút phát; phát được cả khi ngoại tuyến nếu bài đã tải (nguồn qua `AUDIO_SOURCE_RESOLVER`).
 */
@Component({
  selector: 'app-track-list',
  imports: [AudioButton],
  template: `
    @if (items().length > 0) {
      <section class="space-y-2" [attr.aria-label]="title()">
        <h3 class="text-sm font-medium text-fg-muted">{{ title() }}</h3>
        <ul class="space-y-2">
          @for (track of items(); track track.url) {
            <li class="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2">
              <app-audio-button
                [ref]="{ url: track.url }"
                [audioKey]="'track:' + track.url"
                [subject]="label(track)"
              />
              <span class="text-fg">{{ label(track) }}</span>
            </li>
          }
        </ul>
      </section>
    }
  `,
  host: { class: 'block' },
})
export class TrackList {
  private readonly i18n = inject(I18nService);

  readonly tracks = input.required<readonly AudioTrack[]>();
  readonly group = input.required<AudioTrack['group']>();
  readonly title = input.required<string>();

  protected readonly items = computed(() =>
    this.tracks()
      .filter((t) => t.group === this.group())
      .sort((a, b) => a.index - b.index),
  );

  protected label(track: AudioTrack): string {
    return this.i18n.t(
      track.group === 'dialogue' ? 'lesson.audio.dialogueN' : 'lesson.audio.otherN',
      {
        n: track.index,
      },
    );
  }
}
