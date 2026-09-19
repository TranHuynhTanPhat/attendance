import { ExamQuestionType } from '../../../core/models/exam.model';
import {
  ImportQuestionRequest,
  MAX_IMPORT_QUESTIONS,
} from '../../../core/models/requests/import-questions.request';

/** Một dòng của file nhập, đã kiểm tra: `question` có giá trị khi hợp lệ, `errors` liệt kê lý do khi không. */
export interface ImportRow {
  /** "Dòng 3" (CSV/Excel — dòng 1 là tiêu đề) hoặc "Câu 2" (JSON). */
  label: string;
  question: ImportQuestionRequest | null;
  errors: string[];
  /** Nội dung rút gọn để hiển thị trong bảng xem trước. */
  preview: { type: string; content: string; points: string; correct: string };
}

export interface ImportParseResult {
  rows: ImportRow[];
  /** Lỗi không thể đọc file (định dạng lạ, JSON hỏng, quá nhiều câu…) — không có dòng nào để xem trước. */
  fatal: string | null;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

/** Chữ thường, bỏ dấu tiếng Việt: so khớp tên cột/loại câu hỏi mà không quan tâm gõ có dấu hay không. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().trim();
}

// ─── CSV (RFC 4180) ────────────────────────────────────────────────────────

/** Excel tiếng Việt xuất CSV bằng dấu `;`: đoán dấu ngăn cột theo dòng đầu. */
function detectDelimiter(firstLine: string): string {
  const counts = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length - 1] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ',';
}

/** Tách CSV thành bảng ô. Hiểu dấu ngoặc kép (ô chứa dấu phẩy/xuống dòng, `""` là một dấu `"`), BOM và CRLF. */
export function parseCsvText(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text.split(/\r?\n/, 1)[0] ?? '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// ─── Bảng (CSV / Excel) → câu hỏi ──────────────────────────────────────────

type Field = 'type' | 'content' | 'points' | 'order' | 'correct' | `option${number}`;

/** Tên cột (đã normalize) → trường. Bỏ qua cột lạ. */
function fieldOfHeader(header: string): Field | null {
  const h = normalize(header);
  if (['type', 'loai', 'loai cau hoi'].includes(h)) return 'type';
  if (['content', 'noi dung', 'cau hoi'].includes(h)) return 'content';
  if (['points', 'point', 'diem'].includes(h)) return 'points';
  if (['order', 'thu tu'].includes(h)) return 'order';
  if (['correct', 'dap an dung', 'dung'].includes(h)) return 'correct';
  const option = /^(?:option|dap an|lua chon)?\s*([a-f])$/.exec(h);
  return option ? (`option${option[1].charCodeAt(0) - 97}` as Field) : null;
}

function questionType(value: string): ExamQuestionType | null {
  const v = normalize(value);
  if (['multiple_choice', 'mc', 'trac nghiem'].includes(v)) return 'multiple_choice';
  if (['essay', 'tu luan'].includes(v)) return 'essay';
  return null;
}

/** "B"/"b" → 1; "2" (đếm từ 1) → 1; không hợp lệ → -1. */
function correctIndex(value: string): number {
  const v = value.trim();
  const letter = /^[a-fA-F]$/.exec(v);
  if (letter) return letter[0].toUpperCase().charCodeAt(0) - 65;
  const number = /^[1-6]$/.exec(v);
  return number ? Number(v) - 1 : -1;
}

function toNumber(value: string): number {
  return value.trim() === '' ? NaN : Number(value.replace(',', '.'));
}

const cellText = (cell: unknown): string =>
  (cell === null || cell === undefined ? '' : String(cell)).trim();

/** Bảng ô (dòng 1 là tiêu đề) → các dòng đã kiểm tra. Dùng chung cho CSV và Excel. */
export function rowsFromTable(table: readonly (readonly unknown[])[]): ImportRow[] {
  if (table.length === 0) return [];
  const columns = new Map<Field, number>();
  table[0].forEach((header, i) => {
    const field = fieldOfHeader(cellText(header));
    if (field && !columns.has(field)) columns.set(field, i);
  });

  const rows: ImportRow[] = [];
  table.slice(1).forEach((cells, i) => {
    if (cells.every((c) => cellText(c) === '')) return; // dòng trống ở cuối bảng
    const get = (field: Field) => {
      const index = columns.get(field);
      return index === undefined ? '' : cellText(cells[index]);
    };
    const errors: string[] = [];

    const type = questionType(get('type'));
    if (!type)
      errors.push('Loại câu hỏi phải là "multiple_choice" (trắc nghiệm) hoặc "essay" (tự luận)');
    const content = get('content');
    if (!content) errors.push('Thiếu nội dung câu hỏi');
    const points = toNumber(get('points'));
    if (!Number.isFinite(points) || points < 0) errors.push('Điểm phải là số từ 0 trở lên');
    const orderText = get('order');
    const order = orderText === '' ? undefined : Number(orderText);
    if (order !== undefined && (!Number.isInteger(order) || order < 1)) {
      errors.push('Thứ tự phải là số nguyên từ 1');
    }

    let options: { content: string; isCorrect: boolean }[] | undefined;
    if (type === 'multiple_choice') {
      const filled = OPTION_LETTERS.map((_, k) => [k, get(`option${k}`)] as const).filter(
        ([, text]) => text !== '',
      );
      const correct = correctIndex(get('correct'));
      if (filled.length < 2) errors.push('Câu trắc nghiệm cần ít nhất 2 lựa chọn');
      if (!filled.some(([k]) => k === correct)) {
        errors.push('Cột "correct" phải là chữ cái (A–F) của một lựa chọn có nội dung');
      }
      options = filled.map(([k, text]) => ({ content: text, isCorrect: k === correct }));
    }

    const valid = errors.length === 0 && type !== null;
    rows.push({
      label: `Dòng ${i + 2}`,
      errors,
      question: valid
        ? {
            type,
            content,
            points,
            ...(order !== undefined ? { order } : {}),
            ...(options ? { options } : {}),
          }
        : null,
      preview: { type: get('type'), content, points: get('points'), correct: get('correct') },
    });
  });
  return rows;
}

// ─── JSON ───────────────────────────────────────────────────────────────────

/** Chữ cái (A–F) của đáp án đúng để hiển thị; rỗng nếu không có. */
function correctLetter(options: { isCorrect: boolean }[] | undefined): string {
  const index = options?.findIndex((o) => o.isCorrect) ?? -1;
  return index >= 0 ? (OPTION_LETTERS[index] ?? '') : '';
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** JSON: mảng câu hỏi, hoặc `{ "questions": [...] }`. Mỗi câu đúng hình `CreateExamQuestionRequest` (order tuỳ chọn). */
export function rowsFromJson(text: string): ImportParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { rows: [], fatal: 'File không phải JSON hợp lệ.' };
  }
  const list = Array.isArray(json) ? json : isRecord(json) ? json['questions'] : null;
  if (!Array.isArray(list)) {
    return { rows: [], fatal: 'JSON phải là một mảng câu hỏi, hoặc { "questions": [...] }.' };
  }

  const rows = list.map((item, i): ImportRow => {
    const errors: string[] = [];
    const raw = isRecord(item) ? item : {};
    const type = typeof raw['type'] === 'string' ? questionType(raw['type']) : null;
    if (!type) errors.push('"type" phải là "multiple_choice" hoặc "essay"');
    const content = typeof raw['content'] === 'string' ? raw['content'].trim() : '';
    if (!content) errors.push('Thiếu nội dung câu hỏi ("content")');
    const points = typeof raw['points'] === 'number' ? raw['points'] : NaN;
    if (!Number.isFinite(points) || points < 0) errors.push('"points" phải là số từ 0 trở lên');
    const order = raw['order'];
    if (order !== undefined && (!Number.isInteger(order) || (order as number) < 1)) {
      errors.push('"order" phải là số nguyên từ 1');
    }

    let options: { content: string; isCorrect: boolean }[] | undefined;
    if (type === 'multiple_choice') {
      const list = Array.isArray(raw['options']) ? raw['options'] : [];
      options = list.flatMap((o) =>
        isRecord(o) && typeof o['content'] === 'string' && o['content'].trim()
          ? [{ content: o['content'].trim(), isCorrect: o['isCorrect'] === true }]
          : [],
      );
      if (options.length < 2) errors.push('Câu trắc nghiệm cần ít nhất 2 lựa chọn có nội dung');
      if (options.filter((o) => o.isCorrect).length !== 1) {
        errors.push('Câu trắc nghiệm phải có đúng 1 đáp án đúng ("isCorrect": true)');
      }
    }

    const valid = errors.length === 0 && type !== null;
    return {
      label: `Câu ${i + 1}`,
      errors,
      question: valid
        ? {
            type,
            content,
            points,
            ...(typeof order === 'number' ? { order } : {}),
            ...(options ? { options } : {}),
          }
        : null,
      preview: {
        type: String(raw['type'] ?? ''),
        content,
        points: String(raw['points'] ?? ''),
        correct: correctLetter(options),
      },
    };
  });
  return { rows, fatal: null };
}

