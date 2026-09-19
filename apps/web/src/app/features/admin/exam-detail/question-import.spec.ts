import {
  normalize,
  parseCsvText,
  parseQuestionFile,
  questionTemplateCsv,
  rowsFromJson,
  rowsFromTable,
} from './question-import';

const csvFile = (text: string, name = 'cau-hoi.csv') =>
  new File([text], name, { type: 'text/csv' });

describe('normalize', () => {
  it('bỏ dấu tiếng Việt, chữ thường', () => {
    expect(normalize('  Đáp Án ĐÚNG ')).toBe('dap an dung');
    expect(normalize('Trắc nghiệm')).toBe('trac nghiem');
  });
});

describe('parseCsvText', () => {
  it('tách cột theo dấu phẩy, bỏ BOM và CRLF', () => {
    expect(parseCsvText('\uFEFFa,b,c\r\n1,2,3\r\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('nhận CSV dùng dấu chấm phẩy (Excel tiếng Việt) và tab', () => {
    expect(parseCsvText('a;b;c\n1;2;3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
    expect(parseCsvText('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('ô trong ngoặc kép có thể chứa dấu phân cách, xuống dòng và "" (một dấu ngoặc kép)', () => {
    expect(parseCsvText('a,b\n"x, y","dòng 1\ndòng 2 ""trích"""')).toEqual([
      ['a', 'b'],
      ['x, y', 'dòng 1\ndòng 2 "trích"'],
    ]);
  });

  it('dòng cuối không có ký tự xuống dòng vẫn được đọc; file rỗng → không có dòng', () => {
    expect(parseCsvText('a,b\n1,2')).toHaveLength(2);
    expect(parseCsvText('')).toEqual([]);
  });
});

describe('rowsFromTable', () => {
  const header = ['type', 'content', 'points', 'optionA', 'optionB', 'optionC', 'correct'];

  it('câu trắc nghiệm hợp lệ → đúng 1 đáp án đúng theo chữ cái (không phân biệt hoa/thường)', () => {
    const [row] = rowsFromTable([header, ['multiple_choice', '1+1?', '5', '1', '2', '', 'b']]);
    expect(row.errors).toEqual([]);
    expect(row.question).toEqual({
      type: 'multiple_choice',
      content: '1+1?',
      points: 5,
      options: [
        { content: '1', isCorrect: false },
        { content: '2', isCorrect: true },
      ],
    });
  });

  it('tiêu đề và loại câu hỏi gõ tiếng Việt có dấu vẫn nhận; điểm dùng dấu phẩy thập phân', () => {
    const table = [
      ['Loại', 'Nội dung', 'Điểm', 'Đáp án A', 'Đáp án B', 'Đáp án đúng'],
      ['Trắc nghiệm', 'Q', '2,5', 'x', 'y', '1'],
    ];
    const [row] = rowsFromTable(table);
    expect(row.errors).toEqual([]);
    expect(row.question).toMatchObject({ type: 'multiple_choice', points: 2.5 });
    // "1" = đáp án thứ nhất (đếm từ 1)
    expect(row.question?.options?.[0].isCorrect).toBe(true);
  });

  it('câu tự luận không cần đáp án', () => {
    const [row] = rowsFromTable([header, ['essay', 'Viết', '10', '', '', '', '']]);
    expect(row.errors).toEqual([]);
    expect(row.question).toEqual({ type: 'essay', content: 'Viết', points: 10 });
  });

  it('giữ order tường minh; order sai bị báo lỗi', () => {
    const table = [
      [...header, 'order'],
      ['essay', 'A', '1', '', '', '', '', '7'],
      ['essay', 'B', '1', '', '', '', '', '0'],
    ];
    const rows = rowsFromTable(table);
    expect(rows[0].question).toMatchObject({ order: 7 });
    expect(rows[1].errors.join()).toContain('Thứ tự');
  });

  it('báo lỗi đúng dòng (dòng 1 là tiêu đề) và liệt kê MỌI lỗi của dòng đó', () => {
    const rows = rowsFromTable([
      header,
      ['multiple_choice', 'OK', '1', 'a', 'b', '', 'A'],
      ['khac', '', 'abc', 'a', '', '', 'Z'],
    ]);
    expect(rows[0].question).not.toBeNull();
    expect(rows[1].label).toBe('Dòng 3');
    expect(rows[1].question).toBeNull();
    expect(rows[1].errors.length).toBeGreaterThanOrEqual(3);
  });

  it.each([
    ['chỉ 1 lựa chọn', ['multiple_choice', 'Q', '1', 'a', '', '', 'A'], 'ít nhất 2 lựa chọn'],
    ['đáp án đúng trỏ vào ô trống', ['multiple_choice', 'Q', '1', 'a', 'b', '', 'C'], 'correct'],
    ['thiếu cột đáp án đúng', ['multiple_choice', 'Q', '1', 'a', 'b', '', ''], 'correct'],
    ['điểm âm', ['essay', 'Q', '-1', '', '', '', ''], 'Điểm'],
    ['thiếu nội dung', ['essay', ' ', '1', '', '', '', ''], 'nội dung'],
  ])('lỗi: %s', (_name, cells, message) => {
    const [row] = rowsFromTable([header, cells]);
    expect(row.question).toBeNull();
    expect(row.errors.join(' ')).toContain(message);
  });

  it('bỏ qua dòng trống ở cuối; ô Excel dạng số được ép thành chuỗi', () => {
    const rows = rowsFromTable([
      header,
      ['multiple_choice', 'Q', 5, 1, 2, null, 'B'],
      [null, '', '', '', '', '', ''],
      ['', '', '', '', '', '', ''],
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].question?.points).toBe(5);
    expect(rows[0].question?.options?.map((o) => o.content)).toEqual(['1', '2']);
  });

  it('bảng chỉ có tiêu đề hoặc rỗng → không có dòng nào', () => {
    expect(rowsFromTable([])).toEqual([]);
    expect(rowsFromTable([header])).toEqual([]);
  });
});

describe('rowsFromJson', () => {
  const good = {
    type: 'multiple_choice',
    content: 'Q',
    points: 2,
    options: [
      { content: 'a', isCorrect: false },
      { content: 'b', isCorrect: true },
    ],
  };

  it('nhận mảng trực tiếp và dạng { questions: [...] }', () => {
    expect(rowsFromJson(JSON.stringify([good])).rows[0].question).toMatchObject({ content: 'Q' });
    expect(rowsFromJson(JSON.stringify({ questions: [good] })).rows).toHaveLength(1);
  });

  it('JSON hỏng hoặc sai hình → fatal', () => {
    expect(rowsFromJson('{không phải json').fatal).toContain('JSON hợp lệ');
    expect(rowsFromJson('{"a":1}').fatal).toContain('mảng');
    expect(rowsFromJson('"chuỗi"').fatal).toContain('mảng');
  });

  it('kiểm tra từng câu theo cùng luật (đúng 1 đáp án đúng, ≥ 2 lựa chọn, điểm là số)', () => {
    const rows = rowsFromJson(
      JSON.stringify([
        good,
        {
          ...good,
          options: [
            { content: 'a', isCorrect: true },
            { content: 'b', isCorrect: true },
          ],
        },
        { ...good, options: [{ content: 'a', isCorrect: true }] },
        { ...good, points: '5' },
        { type: 'essay', content: 'Viết', points: 3 },
        'không phải object',
      ]),
    ).rows;
    expect(rows.map((r) => r.question !== null)).toEqual([true, false, false, false, true, false]);
    expect(rows[1].label).toBe('Câu 2');
    expect(rows[1].errors.join()).toContain('đúng 1 đáp án đúng');
    expect(rows[0].preview.correct).toBe('B');
  });
});

describe('parseQuestionFile', () => {
  it('đọc CSV, trả các dòng đã kiểm tra', async () => {
    const result = await parseQuestionFile(
      csvFile('type,content,points,optionA,optionB,correct\nmultiple_choice,Q,1,a,b,A\n'),
    );
    expect(result.fatal).toBeNull();
    expect(result.rows).toHaveLength(1);
  });

  it('đuôi lạ → fatal; file không có câu nào → fatal', async () => {
    expect((await parseQuestionFile(csvFile('x', 'a.txt'))).fatal).toContain('.csv');
    expect((await parseQuestionFile(csvFile('type,content,points\n'))).fatal).toContain(
      'không có câu hỏi',
    );
  });

  it('quá 200 câu → fatal (khớp giới hạn của API)', async () => {
    const lines = Array.from({ length: 201 }, () => 'essay,Q,1').join('\n');
    const result = await parseQuestionFile(csvFile(`type,content,points\n${lines}`));
    expect(result.fatal).toContain('200');
    expect(result.rows).toEqual([]);
  });

  it('file .xlsx không phải xlsx thật → fatal thân thiện, không ném lỗi', async () => {
    const result = await parseQuestionFile(new File(['không phải zip'], 'a.xlsx'));
    expect(result.fatal).toContain('Không đọc được file');
  });

  it('file mẫu tải về đọc lại được và MỌI dòng đều hợp lệ', async () => {
    const result = await parseQuestionFile(csvFile(questionTemplateCsv()));
    expect(result.fatal).toBeNull();
    expect(result.rows.length).toBeGreaterThanOrEqual(3);
    expect(result.rows.every((r) => r.question !== null)).toBe(true);
  });
});
