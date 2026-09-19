import { TestBed } from '@angular/core/testing';
import { RecordButton } from './record-button';
import { RecorderState } from '../../core/speech/recorder.service';

function render(state: RecorderState, disabled = false) {
  const fixture = TestBed.createComponent(RecordButton);
  fixture.componentRef.setInput('state', state);
  fixture.componentRef.setInput('levels', []);
  fixture.componentRef.setInput('disabled', disabled);
  const pressed = vi.fn();
  fixture.componentInstance.pressed.subscribe(pressed);
  fixture.detectChanges();
  const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
  return { fixture, button, pressed };
}

describe('RecordButton', () => {
  it('idle: bấm phát sự kiện; nhãn "Ghi âm"', () => {
    const { button, pressed } = render('idle');
    expect(button.getAttribute('aria-label')).toBe('Ghi âm');
    button.click();
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('recording: nhãn "Dừng ghi âm", bấm vẫn phát sự kiện (để dừng)', () => {
    const { button, pressed } = render('recording');
    expect(button.getAttribute('aria-label')).toBe('Dừng ghi âm');
    button.click();
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('requesting: bỏ qua click nhưng KHÔNG dùng thuộc tính disabled (nút bị disabled sẽ mất focus bàn phím)', () => {
    const { button, pressed } = render('requesting');
    button.click();
    expect(pressed).not.toHaveBeenCalled();
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('bị khoá (không HTTPS/không hỗ trợ): bỏ qua click, vẫn focus được, có aria-disabled', () => {
    const { button, pressed } = render('insecure', true);
    button.click();
    expect(pressed).not.toHaveBeenCalled();
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('luôn có đủ 40 vạch; ngoài lúc ghi thì phẳng dù còn dữ liệu mức âm cũ', () => {
    const fixture = TestBed.createComponent(RecordButton);
    fixture.componentRef.setInput('state', 'idle');
    fixture.componentRef.setInput('levels', [1, 1, 1]);
    fixture.detectChanges();
    const bars = [...fixture.nativeElement.querySelectorAll('span.w-1')] as HTMLElement[];
    expect(bars).toHaveLength(40);
    expect(bars.every((b) => b.style.height === '4px')).toBe(true);
  });
});
