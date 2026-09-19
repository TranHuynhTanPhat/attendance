import { LearnerSettings } from '../settings/learner-settings.store';
import { ProgressState } from './progress.store';
import { SrsState } from './srs/srs.store';

/** Toàn bộ dữ liệu học của MỘT tài khoản cần sao lưu/đồng bộ: cài đặt học, tiến độ, bộ thẻ ôn tập. */
export interface LearningSnapshot {
  settings: LearnerSettings;
  progress: ProgressState;
  srs: SrsState;
}
