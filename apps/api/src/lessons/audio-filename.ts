import type { Lesson } from '@attendx/shared-types';

/**
 * Quy ước đặt tên file âm thanh của bản soạn mới (2026-09-27, thay `audio-map.json` — xem `docs/hsk3-l01`):
 * KHÔNG còn file cấu hình riêng, mọi vị trí ghi URL được suy ra thẳng từ TÊN FILE.
 *
 * Bài có một danh sách "khe" audio theo đúng một thứ tự cố định:
 *   1. mỗi đoạn hội thoại (`dialogueBlock.passages[]`, theo thứ tự khai báo) — đặt tên `…-p<N>.mp3`, N đếm từ 1
 *      trong PHẠM VI đoạn hội thoại (khớp đúng số đã có sẵn trong `id` của đoạn, `l01-dialogue-p<N>`).
 *   2. rồi tới từng bản ghi cấp bài (`media.audio[]`, theo thứ tự khai báo) — đặt tên `…-t<N>.mp3`, N đếm TOÀN CỤC
 *      và TIẾP NỐI ngay sau các đoạn hội thoại (đoạn hội thoại cuối là p<P> thì bản ghi đầu tiên ở đây là t<P+1>).
 *
 * Ví dụ (`docs/hsk3-l01`, 4 đoạn hội thoại + 1 bản ghi ngữ âm):
 *   hsk3-l01-dialogue-p1.mp3 … p4.mp3   → passages[0..3].audioUrl
 *   hsk3-l01-reading-t5.mp3             → media.audio[0].url  (t5 = khe thứ 5, ngay sau 4 đoạn hội thoại)
 * Cách thứ hai, rõ nghĩa hơn (2026-10-04): bản ghi `media.audio[]` có thể khai `key` (vd `"key": "workbook-listening"`) —
 * khi đó file `…-workbook-listening.mp3` (tên file kết thúc bằng `-<key>` hoặc đúng bằng `<key>`) tự ghép vào bản ghi
 * ấy, KHÔNG cần đánh số `-t<N>`. Đánh số `-p<N>`/`-t<N>` vẫn dùng được song song. Trùng nhiều khoá thì lấy khoá dài nhất.
 *
 * Linh động hơn nữa (2026-10-05): bản ghi `media.audio` KHÔNG khai `key` vẫn nhận file theo tên gợi ý suy ra từ nội dung
 * (`deriveAudioAlias`): `…-pronunciation.mp3` (ngữ âm giáo trình), `…-workbook-listening.mp3` (sách bài tập — phần nghe),
 * `…-workbook-pronunciation.mp3` (sách bài tập — ngữ âm), `…-reading.mp3`, `…-classroom.mp3`…; khớp không phân biệt
 * hoa/thường và `_`≡`-`.
 *
 * Nhiều bản ghi cùng tên gợi ý (vd 3 phần nghe) ghép bằng `<tên>-t<k>`: `…-workbook-listening-t1…t3.mp3`; khớp theo cặp
 * (loại, số) nên không đụng `dialogue-p<k>`/`passage-p<k>`.
 *
 * Câu nghe của sách bài tập ghép theo SỐ CÂU, không cần khai gì trong lesson.json (2026-10-05): câu nghe có nhãn đầu lời
 * giải `[BT 听力 N]` (en: `[WB Listening N]`) nhận file `…-q<N>.mp3` (`hsk3-l02-workbook-q07.mp3` ↔ `[BT 听力 7]`; `q07`
 * = `q7`), ghi vào `items[i].audio.fileUrl` (web ưu tiên phát file thật, TTS là đường lùi). Hoặc khai `listen.audio.key`
 * (vd `"workbook-q01"`) để ghép `…-workbook-q01.mp3`. Khe này không tham gia đánh số p/t. File `-q<N>` mà bài có câu
 * nghe nhãn nhưng không có số N ⇒ LỖI; bài không có câu nghe nhãn nào ⇒ chỉ cảnh báo "không dùng".
 *
 * Phần đặt tên giữa lessonId và `-p<N>`/`-t<N>` (`dialogue`, `reading`, `pinyin`…) chỉ để người đọc dễ hiểu, KHÔNG
 * được dùng để suy luận — chỉ số N và chữ cái p/t mới quyết định khe nào.
 */

