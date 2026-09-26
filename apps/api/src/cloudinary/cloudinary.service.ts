import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';

export type CloudinaryResourceType = 'image' | 'video' | 'raw';

export interface StoredFile {
  url: string;
  publicId: string;
  resourceType: CloudinaryResourceType;
}

export interface CloudinaryCredentials {
  cloud_name: string;
  api_key: string;
  api_secret: string;
}

/** `cloudinary://<api_key>:<api_secret>@<cloud_name>` → thông tin đăng nhập; sai định dạng/thiếu phần → null. */
export function parseCloudinaryUrl(
  value: string | undefined,
): CloudinaryCredentials | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    const credentials = {
      cloud_name: url.hostname,
      api_key: decodeURIComponent(url.username),
      api_secret: decodeURIComponent(url.password),
    };
    return url.protocol === 'cloudinary:' &&
      credentials.cloud_name &&
      credentials.api_key &&
      credentials.api_secret
      ? credentials
      : null;
  } catch {
    return null;
  }
}

class CloudinaryUploadError extends Error {
  constructor(
    message: string | undefined,
    readonly httpCode: number | undefined,
  ) {
    super(message ?? 'Cloudinary không trả về kết quả');
  }
}

/**
 * SDK bỏ mất nội dung phản hồi khi Cloudinary trả 403 (chỉ còn "unexpected status code - 403"), nên tự diễn giải:
 * 403 ở API upload = API key không có quyền `create` (khoá chỉ đọc / vai trò bị giới hạn) — không phải lỗi file.
 */
export function describeUploadError(err: unknown): string {
  if (err instanceof CloudinaryUploadError && err.httpCode === 403) {
    return 'Tải lên Cloudinary thất bại: API key trong CLOUDINARY_URL không có quyền tải lên (403 — thiếu quyền "create"). Dùng API key có quyền upload trong Cloudinary Console → Settings → API Keys.';
  }
  return `Tải lên Cloudinary thất bại: ${err instanceof Error ? err.message : 'lỗi không rõ'}`;
}

@Injectable()
export class CloudinaryService {
  private readonly configured: boolean;

  constructor(config: ConfigService) {
    // Ba biến rời, hoặc CLOUDINARY_URL (cloudinary://key:secret@cloud). KHÔNG dựa vào việc SDK tự đọc
    // CLOUDINARY_URL: SDK chỉ đọc process.env một lần lúc được require — trước khi ConfigModule nạp .env —
    // nên key/secret không bao giờ vào cấu hình ("Must supply api_key" lúc upload).
    const credentials =
      this.fromParts(config) ??
      parseCloudinaryUrl(config.get<string>('CLOUDINARY_URL'));
    this.configured = credentials !== null;
    if (credentials) cloudinary.config({ ...credentials, secure: true });
  }

  private fromParts(config: ConfigService): CloudinaryCredentials | null {
    const cloud_name = config.get<string>('CLOUDINARY_CLOUD_NAME');
    const api_key = config.get<string>('CLOUDINARY_API_KEY');
    const api_secret = config.get<string>('CLOUDINARY_API_SECRET');
    return cloud_name && api_key && api_secret
      ? { cloud_name, api_key, api_secret }
      : null;
  }

  private assertConfigured() {
    if (!this.configured) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình Cloudinary (CLOUDINARY_URL hoặc CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET)',
      );
    }
  }

  /**
   * Tải buffer lên với `publicId` cố định. Mặc định `overwrite: false` (dùng với `publicId` = băm nội dung): hai lần
   * tải cùng nội dung — kể cả song song — cùng trỏ về một asset, không sinh bản sao. `overwrite: true` cho asset đặt
   * tên theo người soạn (import bài HSK): tải lại file đã sửa thì thay nội dung.
   */
  async upload(
    buffer: Buffer,
    publicId: string,
    folder: string,
    options: { overwrite?: boolean } = {},
  ): Promise<StoredFile> {
    this.assertConfigured();
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            folder,
            public_id: publicId,
            resource_type: 'auto',
            overwrite: options.overwrite ?? false,
            // Ghi đè thì làm mới cache CDN, nếu không người học vẫn nhận bản cũ.
            invalidate: options.overwrite ?? false,
            unique_filename: false,
            use_filename: false,
          },
          (err, res) =>
            err || !res
              ? reject(new CloudinaryUploadError(err?.message, err?.http_code))
              : resolve(res),
        )
        .end(buffer);
    }).catch((err: unknown) => {
      throw new InternalServerErrorException(describeUploadError(err));
    });
    return {
      url: result.secure_url,
      publicId: result.public_id,
      resourceType: result.resource_type as CloudinaryResourceType,
    };
  }

  /** URL + publicId có đúng là asset của cloud mình cấu hình không (chặn client nhét URL tuỳ ý vào DB). */
  isOwnAsset(url: string, publicId: string): boolean {
    const cloudName = cloudinary.config().cloud_name;
    if (!this.configured || !cloudName) return false;
    return (
      url.startsWith(`https://res.cloudinary.com/${cloudName}/`) &&
      url.includes(publicId)
    );
  }

  async destroy(
    publicId: string,
    resourceType: CloudinaryResourceType,
  ): Promise<void> {
    this.assertConfigured();
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      invalidate: true,
    });
  }
}
