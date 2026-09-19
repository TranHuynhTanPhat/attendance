import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { UsersService } from './users.service';

/** Dọn token quên mật khẩu hết hạn mỗi ngày — trước đây chúng nằm lại trong DB mãi mãi. */
@Injectable()
export class ResetTokenCleanupService {
  private readonly logger = new Logger(ResetTokenCleanupService.name);

  constructor(private readonly usersService: UsersService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async clearExpired(): Promise<void> {
    const count = await this.usersService.clearExpiredResetTokens();
    if (count > 0) {
      this.logger.log(`Đã dọn ${count} token quên mật khẩu hết hạn`);
    }
  }
}
