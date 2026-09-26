/* Sinh từ hsk-lesson.schema.json của skill soan-giao-trinh-hsk-website — sửa schema ở nguồn rồi sinh lại. */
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
      pattern: '^hsk\\d+-l\\d+$',
      description: "Unique lesson identifier (e.g., 'hsk1-l01')",
    },
    band: {
      type: 'integer',
      minimum: 1,
      maximum: 9,
      description: 'HSK band (1-9)',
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
