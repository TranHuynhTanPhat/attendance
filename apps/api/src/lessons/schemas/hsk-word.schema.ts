/* Sinh từ hsk-word.schema.json của skill soan-giao-trinh-hsk-website — sửa schema ở nguồn rồi sinh lại. */
export const wordSchema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'HSK Word',
  description:
    "Bổ sung theo yêu cầu ban đầu: HSK Lesson schema chỉ tham chiếu wordIds mà không định nghĩa thực thể từ vựng, nên đây là schema riêng cho bảng/collection 'words' — độc lập, không cần resolver để đọc chung với hsk-lesson.schema.json.",
  type: 'object',
  required: ['id', 'hanzi', 'pinyin', 'band', 'meaning'],
  properties: {
    id: {
      type: 'string',
      pattern: '^w-.+$',
      description:
        "Khớp đúng pattern wordIds trong hsk-lesson.schema.json, ví dụ 'w-nihao'",
    },
    version: {
      type: 'string',
      enum: ['3.0', '2.0'],
      description:
        'HSK standard version that `band` refers to; absent means 3.0 (or the version of the lesson being imported)',
    },
    hanzi: {
      type: 'string',
    },
    pinyin: {
      type: 'string',
    },
    band: {
      type: 'integer',
      minimum: 1,
      maximum: 9,
      description:
        'Band từ vựng được giới thiệu lần đầu (không phải band của bài học đang dùng lại từ này)',
    },
    partOfSpeech: {
      type: 'string',
      enum: [
        'noun',
        'verb',
        'adjective',
        'adverb',
        'pronoun',
        'particle',
        'measure',
        'phrase',
        'preposition',
        'conjunction',
        'numeral',
      ],
    },
    meaning: {
      type: 'object',
      required: ['vi', 'en'],
      properties: {
        vi: {
          type: 'string',
        },
        en: {
          type: 'string',
        },
      },
    },
    example: {
      type: 'object',
      description:
        'Tuỳ chọn — một câu ví dụ ngắn dùng từ này, để website hiển thị ngữ cảnh khi tra từ',
      required: ['hanzi', 'pinyin', 'meaning'],
      properties: {
        hanzi: {
          type: 'string',
        },
        pinyin: {
          type: 'string',
        },
        meaning: {
          type: 'object',
          required: ['vi', 'en'],
          properties: {
            vi: {
              type: 'string',
            },
            en: {
              type: 'string',
            },
          },
        },
      },
    },
    audioUrl: {
      type: ['string', 'null'],
      description:
        'URL Cloudinary của file phát âm — null cho tới khi có pipeline TTS/thu âm riêng tạo ra file thật, vì skill không tự tạo audio.',
    },
    radicals: {
      type: 'array',
      items: {
        type: 'string',
      },
      description:
        'Bộ thủ/thành phần cấu tạo chữ Hán (VD 你 → ["亻","尔"]), tuỳ chọn. Chỉ điền khi chắc chắn đúng — bỏ trống field này (không suy đoán) nếu không tự tin, vì dữ liệu sai còn hại hơn thiếu dữ liệu.',
    },
  },
} as const;
