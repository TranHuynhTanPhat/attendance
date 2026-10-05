import { ExerciseSection } from '../models/learning/content.model';
import { Exercise } from '../models/learning/exercise.model';
import { buildExerciseOutline } from './exercise-outline';

const tf = (id: string): Exercise => ({
  id,
  type: 'true-false',
  skill: 'reading',
  statement: `câu ${id}`,
  answer: true,
  explanation: { vi: '' },
  points: 1,
});
const section = (id: string, itemIds: string[]): ExerciseSection => ({
  id,
  title: { vi: id },
  itemIds,
});

describe('buildExerciseOutline', () => {
  it('bài không chia phần → một nhóm không tên chứa mọi câu', () => {
    const out = buildExerciseOutline([tf('a'), tf('b')]);
    expect(out).toHaveLength(1);
    expect(out[0].sectionId).toBeNull();
    expect(out[0].items.map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('nhóm theo phần, câu thừa dồn vào nhóm cuối', () => {
    const out = buildExerciseOutline(
      [tf('a'), tf('b'), tf('c')],
      [section('s1', ['b']), section('s2', ['a'])],
    );
    expect(out.map((g) => g.sectionId)).toEqual(['s1', 's2', null]);
    expect(out[2].items.map((i) => i.id)).toEqual(['c']);
  });

  it('bỏ itemIds không tồn tại, phần rỗng và câu đã thuộc phần trước', () => {
    const out = buildExerciseOutline(
      [tf('a'), tf('b')],
      [section('s1', ['a', 'zzz']), section('empty', ['zzz']), section('dup', ['a', 'b'])],
    );
    expect(out.map((g) => g.sectionId)).toEqual(['s1', 'dup']);
    expect(out[1].items.map((i) => i.id)).toEqual(['b']);
  });

  it('không có câu nào → rỗng', () => {
    expect(buildExerciseOutline([], [section('s1', ['a'])])).toEqual([]);
  });
});
