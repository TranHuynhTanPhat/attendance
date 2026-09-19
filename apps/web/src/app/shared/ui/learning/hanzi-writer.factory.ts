import type HanziWriter from 'hanzi-writer';
import { ContentService } from '../../../core/content/content.service';

type WriterOptions = NonNullable<Parameters<typeof HanziWriter.create>[2]>;

/** Màu nét/khung theo theme hiện tại, đọc từ biến CSS để hanzi-writer (SVG) đồng bộ với dark mode. */
export function themeColors(
  el: HTMLElement,
): Pick<WriterOptions, 'strokeColor' | 'outlineColor' | 'highlightColor' | 'drawingColor'> {
  const style = getComputedStyle(el);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    strokeColor: read('--fg', '#1e293b'),
    outlineColor: read('--line-strong', '#cbd5e1'),
    highlightColor: read('--brand-text', '#2563eb'),
    drawingColor: read('--fg', '#1e293b'),
  };
}

/** Đổi màu writer đang chạy khi người dùng đổi theme. */
export function applyThemeColors(writer: HanziWriter, el: HTMLElement): void {
  const colors = themeColors(el);
  for (const name of Object.keys(colors) as (keyof typeof colors)[]) {
    void writer.updateColor(name, colors[name] as string);
  }
}

/**
 * Tạo HanziWriter. Thư viện được nạp bằng dynamic import (chunk riêng, không vào bundle chính) và dữ liệu
 * nét lấy từ ContentService (tự host, hỗ trợ offline) thay vì CDN mặc định của hanzi-writer.
 */
export async function createHanziWriter(
  host: HTMLElement,
  char: string,
  content: ContentService,
  options: Partial<WriterOptions> = {},
): Promise<HanziWriter> {
  const { default: Writer } = await import('hanzi-writer');
  return Writer.create(host, char, {
    padding: 8,
    showOutline: true,
    strokeAnimationSpeed: 1,
    delayBetweenStrokes: 250,
    ...themeColors(host),
    charDataLoader: (c, onLoad, onError) => {
      content.strokeData(c).subscribe({
        next: (data) => onLoad(data as never),
        error: (err) => onError(err),
      });
    },
    ...options,
  });
}
