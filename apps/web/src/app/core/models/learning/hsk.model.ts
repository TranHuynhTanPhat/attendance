/** HSK 3.0 có 9 band (HSK 2.0 chỉ dùng 1–6, xem `MAX_BAND`). */
export type HskBand = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const HSK_BANDS: readonly HskBand[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Phiên bản chuẩn HSK. Bài/từ không khai `version` (nội dung tĩnh cũ, bài cũ trong CSDL) là 3.0. */
export type HskVersion = '3.0' | '2.0';
export const HSK_VERSIONS: readonly HskVersion[] = ['3.0', '2.0'];
export const DEFAULT_HSK_VERSION: HskVersion = '3.0';
export const MAX_BAND: Record<HskVersion, HskBand> = { '3.0': 9, '2.0': 6 };

export const isHskVersion = (v: unknown): v is HskVersion =>
  typeof v === 'string' && (HSK_VERSIONS as readonly string[]).includes(v);

/** Các band của một phiên bản (3.0: 1–9, 2.0: 1–6). */
export const bandsOf = (version: HskVersion): readonly HskBand[] =>
  HSK_BANDS.slice(0, MAX_BAND[version]);

/** Phiên bản của một bài/mức/từ; thiếu hoặc lạ ⇒ 3.0. */
export const versionOf = (x: { version?: unknown } | null | undefined): HskVersion =>
  isHskVersion(x?.version) ? x.version : DEFAULT_HSK_VERSION;

/** Mức (version, band) trong danh sách mức của mục lục. */
export const findLevel = <T extends { band: HskBand; version?: HskVersion }>(
  levels: readonly T[],
  band: HskBand,
  version: HskVersion,
): T | null => levels.find((l) => l.band === band && versionOf(l) === version) ?? null;

/** Văn bản đa ngôn ngữ; `vi` luôn có và là bản dự phòng khi thiếu `en`. */
export interface Localized {
  vi: string;
  en?: string;
}

export type Lang = 'vi' | 'en';