export interface AudioSlot {
  /** Đường dẫn kiểu `audio-target.ts` (`blocks[dialogue].passages[0].audioUrl` hoặc `media.audio[0].url`). */
  target: string;
  /** `exercise` = câu nghe (`audio.fileUrl`) khai `audio.key`; chỉ ghép theo khoá, KHÔNG nằm trong đánh số `-p`/`-t`. */
  kind: 'passage' | 'media' | 'exercise';
  /** `media.audio[].key` hoặc `listen.audio.key` — chỉ có khi tác giả khai. */
  key?: string;
  /** Khe `exercise`: số N của nhãn `[BT 听力 N]` / `[WB Listening N]` ở đầu lời giải — file `…-q<N>.mp3` ghép vào đây. */
  workbookNo?: number;
  /** Tên gợi ý SUY RA từ nội dung bản ghi `media.audio` (không cần tác giả khai `key`): `pronunciation`, `workbook-listening`… */
  alias?: string;
  /** Thứ tự (từ 1) và tổng số bản ghi `media.audio` cùng tên gợi ý — để ghép `<alias>-t<k>` (vd `workbook-listening-t2`). */
  aliasIndex?: number;
  aliasCount?: number;
}

/**
 * Danh sách khe audio của bài, đúng thứ tự quy ước: mọi đoạn hội thoại trước (nếu bài có khối `dialogue` với
 * `passages`), rồi tới `media.audio[]`. Bài không có đoạn hội thoại/`media.audio` thì phần tương ứng rỗng.
 */
export function audioSlots(lesson: Lesson): AudioSlot[] {
  const dialogue = lesson.blocks.find(
    (b): b is Extract<Lesson['blocks'][number], { type: 'dialogue' }> =>
      b.type === 'dialogue',
  );
  const passages = dialogue?.passages ?? [];
  const media = lesson.media?.audio ?? [];
  return [
    ...passages.map((_, i) => ({
      target: `blocks[dialogue].passages[${i}].audioUrl`,
      kind: 'passage' as const,
    })),
    ...media.map((m, i) => ({
      target: `media.audio[${i}].url`,
      kind: 'media' as const,
      ...(m.key ? { key: m.key } : {}),
      ...aliasOf(m, i, media),
    })),
    ...exerciseAudioSlots(lesson),
  ];
}

type MediaAudio = NonNullable<NonNullable<Lesson['media']>['audio']>[number];

/**
 * Tên gợi ý của một bản ghi `media.audio`, suy ra từ `kind` + `hanzi` + `title` để file đặt tên tự nhiên vẫn ghép
 * được mà tác giả không phải khai `key`: `[workbook-]<chủ đề>` với chủ đề ∈ pronunciation / listening / reading /
 * writing / classroom. "Sách bài tập"/"Workbook"/mục đánh số kiểu `一、` ⇒ có tiền tố `workbook-`.
 * Hai bản ghi ra cùng một tên ⇒ bỏ cả hai (mơ hồ — dùng `key` hoặc số `-t<N>`).
 */
export function deriveAudioAlias(a: MediaAudio): string | null {
  const text =
    `${a.hanzi ?? ''} ${a.title.vi} ${a.title.en ?? ''}`.toLowerCase();
  const workbook = /sách bài tập|workbook|练习册|[一二三四五六七八九十]、/.test(
    text,
  );
  let topic: string | null = null;
  if (a.kind === 'classroom') topic = 'classroom';
  else if (a.kind === 'pronunciation' || /语音|pronunciation|ngữ âm/.test(text))
    topic = 'pronunciation';
  else if (/听力|listening|phần nghe/.test(text)) topic = 'listening';
  else if (/阅读|reading|đọc hiểu/.test(text)) topic = 'reading';
  else if (/汉字|writing|chữ hán/.test(text)) topic = 'writing';
  return topic ? `${workbook ? 'workbook-' : ''}${topic}` : null;
}

function aliasOf(
  m: MediaAudio,
  index: number,
  all: readonly MediaAudio[],
): { alias?: string; aliasIndex?: number; aliasCount?: number } {
  const alias = deriveAudioAlias(m);
  if (!alias) return {};
  const same = all.filter((o) => deriveAudioAlias(o) === alias);
  return {
    alias,
    aliasIndex: same.indexOf(m) >= 0 ? same.indexOf(m) + 1 : index + 1,
    aliasCount: same.length,
  };
}

/** Số thứ tự câu nghe của sách bài tập, đọc từ nhãn đầu lời giải: `[BT 听力 7] …` hoặc `[WB Listening 7] …`. */
const WORKBOOK_TAG = /^\[(?:BT 听力|WB Listening) (\d+)\]/;

