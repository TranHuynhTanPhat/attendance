import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: nodemailer.Transporter | null;
  private readonly from: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    this.from = this.configService.get<string>(
      'SMTP_FROM',
      'AttendX <no-reply@attendx.local>',
    );

    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: this.configService.get<number>('SMTP_PORT', 587),
        secure:
          this.configService.get<string>('SMTP_SECURE', 'false') === 'true',
        auth: {
          user: this.configService.get<string>('SMTP_USER'),
          pass: this.configService.get<string>('SMTP_PASS'),
        },
      });
    } else {
      this.transporter = null;
      this.logger.warn(
        'SMTP_HOST chưa được cấu hình — email sẽ chỉ được ghi ra console (chế độ dev).',
      );
    }
  }

  async sendPasswordResetEmail(
    to: string,
    fullName: string,
    resetUrl: string,
  ): Promise<void> {
    const subject = 'Đặt lại mật khẩu AttendX';
    const html = `
      <p>Xin chào ${fullName},</p>
      <p>Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu cho tài khoản AttendX của bạn.</p>
      <p><a href="${resetUrl}">Nhấn vào đây để đặt lại mật khẩu</a> (liên kết hết hạn sau 30 phút).</p>
      <p>Nếu bạn không yêu cầu điều này, vui lòng bỏ qua email này.</p>
    `;

    if (!this.transporter) {
      this.logger.log(`[DEV] Liên kết đặt lại mật khẩu cho ${to}: ${resetUrl}`);
      return;
    }

    await this.transporter.sendMail({ from: this.from, to, subject, html });
  }
}
