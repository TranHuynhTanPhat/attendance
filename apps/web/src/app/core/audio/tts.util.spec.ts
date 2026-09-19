import { chunkForSpeech, normalizeLang, pickZhVoice } from './tts.util';

describe('tts.util', () => {
  it('normalizeLang chuẩn hoá gạch dưới (Android) và chữ hoa', () => {
    expect(normalizeLang('zh_CN')).toBe('zh-cn');
    expect(normalizeLang('zh-CN')).toBe('zh-cn');
  });

  describe('pickZhVoice', () => {
    const v = (lang: string, localService = true) => ({ lang, localService });

    it('không có giọng tiếng Trung → null', () => {
      expect(pickZhVoice([v('en-US'), v('vi-VN')])).toBeNull();
      expect(pickZhVoice([])).toBeNull();
    });

    it('ưu tiên zh-CN hơn zh-TW/zh-HK', () => {
      const cn = v('zh-CN');
      expect(pickZhVoice([v('zh-TW'), cn, v('zh-HK')])).toBe(cn);
    });

    it('nhận zh_CN kiểu Android', () => {
      const android = v('zh_CN');
      expect(pickZhVoice([v('en-US'), android])).toBe(android);
    });

    it('cùng nhóm thì ưu tiên giọng cài sẵn (dùng được khi offline)', () => {
      const remote = v('zh-CN', false);
      const local = v('zh-CN', true);
      expect(pickZhVoice([remote, local])).toBe(local);
    });

    it('chấp nhận zh khác nếu không có zh-CN', () => {
      const tw = v('zh-TW');
      expect(pickZhVoice([v('en-US'), tw])).toBe(tw);
    });
  });

  describe('chunkForSpeech', () => {
    it('câu ngắn giữ nguyên một đoạn', () => {
      expect(chunkForSpeech('你好')).toEqual(['你好']);
    });

    it('tách theo dấu câu kết thúc, giữ dấu câu', () => {
      expect(chunkForSpeech('你好！你好吗？我很好。')).toEqual(['你好！', '你好吗？', '我很好。']);
    });

    it('rỗng → không có đoạn nào', () => {
      expect(chunkForSpeech('   ')).toEqual([]);
    });

    it('câu quá dài được cắt tiếp ở dấu phẩy và không đoạn nào vượt giới hạn (khi có dấu phẩy)', () => {
      const long = Array.from({ length: 10 }, (_, i) => `第${i}个句子很长很长很长`).join('，');
      const chunks = chunkForSpeech(long, 30);
      expect(chunks.length).toBeGreaterThan(1);
      expect(chunks.join('')).toBe(long); // không mất chữ
      for (const c of chunks) expect(c.length).toBeLessThanOrEqual(30 + 15); // dư một mệnh đề
    });
  });
});
