/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call -- thân phản hồi supertest có kiểu any */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { CloudinaryService } from '../src/cloudinary/cloudinary.service';
import { User, UserRole } from '../src/users/user.entity';
import { exampleLesson, exampleWords } from '../src/lessons/fixtures/load';

/**
 * Chạy trên Postgres THẬT (bỏ qua nếu không đặt E2E_DATABASE_URL trỏ localhost) với Cloudinary giả.
 * `E2E_DATABASE_URL=postgresql://postgres@127.0.0.1:54330/hsk_test bunx jest --config ./test/jest-e2e.json lessons-import`
 */
const url = process.env.E2E_DATABASE_URL;
const describeDb =
  url && /(127\.0\.0\.1|localhost)/.test(url) ? describe : describe.skip;

describeDb('import bài HSK (e2e, Cloudinary giả)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let admin: string;
  let student: string;
  let studentId: string;
  const destroyed: string[] = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.JWT_SECRET = 'e2e-secret';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CloudinaryService)
      .useValue({
        upload: (_b: Buffer, publicId: string, folder: string) => {
          const resourceType = /\.pptx$/.test(publicId) ? 'raw' : 'video';
          return Promise.resolve({
            url: `https://res.cloudinary.com/fake/${resourceType}/upload/${folder}/${publicId}`,
            publicId: `${folder}/${publicId}`,
            resourceType,
          });
        },
        isOwnAsset: (u: string) =>
          u.startsWith('https://res.cloudinary.com/fake/'),
        destroy: (publicId: string) => {
          destroyed.push(publicId);
          return Promise.resolve();
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    ds = app.get(DataSource);
    await ds.query(
      'DELETE FROM lesson_assets; DELETE FROM lessons; DELETE FROM words;',
    );
    const users = ds.getRepository(User);
    const mk = async (email: string, role: UserRole) =>
      users.save(users.create({ email, password: 'x', fullName: email, role }));
    const jwt = new JwtService({ secret: 'e2e-secret' });
    const a = await mk(`admin-${Date.now()}@e2e.test`, UserRole.ADMIN);
    const s = await mk(`student-${Date.now()}@e2e.test`, UserRole.STUDENT);
    admin = jwt.sign({ sub: a.id, email: a.email, role: a.role });
    student = jwt.sign({ sub: s.id, email: s.email, role: s.role });
    studentId = s.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  // Fixture có 2 đoạn hội thoại (p1, p2) + 1 media.audio → khe audio là p1, p2, t3 (xem `audio-filename.ts`).
  const lesson = exampleLesson();
  const dir = lesson.id;
  const files = [
    { path: `${dir}/lesson.json`, size: 100 },
    { path: `${dir}/slides.pptx`, size: 4000 },
    { path: `${dir}/audio/hsk1-l01-dialogue-p1.mp3`, size: 900 },
    { path: `${dir}/audio/hsk1-l01-pinyin-t3.mp3`, size: 900 },
    { path: `${dir}/audio/spare.mp3`, size: 900 },
  ];
  const bundle = () => ({
    lesson,
    words: exampleWords(),
    lessonDir: dir,
    files,
  });
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const http = () => request(app.getHttpServer());
  const post = (path: string, token = admin) =>
    http().post(`/api/v1/content/admin/${path}`).set(auth(token));

  /** Đúng luồng của giao diện: plan cho biết đích Cloudinary, rồi tải từng file lên đích đó. */
  const uploadAll = async (b: object = bundle()) => {
    const plan = (await post('import/plan').send(b).expect(201)).body;
    const uploaded: Record<string, unknown> = {};
    for (const item of plan.uploads as {
      path: string;
      kind: string;
      folder: string;
      name: string;
    }[]) {
      const res = await post('import/files')
        .field('lessonId', lesson.id)
        .field('kind', item.kind)
        .field('folder', item.folder)
        .field('name', item.name)
        .attach('file', Buffer.from(`content-${item.name}`), {
          filename: item.path.split('/').pop()!,
          contentType:
            item.kind === 'pptx'
              ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
              : 'audio/mpeg',
        })
        .expect(201);
      uploaded[item.path] = res.body;
    }
    return uploaded;
  };

  it('học sinh không được import', async () => {
    await post('import/plan', student).send(bundle()).expect(403);
  });

  it('plan: hợp lệ, đích Cloudinary theo cloudinaryFolder, cảnh báo file dư', async () => {
    const { body } = await post('import/plan').send(bundle()).expect(201);
    expect(body.ok).toBe(true);
    expect(
      body.uploads
        .map((u: { folder: string; name: string }) => `${u.folder}/${u.name}`)
        .sort(),
    ).toEqual([
      `hsk-lessons/${lesson.id}/audio/hsk1-l01-dialogue-p1`,
      `hsk-lessons/${lesson.id}/audio/hsk1-l01-pinyin-t3`,
      `hsk-lessons/${lesson.id}/slides.pptx`,
    ]);
    expect(body.unusedFiles).toEqual([`${dir}/audio/spare.mp3`]);
    expect(body.newWords.length).toBe(exampleWords().length);
    // 3 khe (2 đoạn hội thoại + 1 media.audio) nhưng chỉ 2 file — đoạn thứ 2 không có audio, đó là bình thường
    // (không phải lỗi): thiếu file không còn là điều "khai báo rồi thiếu" như audio-map cũ, chỉ đơn giản là không khớp.
    expect([body.audioEntries, body.audioMatched]).toEqual([3, 2]);
  });

  it('plan: lỗi khi wordId không có trong words.json/all-words.json', async () => {
    const bad = { ...bundle(), words: [] };
    const { body } = await post('import/plan').send(bad).expect(201);
    expect(body.ok).toBe(false);
    const messages = body.issues
      .map((i: { message: string }) => i.message)
      .join('\n');
    expect(messages).toMatch(/không có trong words/);
  });

  it('plan: đặt sai số/chữ cái trong tên file audio là LỖI (không đoán bừa)', async () => {
    const wrongNumber = {
      ...bundle(),
      files: [
        ...files,
        { path: `${dir}/audio/hsk1-l01-extra-t9.mp3`, size: 900 },
      ],
    };
    const r1 = await post('import/plan').send(wrongNumber).expect(201);
    expect(r1.body.ok).toBe(false);
    expect(
      r1.body.issues.map((i: { message: string }) => i.message).join('\n'),
    ).toMatch(/vượt quá tổng số khe/);

    const wrongLetter = {
      ...bundle(),
      files: files.map((f) =>
        f.path.endsWith('pinyin-t3.mp3')
          ? { ...f, path: f.path.replace('t3', 'p3') }
          : f,
      ),
    };
    const r2 = await post('import/plan').send(wrongLetter).expect(201);
    expect(r2.body.ok).toBe(false);
    expect(
      r2.body.issues.map((i: { message: string }) => i.message).join('\n'),
    ).toMatch(/không phải "p3"/);
  });

  it('files: từ chối thư mục ngoài hsk-lessons/', async () => {
    await post('import/files')
      .field('lessonId', lesson.id)
      .field('kind', 'audio')
      .field('folder', 'other/place')
      .field('name', 'x')
      .attach('file', Buffer.from('x'), {
        filename: 'x.mp3',
        contentType: 'audio/mpeg',
      })
      .expect(400);
  });

  it('commit: từ chối khi chưa tải file, URL lạ hoặc đích sai', async () => {
    await post('import/commit')
      .send({ ...bundle(), uploaded: {} })
      .expect(400);
    const uploaded = await uploadAll();
    (uploaded[`${dir}/slides.pptx`] as { url: string }).url =
      'https://evil.example/x.pptx';
    await post('import/commit')
      .send({ ...bundle(), uploaded })
      .expect(400);
    const wrongTarget = await uploadAll();
    (
      wrongTarget[`${dir}/audio/hsk1-l01-dialogue-p1.mp3`] as {
        publicId: string;
      }
    ).publicId = 'hsk-lessons/other/x';
    await post('import/commit')
      .send({ ...bundle(), uploaded: wrongTarget })
      .expect(400);
  });

  let firstContent: unknown;
  it('commit: ghi bài nháp, điền media (pptx + bản ghi âm) vào lesson', async () => {
    const uploaded = await uploadAll();
    const { body } = await post('import/commit')
      .send({ ...bundle(), uploaded })
      .expect(201);
    expect(body.status).toBe('draft');
    expect(body.wordsCreated).toBe(exampleWords().length);
    expect(body.lesson.media.pptxUrl).toMatch(
      /hsk-lessons\/hsk1-l01\/slides\.pptx$/,
    );
    // URL ghi đúng chỗ theo tên file (xem audio-filename.ts), phần còn lại của lesson.json giữ nguyên
    const dialogue = body.lesson.blocks.find(
      (b: { type: string }) => b.type === 'dialogue',
    );
    expect(dialogue.passages[0].audioUrl).toMatch(
      /hsk-lessons\/hsk1-l01\/audio\/hsk1-l01-dialogue-p1$/,
    );
    expect(dialogue.passages[1].audioUrl).toBeNull();
    expect(body.lesson.media.audio[0].url).toMatch(/hsk1-l01-pinyin-t3$/);
    expect(body.lesson.media.audio[0].kind).toBe('pronunciation');
    const [row] = await ds.query(
      'SELECT content, status FROM lessons WHERE id = $1',
      [lesson.id],
    );
    expect(row.content.media).toEqual(body.lesson.media);
    firstContent = row.content;
    const [{ n }] = await ds.query(
      'SELECT count(*)::int AS n FROM lesson_assets WHERE lesson_id = $1',
      [lesson.id],
    );
    expect(n).toBe(3);
  });

  it('học sinh chỉ thấy bài đã đăng; admin xem trước được bản nháp', async () => {
    await http()
      .get(`/api/v1/content/lessons/${lesson.id}`)
      .set(auth(student))
      .expect(404);
    await http()
      .get(`/api/v1/content/lessons/${lesson.id}?preview=true`)
      .set(auth(student))
      .expect(404);
    const { body } = await http()
      .get(`/api/v1/content/lessons/${lesson.id}?preview=true`)
      .set(auth(admin))
      .expect(200);
    expect(body.media.audio[0].url).toMatch(/hsk1-l01-pinyin-t3$/);
    expect(
      (await http().get('/api/v1/content/index').set(auth(student)).expect(200))
        .body.levels,
    ).toEqual([]);
  });

  it('đăng bài → học sinh CHƯA thấy cho tới khi admin mở bài cho lớp của học sinh; từ tra được', async () => {
    await http()
      .patch(`/api/v1/content/admin/lessons/${lesson.id}/status`)
      .set(auth(admin))
      .send({ status: 'published' })
      .expect(200);
    const hidden = await http()
      .get('/api/v1/content/index')
      .set(auth(student))
      .expect(200);
    expect(hidden.body.levels).toEqual([]);
    await http()
      .get(`/api/v1/content/lessons/${lesson.id}`)
      .set(auth(student))
      .expect(404);

    // Tạo lớp, thêm học sinh, mở bài cho lớp (đúng luồng của admin)
    const cls = await http()
      .post('/api/v1/classes')
      .set(auth(admin))
      .send({ name: `Lớp e2e ${Date.now()}` })
      .expect(201);
    await http()
      .post(`/api/v1/classes/${cls.body.id}/students`)
      .set(auth(admin))
      .send({ userIds: [studentId] })
      .expect(201);
    await http()
      .post(`/api/v1/content/admin/lessons/${lesson.id}/open`)
      .set(auth(admin))
      .send({ classId: cls.body.id })
      .expect(201);

    const { body } = await http()
      .get('/api/v1/content/index')
      .set(auth(student))
      .expect(200);
    expect(body.levels[0].lessons[0]).toMatchObject({
      id: lesson.id,
      hasSlides: true,
      status: 'published',
    });
    const first = exampleWords()[0];
    const words = await http()
      .get(`/api/v1/content/words?ids=${first.id}`)
      .set(auth(student))
      .expect(200);
    expect(words.body[0].id).toBe(first.id);
  });

  it('từ có radicals (mảng chuỗi, ngoài schema) được lưu và trả về', async () => {
    const withRadicals = {
      ...exampleWords()[0],
      id: 'w-radical-test',
      radicals: ['亻', '尔'],
    };
    const wordLesson = structuredClone(lesson);
    wordLesson.blocks = wordLesson.blocks.map((b) =>
      b.type === 'vocabulary'
        ? { ...b, wordIds: [...b.wordIds, 'w-radical-test'] }
        : b,
    );
    const b = {
      ...bundle(),
      lesson: wordLesson,
      words: [...exampleWords(), withRadicals],
    };
    const uploaded = await uploadAll(b);
    await post('import/commit')
      .send({ ...b, uploaded })
      .expect(201);
    const res = await http()
      .get('/api/v1/content/words?ids=w-radical-test')
      .set(auth(student))
      .expect(200);
    expect(res.body[0].radicals).toEqual(['亻', '尔']);
  });

  it('import lại: idempotent với gói cũ, không tạo từ/asset trùng', async () => {
    // Từ vừa ghi (jsonb đổi thứ tự khoá) phải được nhận là GIỐNG HỆT, không báo "khác bản cũ"
    const replan = await post('import/plan').send(bundle()).expect(201);
    expect(replan.body.changedWords).toEqual([]);
    expect(replan.body.newWords).toEqual([]);
    expect(replan.body.existingWords.length).toBeGreaterThan(0);
    await post('import/commit')
      .send({ ...bundle(), uploaded: await uploadAll() })
      .expect(201)
      .then(({ body }) => {
        expect(body.status).toBe('published');
      });
    const [{ n }] = await ds.query(
      'SELECT count(*)::int AS n FROM lesson_assets WHERE lesson_id = $1',
      [lesson.id],
    );
    expect(n).toBe(3);
    expect(destroyed).toEqual([]); // cùng đích ⇒ asset cũ vẫn được dùng, không xoá
    const [row] = await ds.query('SELECT content FROM lessons WHERE id = $1', [
      lesson.id,
    ]);
    expect(row.content.media).toEqual(
      (firstContent as { media: unknown }).media,
    );
  });

  it('bài đã đăng mà bản mới làm mất id → bị chặn, trừ force', async () => {
    const trimmed = structuredClone(lesson);
    trimmed.blocks = trimmed.blocks.filter((b) => b.type !== 'writing');
    const b = { ...bundle(), lesson: trimmed };
    const plan = await post('import/plan').send(b).expect(201);
    expect(plan.body.ok).toBe(false);
    expect(plan.body.removedIds.length).toBeGreaterThan(0);
    const forced = await post('import/plan')
      .send({ ...b, force: true })
      .expect(201);
    expect(forced.body.ok).toBe(true);
  });

  it('xoá bài đã đăng cần force; xoá xong dọn asset Cloudinary', async () => {
    await http()
      .delete(`/api/v1/content/admin/lessons/${lesson.id}`)
      .set(auth(admin))
      .expect(409);
    await http()
      .delete(`/api/v1/content/admin/lessons/${lesson.id}?force=true`)
      .set(auth(admin))
      .expect(200);
    expect(destroyed.length).toBe(3); // 2 bản ghi âm + pptx
    await http()
      .get(`/api/v1/content/lessons/${lesson.id}?preview=true`)
      .set(auth(admin))
      .expect(404);
  });
});
