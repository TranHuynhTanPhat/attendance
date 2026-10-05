# Định dạng bài soạn (`lesson.json`) — phần mở rộng 2026-10-04

Bản này **bổ sung** schema của skill `soan-giao-trinh-hsk-website`; mọi trường mới đều **tuỳ chọn**, bài cũ (như `hsk3-l01`) vẫn nhập được nguyên xi. Mẫu thật: [`hsk3-l01/lesson.json`](hsk3-l01/lesson.json) (âm thanh theo khoá, câu nghe có `audio.key`). Các ví dụ ảnh/phần bên dưới lấy từ bản soạn `hsk2-l01` — thư mục này không còn trong `docs/`. Schema máy kiểm: `apps/api/src/lessons/schemas/hsk-lesson.schema.ts`; kiểu: `packages/shared-types/src/content.ts`.

## 1. Cấu trúc thư mục bài

```
docs/hsk2-l01/
├── lesson.json
├── words.json
├── slides.pptx                          ← một file .pptx duy nhất, đặt trực tiếp trong thư mục bài
├── hsk2-l01-listen-p1-q1.jpg            ← ảnh:  <id bài>-<khoá ảnh>.jpg   (đặt trực tiếp trong thư mục bài)
├── hsk2-l01-listen-p2-a.jpg
└── audio/
    ├── hsk2-l01-dialogue-p1.mp3         ← đoạn hội thoại: …-p<N>.mp3
    └── hsk2-l01-workbook-listening.mp3  ← bản ghi cấp bài:  …-<khoá âm thanh>.mp3
```

## 2. Ảnh theo khoá — `media.images[]`

```json
"media": { "images": [
  { "key": "listen-p1-q1", "url": "", "alt": "Nghe phần 1, câu 1: các cậu bé đang đá bóng" }
] }
```

- `key`: chữ thường, số, gạch ngang. File `<id bài>-<key>.<jpg|png|webp…>` trong thư mục bài **tự ghép** vào ảnh này khi nhập; `url` để `""` (server điền URL Cloudinary). `alt` được giữ nguyên.
- Bản soạn cũ ghi khoá ngay trong `alt` dạng `"listen-p1-q1: mô tả"` cũng được nhận (khoá = phần trước dấu `:`); khi nhập, server ghi `key` tường minh.
- File ảnh không khớp ảnh nào đã khai vẫn được tải lên và thêm vào `media.images` với `{ key, url }`.

## 3. Âm thanh cấp bài — `media.audio[]` (tên gợi ý hoặc khoá)

**Không cần khai `key`**: bản ghi được nhận tên gợi ý suy ra từ `kind` + `hanzi` + `title` (`deriveAudioAlias`) — `pronunciation` (ngữ âm giáo trình), `workbook-listening` ("Sách bài tập — Phần nghe", `一、听力`), `workbook-pronunciation` ("Sách bài tập — ngữ âm", `三、语音`), `reading`, `writing`, `classroom`; tiền tố `workbook-` khi tiêu đề có "Sách bài tập"/"Workbook" hoặc mục đánh số `一、`. Vậy `hsk2-l03-pronunciation.mp3`, `hsk2-l03-workbook-listening.mp3`, `hsk2-l03-workbook-pronunciation.mp3` tự ghép đúng bản ghi (không phân biệt hoa/thường, `_` ≡ `-`). Phần tên sau `<id bài>-` phải **đúng bằng** tên gợi ý (nên `…-workbook-pronunciation.mp3` không bị nhầm sang bản ghi `pronunciation`). Hai bản ghi ra cùng một tên thì tên đó bị bỏ (mơ hồ) — khai `key` hoặc dùng số `-t<N>`. File không theo cách nào ⇒ cảnh báo "không dùng", kèm danh sách tên dùng được cho bài đó.

