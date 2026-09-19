import { TestBed } from '@angular/core/testing';
import { en } from './dict.en';
import { vi as viDict } from './dict.vi';
import { I18nService } from './i18n.service';
import { DevicePrefsStore } from '../settings/device-prefs.store';

describe('i18n', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('vi và en có đúng cùng một tập key', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(viDict).sort());
  });

  it('mọi bản dịch đều có nội dung và giữ nguyên các chỗ giữ {tham số}', () => {
    const params = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(viDict) as (keyof typeof viDict)[]) {
      expect(en[key].trim(), key).not.toBe('');
      expect(params(en[key]), `tham số của ${key}`).toEqual(params(viDict[key]));
    }
  });

  it('t() thay tham số và đổi ngôn ngữ ngay khi DevicePrefs đổi', () => {
    const i18n = TestBed.inject(I18nService);
    const prefs = TestBed.inject(DevicePrefsStore);

    expect(i18n.t('home.greeting', { name: 'Lan' })).toBe('Chào Lan!');
    prefs.setLang('en');
    expect(i18n.t('home.greeting', { name: 'Lan' })).toBe('Hi Lan!');
  });

  it('loc() dùng bản en khi có, thiếu en thì rơi về vi', () => {
    const i18n = TestBed.inject(I18nService);
    const prefs = TestBed.inject(DevicePrefsStore);
    prefs.setLang('en');
    expect(i18n.loc({ vi: 'xin chào', en: 'hello' })).toBe('hello');
    expect(i18n.loc({ vi: 'xin chào' })).toBe('xin chào');
    expect(i18n.loc(null)).toBe('');
  });
});