/** Số câu nghe sách bài tập của một lời giải (vi trước, en dự phòng); null nếu không có nhãn. */
export function workbookListeningNo(explanation: {
  vi: string;
  en?: string;
}): number | null {
  const m =
    WORKBOOK_TAG.exec(explanation.vi) ??
    WORKBOOK_TAG.exec(explanation.en ?? '');
  return m ? Number(m[1]) : null;
}

/**
 * Khe của các câu nghe (ghi vào `items[i].audio.fileUrl`): câu có `audio.key` (ghép `…-<key>.mp3`) và/hoặc nhãn
 * `[BT 听力 N]` (ghép `…-q<N>.mp3` — không cần khai gì thêm trong lesson.json).
 */
function exerciseAudioSlots(lesson: Lesson): AudioSlot[] {
  const block = lesson.blocks.find(
    (b): b is Extract<Lesson['blocks'][number], { type: 'exercises' }> =>
      b.type === 'exercises',
  );
  return (block?.items ?? []).flatMap((item, i) => {
    if (item.type !== 'listen') return [];
    const tag = workbookListeningNo(item.explanation);
    const key = item.audio.key;
    if (!key && tag === null) return [];
    return [
      {
        target: `blocks[exercises].items[${i}].audio.fileUrl`,
        kind: 'exercise' as const,
        ...(key ? { key } : {}),
        ...(tag !== null ? { workbookNo: tag } : {}),
      },
    ];
  });
}

/** Đuôi `-q<N>` (N có thể có số 0 đứng đầu: `q01`). */
const Q_RE = /(?:^|-)q0*(\d+)\.[a-z0-9]+$/i;

const FILE_RE = /-([pt])(\d+)\.(mp3|m4a|wav|ogg|aac)$/i;

export type AudioFilenameMatch =
  | { matched: true; target: string }
  /** Có đuôi `-p<N>`/`-t<N>.mp3` nhưng N/chữ cái không khớp khe nào — luôn LỖI (không đoán bừa). */
  | { matched: false; issue: string }
  /** Không theo quy ước đặt tên (không có đuôi `-p<N>`/`-t<N>`) — không phải lỗi, chỉ là "không dùng được". */
  | { matched: false; issue: null };

/**
 * Khớp một TÊN FILE (không kèm thư mục) với một khe audio của bài, theo quy ước ở trên. `fileName` nên đã được
 * kiểm là file âm thanh trước khi gọi (hàm không tự lọc đuôi ngoài mp3/m4a/wav/ogg/aac trong `FILE_RE`).
 */
export function matchAudioFilename(
  fileName: string,
  slots: readonly AudioSlot[],
): AudioFilenameMatch {
  const group = matchAliasGroup(fileName, slots);
  if (group) return group;
  const m = FILE_RE.exec(fileName);
  if (!m) {
    const byKey = matchByKey(fileName, slots);
    if (byKey) return { matched: true, target: byKey.target };
    const q = Q_RE.exec(fileName);
    const exerciseSlots = slots.filter((s) => s.workbookNo !== undefined);
    if (q && exerciseSlots.length > 0) {
      const n = Number(q[1]);
      const slot = exerciseSlots.find((s) => s.workbookNo === n);
      return slot
        ? { matched: true, target: slot.target }
        : {
            matched: false,
            issue: `"${fileName}": bài không có câu nghe [BT 听力 ${n}] để ghép (có ${exerciseSlots.length} câu nghe sách bài tập, số ${Math.min(...exerciseSlots.map((s) => s.workbookNo!))}–${Math.max(...exerciseSlots.map((s) => s.workbookNo!))}).`,
          };
    }
    return { matched: false, issue: null };
  }
  const letter = m[1].toLowerCase() as 'p' | 't';
  const n = Number(m[2]);
  const numbered = slots.filter((s) => s.kind !== 'exercise');
  const passageCount = numbered.filter((s) => s.kind === 'passage').length;
  const total = numbered.length;
  const slot = numbered[n - 1];
  if (!slot) {
    return {
      matched: false,
      issue: `"${fileName}": đánh số ${n} vượt quá tổng số khe audio của bài (bài có ${passageCount} đoạn hội thoại — khe p1–p${passageCount || 0} — và ${total - passageCount} bản ghi khác — khe t${passageCount + 1}–t${total || 0}).`,
    };
  }
  const expectedLetter = slot.kind === 'passage' ? 'p' : 't';
  if (letter !== expectedLetter) {
    const what =
      slot.kind === 'passage'
        ? `một đoạn hội thoại (phải đặt "p${n}")`
        : `một bản ghi khác (phải đặt "t${n}")`;
    return {
      matched: false,
      issue: `"${fileName}": khe thứ ${n} là ${what}, không phải "${letter}${n}".`,
    };
  }
  return { matched: true, target: slot.target };
}

