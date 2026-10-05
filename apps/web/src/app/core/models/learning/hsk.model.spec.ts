import { HskBand, MAX_BAND, bandsOf, findLevel, isHskVersion, versionOf } from './hsk.model';

describe('hsk.model — phiên bản', () => {
  it('3.0 có 9 band, 2.0 có 6', () => {
    expect(bandsOf('3.0')).toHaveLength(9);
    expect([...bandsOf('2.0')]).toEqual([1, 2, 3, 4, 5, 6]);
    expect(MAX_BAND['2.0']).toBe(6);
  });

  it('versionOf: thiếu/lạ/null ⇒ 3.0', () => {
    expect(versionOf({})).toBe('3.0');
    expect(versionOf(null)).toBe('3.0');
    expect(versionOf({ version: '4.0' })).toBe('3.0');
    expect(versionOf({ version: '2.0' })).toBe('2.0');
    expect(isHskVersion('2.0')).toBe(true);
    expect(isHskVersion('x')).toBe(false);
  });

  it('findLevel phân biệt cùng band ở hai phiên bản; mức không khai version là 3.0', () => {
    const levels = [
      { band: 1 as HskBand, tag: 'cũ' },
      { band: 1 as HskBand, version: '2.0' as const, tag: 'hai' },
    ];
    expect(findLevel(levels, 1, '3.0')?.tag).toBe('cũ');
    expect(findLevel(levels, 1, '2.0')?.tag).toBe('hai');
    expect(findLevel(levels, 2, '2.0')).toBeNull();
  });
});
