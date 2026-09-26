import { TestBed } from '@angular/core/testing';
import { MatchingExercise } from '../../core/models/learning/exercise.model';
import { MatchingExerciseView } from './matching-exercise';

const exercise = (n: number): MatchingExercise => ({
  id: 'e',
  type: 'matching',
  skill: 'reading',
  points: 1,
  explanation: { vi: 'x' },
  pairs: Array.from({ length: n }, (_, i) => ({ left: `左${i}`, right: `nghĩa ${i}` })),
});

function render(n: number): { left: string[]; right: string[] } {
  const fixture = TestBed.createComponent(MatchingExerciseView);
  fixture.componentRef.setInput('exercise', exercise(n));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const lists = el.querySelectorAll('ul');
  const texts = (ul: Element) =>
    [...ul.querySelectorAll('button')].map((b) => b.textContent?.trim() ?? '');
  const out = { left: texts(lists[0]), right: texts(lists[1]) };
  fixture.destroy();
  return out;
}

describe('MatchingExerciseView — cột nghĩa không bao giờ ngang hàng với chữ Hán của nó', () => {
  it('với 2–8 cặp, qua nhiều lần vào câu, không hàng nào trùng cặp đúng', () => {
    for (let n = 2; n <= 8; n++) {
      for (let run = 0; run < 60; run++) {
        const { right } = render(n);
        expect(right).toHaveLength(n);
        right.forEach((text, row) => {
          expect(text).not.toBe(`nghĩa ${row}`);
        });
        expect(new Set(right).size).toBe(n); // vẫn đủ mọi mục
      }
    }
  });
});