/**
 * `<tên gợi ý>-t<k>` (hoặc `-p<k>`): bản thứ k trong nhóm bản ghi `media.audio` cùng tên gợi ý — vd bài có 3 bản ghi
 * "Sách bài tập — Phần nghe 1/2/3" thì `…-workbook-listening-t1…t3.mp3` ghép lần lượt vào 3 bản ghi đó. Khớp theo cặp
 * (loại, số) chứ không chỉ lấy số cuối, nên không đụng `dialogue-p<k>`/`passage-p<k>` hay `reading-t5` (đánh số toàn cục).
 */
function matchAliasGroup(
  fileName: string,
  slots: readonly AudioSlot[],
): AudioFilenameMatch | null {
  const stem = norm(fileName.replace(/\.[^.]+$/, ''));
  const m = /^(?:[a-z0-9]+-l\d+-)?(.+)-[pt](\d+)$/.exec(stem);
  if (!m) return null;
  const group = slots.filter((s) => s.alias === m[1]);
  if (group.length === 0) return null;
  const n = Number(m[2]);
  const slot = group.find((s) => s.aliasIndex === n);
  return slot
    ? { matched: true, target: slot.target }
    : {
        matched: false,
        issue: `"${fileName}": bài có ${group.length} bản ghi "${m[1]}" nên chỉ nhận số 1–${group.length}, không có số ${n}.`,
      };
}

/** Chuẩn hoá phần tên để so: chữ thường, `_`/khoảng trắng → `-`. */
const norm = (v: string) => v.toLowerCase().replace(/[_\s]+/g, '-');

/**
 * Khe `media`/câu nghe khớp tên file theo `key` tường minh (`<…->key.ext` hoặc `key.ext`, khoá dài nhất thắng) hoặc
 * theo tên gợi ý suy ra (`alias`): phần tên sau tiền tố bài (`hsk2-l03-`) phải ĐÚNG BẰNG alias — nên
 * `…-workbook-pronunciation.mp3` không bị nhầm sang bản ghi `pronunciation` của giáo trình.
 */
function matchByKey(
  fileName: string,
  slots: readonly AudioSlot[],
): AudioSlot | null {
  const stem = norm(fileName.replace(/\.[^.]+$/, ''));
  const rest = stem.replace(/^[a-z0-9]+-l\d+-/, '');
  let best: AudioSlot | null = null;
  let bestLen = 0;
  for (const slot of slots) {
    const key = slot.key ? norm(slot.key) : null;
    const byKey = key !== null && (stem === key || stem.endsWith(`-${key}`));
    const byAlias =
      slot.alias !== undefined && slot.aliasCount === 1 && rest === slot.alias;
    const len = byKey ? key.length : byAlias ? slot.alias!.length : 0;
    if ((byKey || byAlias) && len > bestLen) {
      best = slot;
      bestLen = len;
    }
  }
  return best;
}

/** Tên file hợp lệ còn dùng được của bài (cho thông báo): `-p<N>`, `-t<N>`, `-q<N>`, khoá và tên gợi ý. */
export function describeSlotNames(slots: readonly AudioSlot[]): string {
  const numbered = slots.filter((s) => s.kind !== 'exercise');
  const names = numbered.map((s, i) => {
    const base = `${s.kind === 'passage' ? 'p' : 't'}${i + 1}`;
    const extra =
      s.key ??
      (s.aliasCount && s.aliasCount > 1
        ? `${s.alias}-t${s.aliasIndex}`
        : s.alias);
    return extra ? `${base}/${extra}` : base;
  });
  const q = slots.filter((s) => s.workbookNo !== undefined).length;
  return [...names, ...(q ? [`q<N> (${q} câu nghe)`] : [])].join(', ');
}

/** Đuôi tên file kỳ vọng cho khe thứ `index` (0-based) — dùng để dựng tên file trong test. */
export function expectedFileSuffix(
  slots: readonly AudioSlot[],
  index: number,
): string {
  const slot = slots[index];
  return `${slot.kind === 'passage' ? 'p' : 't'}${index + 1}`;
}