// ─── File ───────────────────────────────────────────────────────────────────

const tooMany = (count: number): string | null =>
  count > MAX_IMPORT_QUESTIONS
    ? `File có ${count} câu — mỗi lần nhập tối đa ${MAX_IMPORT_QUESTIONS} câu. Hãy chia nhỏ file.`
    : null;

/** Đọc file .csv / .json / .xlsx do giáo viên chọn. Thư viện đọc Excel chỉ được nạp khi thật sự cần. */
export async function parseQuestionFile(file: File): Promise<ImportParseResult> {
  const name = file.name.toLowerCase();
  let result: ImportParseResult;
  try {
    if (name.endsWith('.json')) {
      result = rowsFromJson(await file.text());
    } else if (name.endsWith('.csv')) {
      result = { rows: rowsFromTable(parseCsvText(await file.text())), fatal: null };
    } else if (name.endsWith('.xlsx')) {
      const { readSheet } = await import('read-excel-file/universal');
      result = { rows: rowsFromTable(await readSheet(await file.arrayBuffer())), fatal: null };
    } else {
      return { rows: [], fatal: 'Chỉ hỗ trợ file .csv, .json hoặc .xlsx.' };
    }
  } catch {
    return { rows: [], fatal: 'Không đọc được file — file có thể bị hỏng hoặc sai định dạng.' };
  }
  const fatal = result.fatal ?? tooMany(result.rows.length);
  if (fatal) return { rows: [], fatal };
  if (result.rows.length === 0) return { rows: [], fatal: 'File không có câu hỏi nào.' };
  return result;
}

/** File CSV mẫu (kèm BOM để Excel mở đúng tiếng Việt). */
export function questionTemplateCsv(): string {
  const header = 'type,content,points,optionA,optionB,optionC,optionD,correct';
  const lines = [
    'multiple_choice,"Thủ đô của Việt Nam là?",5,Hà Nội,Đà Nẵng,Huế,Cần Thơ,A',
    'multiple_choice,"2 + 2 = ?",5,3,4,,,B',
    'essay,"Trình bày ngắn gọn về bản thân bằng tiếng Trung.",10,,,,,',
  ];
  return `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
}
