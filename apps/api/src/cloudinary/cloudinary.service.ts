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

@Injectable()
export class CloudinaryService {
  private readonly configured: boolean;

  constructor(config: ConfigService) {
    // CLOUDINARY_URL (cloudinary://key:secret@cloud) được SDK tự đọc từ env; hoặc dùng 3 biến rời.
    const cloudName = config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = config.get<string>('CLOUDINARY_API_SECRET');
    if (cloudName && apiKey && apiSecret) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
      });
      this.configured = true;
    } else {
      this.configured = !!config.get<string>('CLOUDINARY_URL');
      if (this.configured) cloudinary.config({ secure: true });
    }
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
              ? reject(
                  new Error(err?.message ?? 'Cloudinary không trả về kết quả'),
                )
              : resolve(res),
        )
        .end(buffer);
    }).catch((err: unknown) => {
      throw new InternalServerErrorException(
        `Tải lên Cloudinary thất bại: ${err instanceof Error ? err.message : 'lỗi không rõ'}`,
      );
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