**Nhiều bản ghi cùng loại** (vd HSK4: 3 bản ghi "Sách bài tập — Phần nghe 1/2/3"): file `…-workbook-listening-t1.mp3` … `-t3.mp3` ghép lần lượt theo thứ tự khai báo trong `media.audio` (đặt nhầm `-p1…p3` cũng ghép đúng nhóm, không đè lên `passage-p1…p3`). Khớp theo cặp (loại, số) chứ không chỉ lấy số cuối, nên `dialogue-p<k>`/`passage-p<k>` (đoạn hội thoại/đoạn văn, `passages[k-1]`) và `reading-t5` (số khe toàn cục, HSK3) không bị lẫn. Số vượt nhóm ⇒ lỗi; tên trần `…-workbook-listening.mp3` khi có nhiều bản ghi cùng loại ⇒ không ghép (mơ hồ).

Muốn đặt tên riêng thì khai `key`:

```json
{ "key": "workbook-listening", "url": null, "kind": "other",
  "hanzi": "一、听力", "title": { "vi": "Sách bài tập — Phần nghe", "en": "Workbook — Listening" } }
```

File `…-workbook-listening.mp3` (tên kết thúc bằng `-<key>` hoặc đúng bằng `<key>`) tự ghép vào bản ghi này — **không cần đánh số `-t<N>`**. Nhiều khoá cùng khớp thì lấy khoá dài nhất (`workbook-pronunciation` thắng `pronunciation` cho file `…-workbook-pronunciation.mp3`). Quy ước đánh số cũ (`-p<N>` cho đoạn hội thoại, `-t<N>` cho bản ghi khác) vẫn dùng được song song; file không theo cách nào thì chỉ bị cảnh báo "không dùng".

### 3b. Câu nghe của sách bài tập — file `-q<số câu>`

Không cần khai gì thêm trong `lesson.json`: câu nghe có nhãn đầu lời giải `[BT 听力 N]` (en: `[WB Listening N]`) tự nhận file `…-q<N>.mp3` — vd `hsk3-l02-workbook-q07.mp3` ↔ câu `[BT 听力 7]` (`q07` và `q7` như nhau). Server ghi URL vào `items[i].audio.fileUrl`; web ưu tiên phát file thật, `tts` vẫn là đường lùi. Mẫu: `hsk3-l01` (20 file `q01…q20` ↔ `l01-e10…e29`).

- File `-q<N>` mà bài có câu nghe nhãn nhưng không có số N ⇒ **lỗi** (không đoán bừa); bài không có câu nghe nhãn nào ⇒ chỉ cảnh báo "không dùng". Hai câu nghe cùng nhãn ⇒ lỗi.
- Muốn tên file tự do hơn thì khai `listen.audio.key` (vd `"workbook-q01"`) và đặt `…-workbook-q01.mp3`; khoá phải duy nhất trong bài.
- Khe này không tham gia đánh số `-t<N>`. Khe khai mà chưa có file thì được phép (soạn dở).
- Mới chỉ có nhãn `听力` (nghe). Nhãn ngữ âm `[BT 语音 N]` chưa có quy ước file riêng.

## 4. Bài tập có ảnh — `image` ở câu và lựa chọn

```json
{ "id": "l01-e10", "type": "listen", "image": "listen-p1-q1", "options": [ … ] }
{ "id": "l01-e15", "type": "listen", "options": [ { "id": "a", "text": "A. con mèo", "image": "listen-p2-a" }, … ] }
```

- `image` ở **câu** (mọi dạng): ảnh đề bài hiện phía trên câu hỏi.
- `image` ở **lựa chọn** (`mc`, `listen`): lựa chọn hiện thành ô ảnh có huy hiệu A–F. Chữ "A. " ghi sẵn ở đầu `text` được tự lược (huy hiệu đã hiện chữ cái).
- Khoá phải có trong `media.images` — không thì **lỗi** khi nhập. Ảnh khai rồi nhưng chưa có file/URL: chỉ **cảnh báo**, câu vẫn làm được bằng chữ.

## 5. Chia bài tập thành các phần — `exercises.sections[]`

Theo cấu trúc sách bài tập (Nghe phần 1/2/3, Đọc phần 1…). `items` vẫn là **một danh sách phẳng** (id bài tập bền vững cho tiến độ); `sections` chỉ nhóm lại:

