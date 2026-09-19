/** Chuẩn hoá mã ngôn ngữ: Android báo 'zh_CN' (gạch dưới), Web Speech dùng 'zh-CN'. */
export const normalizeLang = (lang: string): string => lang.replace('_', '-').toLowerCase();

interface VoiceLike {
  lang: string;
  localService?: boolean;
}

/**
 * Chọn giọng tiếng Trung tốt nhất: ưu tiên zh-CN, sau đó zh-*; trong cùng nhóm ưu tiên giọng cài
 * sẵn trên máy (`localService`) vì dùng được khi offline. Không có giọng zh nào → null.
 */
export function pickZhVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  const zh = voices.filter((v) => normalizeLang(v.lang).startsWith('zh'));
  if (zh.length === 0) return null;
  const rank = (v: T) => (normalizeLang(v.lang) === 'zh-cn' ? 0 : 2) + (v.localService ? 0 : 1);
  return [...zh].sort((a, b) => rank(a) - rank(b))[0];
}

/**
 * Chia văn bản dài thành các đoạn ngắn theo dấu câu: Chrome cắt utterance dài (~15 giây).
 * Đoạn nào vẫn quá dài thì cắt tiếp ở dấu phẩy.
 */
export function chunkForSpeech(text: string, maxLen = 80): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const sentences = clean.match(/[^。！？；.!?;]+[。！？；.!?;]*/gu) ?? [clean];

  const chunks: string[] = [];
  for (const sentence of sentences.map((s) => s.trim()).filter(Boolean)) {
    if (sentence.length <= maxLen) {
      chunks.push(sentence);
      continue;
    }
    let current = '';
    for (const part of sentence.match(/[^，,、]+[，,、]?/gu) ?? [sentence]) {
      if (current && (current + part).length > maxLen) {
        chunks.push(current);
        current = '';
      }
      current += part;
    }
    if (current) chunks.push(current);
  }
  return chunks;
}
