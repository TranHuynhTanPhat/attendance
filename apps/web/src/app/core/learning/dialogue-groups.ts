import { DialogueLine, DialoguePassage } from '../models/learning/content.model';

/** Một khối hiển thị: một đoạn hội thoại gốc (kèm bản ghi âm của CHÍNH đoạn đó) và các lượt lời thuộc đoạn. */
export interface LineGroup {
  key: string;
  /** null = không có đoạn (bài không khai báo `passages`, hoặc lượt lời nằm ngoài mọi đoạn). */
  passage: DialoguePassage | null;
  /** `index` là chỉ số (từ 0) trong `lines` của khối — dùng cho phát/tô sáng từng câu. */
  items: { line: DialogueLine; index: number }[];
}

/**
 * Nhóm lượt lời theo đoạn (`fromLine`/`toLine` đếm từ 1, gồm cả lượt cuối): mỗi đoạn một khối để audio của đoạn nằm
 * ngay cạnh các câu của nó. Bài không có `passages` → một khối duy nhất không tiêu đề; lượt lời không thuộc đoạn
 * nào được giữ ở khối cuối (không bao giờ làm mất câu).
 */
export function groupDialogueLines(
  lines: readonly DialogueLine[],
  passages: readonly DialoguePassage[] | undefined,
): LineGroup[] {
  const all = lines.map((line, index) => ({ line, index }));
  const sorted = [...(passages ?? [])].sort((a, b) => a.fromLine - b.fromLine);
  if (sorted.length === 0) return [{ key: 'all', passage: null, items: all }];

  const covered = new Set<number>();
  const groups: LineGroup[] = sorted.map((passage) => {
    const items = all.filter(
      (x) => x.index >= passage.fromLine - 1 && x.index <= passage.toLine - 1,
    );
    items.forEach((x) => covered.add(x.index));
    return { key: passage.id, passage, items };
  });
  const rest = all.filter((x) => !covered.has(x.index));
  return rest.length > 0 ? [...groups, { key: 'rest', passage: null, items: rest }] : groups;
}