```json
{ "id": "l01-exercises", "type": "exercises",
  "sections": [{
    "id": "l01-s3",
    "title": { "vi": "Nghe · Phần 2", "en": "Listening · Part 2" },
    "skill": "listening",
    "instructions": { "vi": "Nghe đoạn hội thoại ngắn rồi chọn hình phù hợp.", "en": "…" },
    "itemIds": ["l01-e15", "l01-e16", "l01-e17", "l01-e18", "l01-e19"],
    "audioKey": "workbook-listening"
  }],
  "items": [ … ] }
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `id` | ✔ | `l<NN>-s<N>`, duy nhất trong bài |
| `title` | ✔ | `{vi, en}` — tên phần |
| `itemIds` | ✔ | id bài tập thuộc phần, theo thứ tự làm bài; mỗi bài tập thuộc **tối đa một** phần |
| `instructions` | | đề bài chung của cả phần |
| `skill` | | `reading`/`listening`/`writing`/`speaking`/`grammar` — hiện biểu tượng ở thẻ phần |
| `images` | | khoá ảnh hiện làm "bảng hình" dùng chung phía trên các câu (vd `["hanzi-p2-all"]` — hình ghép đồ ăn uống ở phần nối chữ Hán) |
| `audioKey` | | khoá `media.audio[].key` — hiện trình phát nghe cả phần |

Kiểm tra khi nhập (`crossCheckLesson`): `itemIds` có thật và không lặp/không thuộc hai phần, `images`/`audioKey` trỏ tới khoá đã khai (lỗi); bài tập chưa thuộc phần nào chỉ bị cảnh báo.

## 6. Hiển thị trên web

Thẻ phần (tên + `Câu n/N của phần` + đề bài + bảng hình + trình phát) hiện phía trên câu hỏi; ảnh đề bài của câu ở dưới thẻ; lựa chọn có ảnh xếp lưới 2–3 cột. Màn kết quả có thêm "Kết quả theo phần". Bài không khai `sections` hiển thị như cũ.

## 7. Phiên bản HSK — `version` (2026-10-05)

HSK có hai chuẩn: **3.0** (9 band, mặc định) và **2.0** (6 cấp). Mỗi bài/từ thuộc đúng một phiên bản; học sinh chọn phiên bản ở Lộ trình / Luyện tập / Cài đặt.

```json
{ "schemaVersion": 1, "id": "hsk3-v2-l01", "version": "2.0", "band": 3, "order": 1, … }
```

- `version` (tuỳ chọn): `"3.0"` hoặc `"2.0"`; **vắng ⇒ 3.0**, nên mọi bài đã soạn (`hsk3-l01`…) nhập nguyên xi và id không đổi (tiến độ/SRS khoá theo id nên không mất).
- **Id bài**: 3.0 giữ dạng cũ `hsk<band>-l<nn>`; 2.0 là `hsk<band>-v2-l<nn>` (vd `hsk1-v2-l01`). `crossCheckLesson` bắt id không khớp `version`/`band`/`order` và báo id đúng. Tên thư mục bài, tiền tố file mp3/ảnh (`<id>-…`) và thư mục Cloudinary đều theo id này.
- **Band**: HSK 2.0 chỉ có band 1–6 (bài/từ khai band 7–9 ở 2.0 ⇒ lỗi). `(version, band, order)` là duy nhất — HSK 2.0 và 3.0 cùng có "band 1, bài 1".
- **Từ vựng**: `words.json` có thể khai `version` (vắng ⇒ thừa hưởng phiên bản của bài đang nhập; khai khác bài ⇒ lỗi). **Id từ (`w-…`) là duy nhất toàn hệ thống**, một id chỉ thuộc một phiên bản: nhập bài 2.0 mà `w-nihao` đã thuộc 3.0 trong CSDL ⇒ **lỗi** (không ghi đè ngầm vì `band` của hai chuẩn khác nhau) — đặt id riêng cho bản 2.0, vd `w-v2-nihao`. Dùng lại từ đã có cùng phiên bản thì bình thường.
- API ghi `version` tường minh vào `lessons.content` lúc commit nên `lesson.json` trả về có trường này.

