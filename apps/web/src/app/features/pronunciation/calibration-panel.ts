import { Component, computed, input, signal } from '@angular/core';
import { LucideDownload } from '@lucide/angular';
import { Analysis, Frame, SyllableTarget } from '../../core/speech/tone.util';
import { Button } from '../../shared/ui/button/button';
import { Card } from '../../shared/ui/card/card';
import {
  CalibrationIntent,
  buildCalibrationRecord,
  calibrationFileName,
  voicedRatio,
} from './calibration';

const fixed = (n: number | null | undefined, digits = 1) =>
  n === null || n === undefined ? '—' : n.toFixed(digits);

/**
 * Bảng hiệu chỉnh cho người soạn (chỉ hiện khi mở màn phát âm với `?debug=1`): số liệu thô của lần thu vừa rồi và nút
 * tải tệp JSON (cao độ + năng lượng, KHÔNG có âm thanh) để chạy `bun run tone:calibrate` chỉnh ngưỡng chấm trên nhiều giọng.
 */
@Component({
  selector: 'app-calibration-panel',
  imports: [Button, Card, LucideDownload],
  template: `
    <app-card class="space-y-3 border-dashed">
      <div>
        <h3 class="text-sm font-semibold text-fg">Hiệu chỉnh chấm thanh điệu</h3>
        <p class="mt-1 text-xs text-fg-muted">
          Chế độ dành cho người soạn. Tệp tải về chỉ chứa cao độ và năng lượng theo thời gian (không
          có âm thanh) và không được gửi đi đâu.
        </p>
      </div>

      <dl class="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
        <div>
          <dt class="text-fg-muted">Thời lượng</dt>
          <dd class="text-fg">{{ durationMs() }} ms</dd>
        </div>
        <div>
          <dt class="text-fg-muted">Số khung</dt>
          <dd class="text-fg">{{ frames().length }}</dd>
        </div>
        <div>
          <dt class="text-fg-muted">Tỉ lệ hữu thanh</dt>
          <dd class="text-fg">{{ voiced() }}%</dd>
        </div>
        <div>
          <dt class="text-fg-muted">Kết quả</dt>
          <dd class="text-fg">{{ summary() }}</dd>
        </div>
      </dl>

      @if (rows().length) {
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <caption class="sr-only">
              Số liệu từng âm tiết
            </caption>
            <thead class="text-fg-muted">
              <tr>
                <th scope="col" class="py-1 pr-3 font-medium">Âm tiết</th>
                <th scope="col" class="py-1 pr-3 font-medium">Cần đọc</th>
                <th scope="col" class="py-1 pr-3 font-medium">Nghe ra</th>
                <th scope="col" class="py-1 pr-3 font-medium">Điểm</th>
                <th scope="col" class="py-1 font-medium">Sai số (nửa cung)</th>
              </tr>
            </thead>
            <tbody class="text-fg">
              @for (row of rows(); track row.text) {
                <tr>
                  <td class="py-0.5 pr-3">{{ row.text }}</td>
                  <td class="py-0.5 pr-3">thanh {{ row.expected }}</td>
                  <td class="py-0.5 pr-3">{{ row.detected ? 'thanh ' + row.detected : '—' }}</td>
                  <td class="py-0.5 pr-3">{{ row.score ?? '—' }}</td>
                  <td class="py-0.5">{{ fixed(row.error, 2) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label for="calib-speaker" class="mb-1 block text-xs text-fg-muted"
            >Người nói (nhãn, không dùng tên thật)</label
          >
          <input
            id="calib-speaker"
            type="text"
            [value]="speaker()"
            (input)="speaker.set($any($event.target).value)"
            placeholder="vd: nữ-25-laptop"
            class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-subtle focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>
        <div>
          <label for="calib-intent" class="mb-1 block text-xs text-fg-muted"
            >Cách đọc lần này</label
          >
          <select
            id="calib-intent"
            [value]="intent()"
            (change)="intent.set($any($event.target).value)"
            class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
          >
            <option value="correct">Đọc đúng thanh</option>
            <option value="wrong">Cố ý đọc sai thanh</option>
          </select>
        </div>
      </div>

      <button appButton type="button" variant="secondary" size="sm" (click)="download()">
        <svg lucideDownload [size]="16"></svg>
        Tải dữ liệu (JSON)
      </button>
      @if (saved()) {
        <p class="text-xs text-ok" role="status">Đã tạo tệp {{ saved() }}.</p>
      }
    </app-card>
  `,
})
export class CalibrationPanel {
  readonly word = input.required<{ hanzi: string; pinyin: string }>();
  readonly targets = input.required<readonly SyllableTarget[]>();
  readonly frames = input.required<readonly Frame[]>();
  readonly durationMs = input.required<number>();
  readonly analysis = input.required<Analysis | null>();

  protected readonly speaker = signal('');
  protected readonly intent = signal<CalibrationIntent>('correct');
  protected readonly saved = signal('');
  protected readonly fixed = fixed;

  protected readonly voiced = computed(() => Math.round(voicedRatio(this.frames()) * 100));
  protected readonly rows = computed(() => {
    const analysis = this.analysis();
    if (!analysis?.ok) return [];
    return analysis.syllables.map((s) => ({
      text: s.target.text,
      expected: s.target.actual,
      detected: s.score?.detected ?? null,
      score: s.score?.score ?? null,
      error: s.score?.error ?? null,
    }));
  });
  protected readonly summary = computed(() => {
    const analysis = this.analysis();
    if (!analysis) return '—';
    return analysis.ok ? `${analysis.overall ?? '—'} điểm` : `không chấm được (${analysis.reason})`;
  });

  protected download(): void {
    const record = buildCalibrationRecord({
      speaker: this.speaker(),
      intent: this.intent(),
      word: this.word(),
      targets: this.targets(),
      frames: this.frames(),
      durationMs: this.durationMs(),
      analysis: this.analysis(),
    });
    const name = calibrationFileName(record);
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(record)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
    this.saved.set(name);
  }
}
