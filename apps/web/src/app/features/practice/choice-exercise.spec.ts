import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AudioService } from '../../core/audio/audio.service';
import { AuthService } from '../../core/auth/auth.service';
import {
  ListeningChoiceExercise,
  MultipleChoiceExercise,
} from '../../core/models/learning/exercise.model';
import { LearnerSettingsStore } from '../../core/settings/learner-settings.store';
import { ChoiceExercise } from './choice-exercise';

const listen = {
  id: 'l1',
  type: 'listen',
  skill: 'listening',
  explanation: { vi: '' },
  points: 1,
  audio: { tts: { text: '你好吗', lang: 'zh-CN' } },
  options: [
    { id: 'a', text: '你好' },
    { id: 'b', text: '再见' },
  ],
  answerId: 'a',
} as ListeningChoiceExercise;

const mc = {
  id: 'q1',
  type: 'mc',
  skill: 'reading',
  explanation: { vi: '' },
  points: 1,
  stem: '“谢谢”是什么意思？',
  options: [
    { id: 'a', text: 'Cảm ơn' },
    { id: 'b', text: 'Xin lỗi' },
  ],
  answerId: 'a',
} as MultipleChoiceExercise;

describe('ChoiceExercise — tốc độ nghe', () => {
  let status: 'idle' | 'playing' | 'loading';
  const audio = {
    statusOf: vi.fn(() => status),
    canPlay: vi.fn(() => true),
    play: vi.fn(() => Promise.resolve('ended')),
    stop: vi.fn(),
  };

  function render(
    exercise: ListeningChoiceExercise | MultipleChoiceExercise,
  ): ComponentFixture<ChoiceExercise> {
    const fixture = TestBed.createComponent(ChoiceExercise);
    fixture.componentRef.setInput('exercise', exercise);
    fixture.detectChanges();
    return fixture;
  }
  const radios = (f: ComponentFixture<ChoiceExercise>) => [
    ...(f.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      'app-segmented button[role="radio"]',
    ),
  ];
  const speedRadio = (f: ComponentFixture<ChoiceExercise>, label: string) =>
    radios(f).find((b) => b.textContent?.trim() === label) as HTMLButtonElement;
  const playButton = (f: ComponentFixture<ChoiceExercise>) =>
    (f.nativeElement as HTMLElement).querySelector('app-audio-button button') as HTMLButtonElement;

  beforeEach(() => {
    localStorage.clear();
    status = 'idle';
    audio.play.mockClear();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
        { provide: AudioService, useValue: audio },
      ],
    });
  });

  it('câu nghe có bộ chọn 4 mức tốc độ, mặc định 1×', () => {
    const f = render(listen);
    expect(radios(f).map((b) => b.textContent?.trim())).toEqual(['0.6×', '0.75×', '0.9×', '1×']);
    expect(
      radios(f)
        .filter((b) => b.getAttribute('aria-checked') === 'true')
        .map((b) => b.textContent?.trim()),
    ).toEqual(['1×']);
    expect((f.nativeElement as HTMLElement).textContent).toContain('Tốc độ nghe');
  });

  it('câu trắc nghiệm thường KHÔNG có bộ chọn tốc độ (không có âm thanh)', () => {
    expect(radios(render(mc))).toHaveLength(0);
  });

  it('chọn 0.75×: lưu vào cài đặt và nút loa phát với đúng tốc độ đó', () => {
    const f = render(listen);
    speedRadio(f, '0.75×').click();
    f.detectChanges();

    expect(TestBed.inject(LearnerSettingsStore).listenSpeed()).toBe(0.75);
    expect(speedRadio(f, '0.75×').getAttribute('aria-checked')).toBe('true');

    playButton(f).click();
    expect(audio.play).toHaveBeenCalledWith('ex:l1', listen.audio, { slow: false, speed: 0.75 });
  });

  it('tốc độ đã lưu ở lần trước được dùng ngay cho câu nghe khác (thi thử nhiều câu nghe)', () => {
    TestBed.inject(LearnerSettingsStore).setListenSpeed(0.6);
    const f = render({ ...listen, id: 'l2' });
    expect(speedRadio(f, '0.6×').getAttribute('aria-checked')).toBe('true');
    playButton(f).click();
    expect(audio.play).toHaveBeenCalledWith('ex:l2', listen.audio, { slow: false, speed: 0.6 });
  });

  it('đổi tốc độ KHI ĐANG PHÁT → phát lại từ đầu ở tốc độ mới', () => {
    status = 'playing';
    const f = render(listen);
    speedRadio(f, '0.6×').click();
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.play).toHaveBeenCalledWith('ex:l1', listen.audio, { speed: 0.6 });
  });

  it('đổi tốc độ khi đang IM → không tự phát (tránh bật tiếng bất ngờ giữa giờ thi)', () => {
    const f = render(listen);
    speedRadio(f, '0.75×').click();
    expect(audio.play).not.toHaveBeenCalled();
  });

  it('bấm lại đúng mức đang chọn khi đang phát → không phát lại', () => {
    status = 'playing';
    const f = render(listen);
    speedRadio(f, '1×').click();
    expect(audio.play).not.toHaveBeenCalled();
  });
});

describe('ChoiceExercise — nhãn lựa chọn và ảnh', () => {
  const withOptions = (options: MultipleChoiceExercise['options']): MultipleChoiceExercise => ({
    ...mc,
    options,
  });

  function render(exercise: MultipleChoiceExercise): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
        {
          provide: AudioService,
          useValue: { statusOf: () => 'idle', canPlay: () => true, play: vi.fn(), stop: vi.fn() },
        },
      ],
    });
    const fixture = TestBed.createComponent(ChoiceExercise);
    fixture.componentRef.setInput('exercise', exercise);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('bỏ tiền tố "A. " mà bản soạn ghi sẵn, chữ cái hiện ở huy hiệu', () => {
    const el = render(
      withOptions([
        { id: 'a', text: 'A. con mèo' },
        { id: 'b', text: 'B. tách trà' },
      ]),
    );
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('button[role="radio"]')];
    expect(buttons[0].textContent?.replace(/\s+/g, ' ').trim()).toBe('A con mèo');
    expect(buttons[1].textContent?.replace(/\s+/g, ' ').trim()).toBe('B tách trà');
  });

  it('lựa chọn có ảnh hiện ảnh kèm huy hiệu chữ cái', () => {
    const el = render(
      withOptions([
        { id: 'a', text: 'con mèo', imageUrl: 'https://cdn/a.jpg' },
        { id: 'b', text: 'tách trà', imageUrl: 'https://cdn/b.jpg' },
      ]),
    );
    expect(el.querySelectorAll('button[role="radio"] img')).toHaveLength(2);
  });
});
