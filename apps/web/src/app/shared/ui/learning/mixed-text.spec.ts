import { TestBed } from '@angular/core/testing';
import { MixedText } from './mixed-text';

function render(text: string): HTMLElement {
  const fixture = TestBed.createComponent(MixedText);
  fixture.componentRef.setInput('text', text);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('MixedText', () => {
  it('chỉ đoạn chữ Hán được gắn lang="zh-Hans"', () => {
    const el = render('吗 luôn đứng ở cuối câu hỏi。');
    const spans = [...el.querySelectorAll('span')];
    expect(spans.map((s) => s.textContent)).toEqual(['吗', ' luôn đứng ở cuối câu hỏi', '。']);
    expect(spans.map((s) => s.getAttribute('lang'))).toEqual(['zh-Hans', null, 'zh-Hans']);
    expect(el.textContent).toBe('吗 luôn đứng ở cuối câu hỏi。');
  });

  it('văn bản thuần Việt không có đoạn Hán; rỗng thì không có gì', () => {
    expect(render('Tạm biệt').querySelectorAll('[lang]')).toHaveLength(0);
    expect(render('').querySelectorAll('span')).toHaveLength(0);
  });
});
