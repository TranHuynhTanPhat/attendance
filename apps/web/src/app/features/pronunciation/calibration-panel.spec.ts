import { TestBed } from '@angular/core/testing';
import { Analysis, Frame, SyllableTarget } from '../../core/speech/tone.util';
import { CalibrationPanel } from './calibration-panel';

const targets: SyllableTarget[] = [{ text: 'mā', citation: 1, actual: 1 }];
const frames: Frame[] = [
  { t: 0, rms: 0.05, f0: 200 },
  { t: 16, rms: 0.05, f0: 201 },
];
const analysis: Analysis = {
  ok: true,
  overall: 88,
  syllables: [
    {
      target: targets[0],
      skipped: false,
      score: { score: 88, detected: 1, shape: [0], ideal: [0], error: 0.9 },
    },
  ],
};

describe('CalibrationPanel', () => {
  async function setup() {
    await TestBed.configureTestingModule({ imports: [CalibrationPanel] }).compileComponents();
    const fixture = TestBed.createComponent(CalibrationPanel);
    fixture.componentRef.setInput('word', { hanzi: '妈', pinyin: 'mā' });
    fixture.componentRef.setInput('targets', targets);
    fixture.componentRef.setInput('frames', frames);
    fixture.componentRef.setInput('durationMs', 900);
    fixture.componentRef.setInput('analysis', analysis);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('hiện số liệu thô: thời lượng, số khung, tỉ lệ hữu thanh, điểm và sai số từng âm tiết', async () => {
    const { el } = await setup();
    const text = el.textContent ?? '';
    expect(text).toContain('900 ms');
    expect(text).toContain('100%');
    expect(text).toContain('88 điểm');
    expect(text).toContain('0.90');
    expect(el.querySelector('label[for="calib-speaker"]')).not.toBeNull();
  });

  it('nói rõ tệp chỉ có cao độ/năng lượng, không có âm thanh và không gửi đi đâu', async () => {
    const { el } = await setup();
    expect(el.textContent).toContain('không có âm thanh');
    expect(el.textContent).toContain('không được gửi đi đâu');
  });

  it('bấm tải: tạo tệp JSON có nhãn người nói + ý định + khung, tên tệp an toàn; không có mạng nào được gọi', async () => {
    const { el, fixture } = await setup();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => ((blob = b), 'blob:x'));
    URL.revokeObjectURL = vi.fn();
    const downloads: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });

    (el.querySelector('#calib-speaker') as HTMLInputElement).value = 'nam-40';
    el.querySelector('#calib-speaker')!.dispatchEvent(new Event('input'));
    const select = el.querySelector('#calib-intent') as HTMLSelectElement;
    select.value = 'wrong';
    select.dispatchEvent(new Event('change'));
    (
      Array.from(el.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Tải dữ liệu'),
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(downloads).toHaveLength(1);
    expect(downloads[0]).toMatch(/^tone-nam-40-ma-wrong-\d{14}\.json$/);
    const record = JSON.parse(await blob!.text());
    expect(record).toMatchObject({
      speaker: 'nam-40',
      intent: 'wrong',
      format: 'attendx-tone-calibration',
    });
    expect(record.frames).toHaveLength(2);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Đã tạo tệp');
    click.mockRestore();
    vi.unstubAllGlobals();
  });
});
