import { TestBed } from '@angular/core/testing';
import { LessonAudio } from '../../../core/models/learning/content.model';
import { AudioService } from '../../../core/audio/audio.service';
import { TrackList } from './track-list';

const audio: LessonAudio[] = [
  {
    url: 'https://x/a.mp3',
    kind: 'pronunciation',
    hanzi: '朗读下列音节',
    title: { vi: 'Đọc các âm tiết sau', en: 'Read these syllables' },
  },
  {
    url: 'https://x/b.mp3',
    kind: 'pronunciation',
    title: { vi: 'Chỉ có tiêu đề', en: 'Title only' },
  },
  { url: null, kind: 'pronunciation', hanzi: '未上传', title: { vi: 'Chưa có audio' } },
  { url: 'https://x/c.mp3', kind: 'classroom', hanzi: '课堂用语', title: { vi: 'Lớp học' } },
];

function render(kind: LessonAudio['kind']): HTMLElement {
  TestBed.configureTestingModule({
    providers: [
      { provide: AudioService, useValue: { statusOf: () => 'idle', canPlay: () => true } },
    ],
  });
  const fixture = TestBed.createComponent(TrackList);
  fixture.componentRef.setInput('audio', audio);
  fixture.componentRef.setInput('kind', kind);
  fixture.componentRef.setInput('title', 'Ngữ âm');
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('TrackList', () => {
  it('mỗi bản ghi một dòng riêng có nút phát riêng; ẩn mục chưa có URL và mục khác loại', () => {
    const rows = [...render('pronunciation').querySelectorAll('li')];
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.querySelector('app-audio-button'))).toBe(true);
  });

  it('có chữ Hán: chữ Hán là dòng chính, bản dịch là chú thích; không có thì tiêu đề là dòng chính', () => {
    const [withHanzi, titleOnly] = [...render('pronunciation').querySelectorAll('li')];
    expect(withHanzi.querySelector('p:first-child')?.textContent?.trim()).toBe('朗读下列音节');
    expect(withHanzi.querySelector('p:nth-child(2)')?.textContent).toContain('Đọc các âm tiết sau');
    expect(titleOnly.querySelectorAll('p')).toHaveLength(1);
    expect(titleOnly.textContent).toContain('Chỉ có tiêu đề');
  });

  it('không có bản ghi nào thuộc loại thì không vẽ gì', () => {
    expect(render('other').querySelector('section')).toBeNull();
  });
});
