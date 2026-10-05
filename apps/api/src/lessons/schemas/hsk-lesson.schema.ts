/*
 * Sinh từ hsk-lesson.schema.json của skill soan-giao-trinh-hsk-website — sửa schema ở nguồn rồi sinh lại.
 * MỞ RỘNG 2026-10-04 (tuỳ chọn, bài cũ vẫn hợp lệ — xem docs/dinh-dang-bai-soan.md): `media.images[].key`,
 * `media.audio[].key`, `exercisesBlock.sections`, `image` ở bài tập và lựa chọn. Bản của skill chưa có các trường này.
 * MỞ RỘNG 2026-10-05: `version` ("3.0" | "2.0", vắng ⇒ 3.0) + id dạng `hsk<band>-v2-l<nn>` cho HSK 2.0.
 */
/** Khoá ngắn tham chiếu ảnh/âm thanh: chữ thường, số, gạch ngang (`listen-p2-a`). */
const KEY_PATTERN = '^[a-z0-9]+(-[a-z0-9]+)*$';

export const lessonSchema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'HSK Lesson',
  type: 'object',
  required: [
    'schemaVersion',
    'id',
    'band',
    'order',
    'title',
    'summary',
    'blocks',
  ],
  properties: {
    schemaVersion: {
      type: 'integer',
      description: 'Schema version for migrations',
    },
    id: {
      type: 'string',
      pattern: '^hsk\\d+(-v2)?-l\\d+$',
      description:
        "Unique lesson identifier (e.g., 'hsk1-l01' for HSK 3.0, 'hsk1-v2-l01' for HSK 2.0)",
    },
    version: {
      type: 'string',
      enum: ['3.0', '2.0'],
      description: 'HSK standard version; absent means 3.0',
    },
    band: {
      type: 'integer',
      minimum: 1,
      maximum: 9,
      description: 'HSK band (1-9; HSK 2.0 only has 1-6)',
    },
    order: {
      type: 'integer',
      minimum: 1,
      description: 'Lesson order within the band',
    },
    title: {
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
    summary: {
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
    blocks: {
      type: 'array',
      minItems: 1,
      items: {
        oneOf: [
          {
            $ref: '#/definitions/vocabularyBlock',
          },
          {
            $ref: '#/definitions/grammarBlock',
          },
          {
            $ref: '#/definitions/dialogueBlock',
          },
          {
            $ref: '#/definitions/writingBlock',
          },
          {
            $ref: '#/definitions/exercisesBlock',
          },
        ],
      },
    },
    media: {
      type: 'object',
      description:
        "Optional attachment URLs (uploaded to Cloudinary by the caller after schema generation) — added to hold what the original spec had no field for; not in the top-level 'required' list, so existing consumers are unaffected.",
      properties: {
        pptxUrl: {
          type: ['string', 'null'],
        },
        images: {
          type: 'array',
          items: {
            type: 'object',
            required: ['url'],
            properties: {
              url: {
                type: 'string',
              },
              alt: {
                type: 'string',
              },
              key: {
                type: 'string',
                pattern: KEY_PATTERN,
                description:
                  'Tên định danh ảnh (vd listen-p2-a): bài tập/phần tham chiếu ảnh theo khoá này; file <id>-<key>.jpg trong thư mục bài tự ghép vào.',
              },
            },
          },
        },
        audio: {
          type: 'array',
          description:
            'Các bản ghi âm thật đi kèm bài học nhưng KHÔNG gắn với một lượt thoại / câu ví dụ / câu nghe cụ thể — ví dụ mục ngữ âm (拼音), bài luyện nghe-nhắc lại, câu dùng trong lớp. Thêm mới dạng optional nên consumer cũ không bị ảnh hưởng.',
          items: {
            type: 'object',
            required: ['url', 'kind', 'title'],
            properties: {
              key: {
                type: 'string',
                pattern: KEY_PATTERN,
                description:
                  'Khoá ngắn (vd workbook-listening): file <id>-<key>.mp3 tự ghép vào bản ghi này; sections[].audioKey trỏ tới.',
              },
              url: {
                type: ['string', 'null'],
                description:
                  'URL Cloudinary — null cho tới khi người dùng tự upload.',
              },
              kind: {
                type: 'string',
                enum: ['pronunciation', 'classroom', 'other'],
              },
              hanzi: {
                type: 'string',
                description: 'Tiêu đề mục trong sách gốc, tuỳ chọn.',
              },
              title: {
                $ref: '#/definitions/localized',
              },
            },
          },
        },
      },
    },
  },
  definitions: {
    vocabularyBlock: {
      type: 'object',
      required: ['id', 'type', 'wordIds'],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-vocab$',
        },
        type: {
          const: 'vocabulary',
        },
        wordIds: {
          type: 'array',
          items: {
            type: 'string',
            pattern: '^w-.+$',
          },
        },
      },
    },
    grammarBlock: {
      type: 'object',
      required: ['id', 'type', 'points'],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-grammar$',
        },
        type: {
          const: 'grammar',
        },
        points: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            required: [
              'id',
              'title',
              'pattern',
              'explanation',
              'vsVietnamese',
              'commonMistakes',
              'examples',
            ],
            properties: {
              id: {
                type: 'string',
                pattern: '^l\\d+-g-.+$',
              },
              title: {
                $ref: '#/definitions/localized',
              },
              pattern: {
                type: 'array',
                minItems: 1,
                items: {
                  type: 'object',
                  required: ['role', 'text', 'gloss'],
                  properties: {
                    role: {
                      type: 'string',
                      enum: [
                        'subject',
                        'verb',
                        'object',
                        'adjective',
                        'adverb',
                        'particle',
                        'classifier',
                        'measure',
                      ],
                    },
                    text: {
                      type: 'string',
                    },
                    gloss: {
                      $ref: '#/definitions/localized',
                    },
                  },
                },
              },
              explanation: {
                $ref: '#/definitions/localized',
              },
              vsVietnamese: {
                $ref: '#/definitions/localized',
              },
              commonMistakes: {
                type: 'array',
                items: {
                  $ref: '#/definitions/localized',
                },
              },
              examples: {
                type: 'array',
                minItems: 1,
                items: {
                  type: 'object',
                  required: ['level', 'hanzi', 'pinyin', 'meaning'],
                  properties: {
                    level: {
                      type: 'integer',
                      minimum: 1,
                      maximum: 3,
                    },
                    hanzi: {
                      type: 'string',
                    },
                    pinyin: {
                      type: 'string',
                    },
                    meaning: {
                      $ref: '#/definitions/localized',
                    },
                    audioUrl: {
                      type: ['string', 'null'],
                      description:
                        'URL bản ghi âm thật cho câu ví dụ này, nếu có từ tài liệu người dùng cung cấp — null nếu chỉ có TTS.',
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    dialogueBlock: {
      type: 'object',
      required: ['id', 'type', 'speakers', 'lines'],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-dialogue$',
        },
        type: {
          const: 'dialogue',
        },
        speakers: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            required: ['id', 'name', 'avatar', 'side'],
            properties: {
              id: {
                type: 'string',
                pattern: '^[a-z]$',
              },
              name: {
                type: 'string',
              },
              avatar: {
                type: 'string',
              },
              side: {
                enum: ['left', 'right'],
              },
            },
          },
        },
        lines: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            required: ['speakerId', 'hanzi', 'pinyin', 'meaning'],
            properties: {
              speakerId: {
                type: 'string',
                pattern: '^[a-z]$',
              },
              hanzi: {
                type: 'string',
              },
              pinyin: {
                type: 'string',
              },
              meaning: {
                $ref: '#/definitions/localized',
              },
              audioUrl: {
                type: ['string', 'null'],
                description:
                  'URL bản ghi âm thật cho lượt thoại này, nếu có từ tài liệu người dùng cung cấp — null nếu chỉ có TTS.',
              },
            },
          },
        },
        passages: {
          type: 'array',
          description:
            'Các đoạn hội thoại gốc của tài liệu. Tài liệu in thường thu âm theo TỪNG ĐOẠN (mỗi bản ghi gồm nhiều lượt lời liên tiếp) chứ không theo từng lượt lời, nên audio cấp đoạn nằm ở đây còn lines[].audioUrl giữ null. Optional, không phá vỡ consumer cũ.',
          items: {
            type: 'object',
            required: ['id', 'fromLine', 'toLine'],
            properties: {
              id: {
                type: 'string',
                pattern: '^l\\d+-dialogue-p\\d+$',
              },
              hanzi: {
                type: 'string',
                description: 'Tiêu đề cảnh trong sách gốc, tuỳ chọn.',
              },
              title: {
                $ref: '#/definitions/localized',
              },
              fromLine: {
                type: 'integer',
                minimum: 1,
                description:
                  'Số thứ tự lượt lời ĐẦU của đoạn, đếm từ 1 trong mảng lines (lines[fromLine-1]).',
              },
              toLine: {
                type: 'integer',
                minimum: 1,
                description:
                  'Số thứ tự lượt lời CUỐI của đoạn, đếm từ 1 và tính cả lượt này (lines[toLine-1]).',
              },
              audioUrl: {
                type: ['string', 'null'],
                description:
                  'URL bản ghi âm thật của cả đoạn — null cho tới khi người dùng tự upload.',
              },
            },
          },
        },
      },
    },
    writingBlock: {
      type: 'object',
      required: ['id', 'type', 'chars', 'mode'],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-writing$',
        },
        type: {
          const: 'writing',
        },
        chars: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'string',
          },
        },
        mode: {
          enum: ['trace', 'copy', 'identify'],
        },
      },
    },
    exercisesBlock: {
      type: 'object',
      required: ['id', 'type', 'items'],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-exercises$',
        },
        type: {
          const: 'exercises',
        },
        sections: {
          type: 'array',
          description:
            'Chia bài tập thành các phần theo sách bài tập (tuỳ chọn). Mỗi phần có tên, đề bài chung, bảng hình/âm thanh dùng chung và danh sách id bài tập.',
          items: {
            type: 'object',
            required: ['id', 'title', 'itemIds'],
            properties: {
              id: {
                type: 'string',
                pattern: '^l\\d+-s\\d+$',
              },
              title: {
                $ref: '#/definitions/localized',
              },
              instructions: {
                $ref: '#/definitions/localized',
              },
              skill: {
                enum: [
                  'reading',
                  'listening',
                  'writing',
                  'speaking',
                  'grammar',
                ],
              },
              itemIds: {
                type: 'array',
                minItems: 1,
                items: {
                  type: 'string',
                  pattern: '^l\\d+-e\\d+$',
                },
              },
              images: {
                type: 'array',
                items: {
                  type: 'string',
                  pattern: KEY_PATTERN,
                },
              },
              audioKey: {
                type: 'string',
                pattern: KEY_PATTERN,
              },
            },
          },
        },
        items: {
          type: 'array',
          minItems: 1,
          items: {
            oneOf: [
              {
                $ref: '#/definitions/mcExercise',
              },
              {
                $ref: '#/definitions/fillInExercise',
              },
              {
                $ref: '#/definitions/orderExercise',
              },
              {
                $ref: '#/definitions/listenExercise',
              },
              {
                $ref: '#/definitions/matchingExercise',
              },
              {
                $ref: '#/definitions/trueFalseExercise',
              },
            ],
          },
        },
      },
    },
    mcExercise: {
      type: 'object',
      required: [
        'id',
        'type',
        'skill',
        'points',
        'stem',
        'options',
        'answerId',
        'explanation',
      ],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-e\\d+$',
        },
        type: {
          const: 'mc',
        },
        skill: {
          enum: ['reading', 'listening', 'writing', 'speaking', 'grammar'],
        },
        image: {
          type: 'string',
          pattern: KEY_PATTERN,
          description:
            'Khoá ảnh đề bài của riêng câu này (media.images[].key).',
        },
        points: {
          type: 'number',
          minimum: 1,
        },
        stem: {
          type: 'string',
        },
        options: {
          type: 'array',
          minItems: 2,
          maxItems: 6,
          items: {
            type: 'object',
            required: ['id', 'text'],
            properties: {
              id: {
                type: 'string',
                pattern: '^[a-f]$',
              },
              text: {
                type: 'string',
              },
              image: {
                type: 'string',
                pattern: KEY_PATTERN,
                description: 'Khoá ảnh trong media.images[].key.',
              },
            },
          },
        },
        answerId: {
          type: 'string',
          pattern: '^[a-f]$',
        },
        explanation: {
          $ref: '#/definitions/localized',
        },
      },
    },
    fillInExercise: {
      type: 'object',
      required: [
        'id',
        'type',
        'skill',
        'points',
        'sentence',
        'accepted',
        'explanation',
      ],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-e\\d+$',
        },
        type: {
          const: 'fill-in',
        },
        skill: {
          enum: ['reading', 'listening', 'writing', 'speaking', 'grammar'],
        },
        image: {
          type: 'string',
          pattern: KEY_PATTERN,
          description:
            'Khoá ảnh đề bài của riêng câu này (media.images[].key).',
        },
        points: {
          type: 'number',
          minimum: 1,
        },
        sentence: {
          type: 'string',
        },
        pinyinHint: {
          type: 'string',
        },
        accepted: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'string',
          },
        },
        toneless: {
          type: 'boolean',
        },
        explanation: {
          $ref: '#/definitions/localized',
        },
      },
    },
    orderExercise: {
      type: 'object',
      required: [
        'id',
        'type',
        'skill',
        'points',
        'tokens',
        'answer',
        'explanation',
      ],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-e\\d+$',
        },
        type: {
          const: 'order',
        },
        skill: {
          enum: ['reading', 'listening', 'writing', 'speaking', 'grammar'],
        },
        image: {
          type: 'string',
          pattern: KEY_PATTERN,
          description:
            'Khoá ảnh đề bài của riêng câu này (media.images[].key).',
        },
        points: {
          type: 'number',
          minimum: 1,
        },
        tokens: {
          type: 'array',
          minItems: 2,
          items: {
            type: 'string',
          },
        },
        answer: {
          type: 'array',
          minItems: 2,
          items: {
            type: 'string',
          },
        },
        explanation: {
          $ref: '#/definitions/localized',
        },
      },
    },
    listenExercise: {
      type: 'object',
      required: [
        'id',
        'type',
        'skill',
        'points',
        'audio',
        'options',
        'answerId',
        'explanation',
      ],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-e\\d+$',
        },
        type: {
          const: 'listen',
        },
        skill: {
          const: 'listening',
        },
        image: {
          type: 'string',
          pattern: KEY_PATTERN,
          description:
            'Khoá ảnh đề bài của riêng câu này (media.images[].key).',
        },
        points: {
          type: 'number',
          minimum: 1,
        },
        audio: {
          type: 'object',
          required: ['tts'],
          properties: {
            tts: {
              type: 'object',
              required: ['text', 'lang'],
              properties: {
                text: {
                  type: 'string',
                },
                lang: {
                  const: 'zh-CN',
                },
              },
            },
            key: {
              type: 'string',
              pattern: KEY_PATTERN,
              description:
                'Khoá ngắn (vd workbook-q01): file <id>-<key>.mp3 trong thư mục bài tự ghép vào fileUrl của câu nghe này.',
            },
            fileUrl: {
              type: ['string', 'null'],
              description:
                'URL bản ghi âm thật cho câu nghe này, nếu có từ tài liệu người dùng cung cấp — website ưu tiên phát fileUrl khi có, fallback về tts.text khi null. tts vẫn luôn bắt buộc dù đã có fileUrl, để giữ đường lùi TTS/khả năng truy cập.',
            },
          },
        },
        options: {
          type: 'array',
          minItems: 2,
          maxItems: 6,
          items: {
            type: 'object',
            required: ['id', 'text'],
            properties: {
              id: {
                type: 'string',
                pattern: '^[a-f]$',
              },
              text: {
                type: 'string',
              },
              image: {
                type: 'string',
                pattern: KEY_PATTERN,
                description: 'Khoá ảnh trong media.images[].key.',
              },
            },
          },
        },
        answerId: {
          type: 'string',
          pattern: '^[a-f]$',
        },
        explanation: {
          $ref: '#/definitions/localized',
        },
      },
    },
    matchingExercise: {
      type: 'object',
      required: ['id', 'type', 'skill', 'points', 'pairs', 'explanation'],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-e\\d+$',
        },
        type: {
          const: 'matching',
        },
        skill: {
          enum: ['reading', 'listening', 'writing', 'speaking', 'grammar'],
        },
        image: {
          type: 'string',
          pattern: KEY_PATTERN,
          description:
            'Khoá ảnh đề bài của riêng câu này (media.images[].key).',
        },
        points: {
          type: 'number',
          minimum: 1,
        },
        pairs: {
          type: 'array',
          minItems: 2,
          description:
            'Left/right pairs to match, e.g. hanzi <-> meaning. The right column should be shuffled by the renderer, not stored pre-shuffled here.',
          items: {
            type: 'object',
            required: ['left', 'right'],
            properties: {
              left: {
                type: 'string',
              },
              right: {
                type: 'string',
              },
            },
          },
        },
        explanation: {
          $ref: '#/definitions/localized',
        },
      },
    },
    trueFalseExercise: {
      type: 'object',
      required: [
        'id',
        'type',
        'skill',
        'points',
        'statement',
        'answer',
        'explanation',
      ],
      properties: {
        id: {
          type: 'string',
          pattern: '^l\\d+-e\\d+$',
        },
        type: {
          const: 'true-false',
        },
        skill: {
          enum: ['reading', 'listening', 'writing', 'speaking', 'grammar'],
        },
        image: {
          type: 'string',
          pattern: KEY_PATTERN,
          description:
            'Khoá ảnh đề bài của riêng câu này (media.images[].key).',
        },
        points: {
          type: 'number',
          minimum: 1,
        },
        statement: {
          type: 'string',
        },
        answer: {
          type: 'boolean',
        },
        explanation: {
          $ref: '#/definitions/localized',
        },
      },
    },
    localized: {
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
} as const;
