/** HSK 3.0 có 9 band. */
export type HskBand = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const HSK_BANDS: readonly HskBand[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Văn bản đa ngôn ngữ; `vi` luôn có và là bản dự phòng khi thiếu `en`. */
export interface Localized {
  vi: string;
  en?: string;
}

export type Lang = 'vi' | 'en';
