import { createHash } from 'crypto';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Document, DocumentType } from './document.entity';
import { UploadDocumentDto } from './dto/upload-document.dto';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { User } from '../users/user.entity';
import { DocumentsQueryDto } from './dto/documents-query.dto';
import { PaginatedResult } from '../common/dto/paginated-result';

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    @InjectRepository(Document)
    private readonly documentRepository: Repository<Document>,
    private readonly cloudinary: CloudinaryService,
  ) {}

  private inferType(mimetype: string): DocumentType {
    if (mimetype === 'application/pdf') return DocumentType.PDF;
    if (mimetype.startsWith('video/')) return DocumentType.VIDEO;
    if (/presentation|powerpoint/.test(mimetype)) return DocumentType.SLIDE;
    return DocumentType.OTHER;
  }

  /**
   * Tải file lên Cloudinary, chống trùng theo SHA-256 nội dung: file đã có (bất kể tên/tiêu đề) thì dùng lại
   * asset cũ, không tải lần hai. Mỗi lần tải vẫn tạo một dòng tài liệu riêng trỏ chung asset.
   */
  async upload(
    file: Express.Multer.File,
    dto: UploadDocumentDto,
    createdBy: User,
  ): Promise<Document> {
    const fileHash = createHash('sha256').update(file.buffer).digest('hex');
    const existing = await this.documentRepository.findOne({
      where: { fileHash },
    });
    const stored =
      existing?.publicId && existing.resourceType
        ? {
            url: existing.url,
            publicId: existing.publicId,
            resourceType: existing.resourceType,
          }
        : await this.cloudinary.upload(
            file.buffer,
            fileHash,
            'attendx/documents',
          );
    const doc = this.documentRepository.create({
      ...dto,
      type: dto.type ?? this.inferType(file.mimetype),
      url: stored.url,
      publicId: stored.publicId,
      resourceType: stored.resourceType,
      fileHash,
      createdBy,
    });
    return this.documentRepository.save(doc);
  }

  async create(dto: CreateDocumentDto, createdBy: User): Promise<Document> {
    const doc = this.documentRepository.create({ ...dto, createdBy });
    return this.documentRepository.save(doc);
  }

  async findAll(query: DocumentsQueryDto): Promise<PaginatedResult<Document>> {
    const { page, limit, search, type } = query;
    const where = {
      ...(search ? { title: ILike(`%${search}%`) } : {}),
      ...(type ? { type } : {}),
    };
    const [items, total] = await this.documentRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total, page, limit };
  }

  async findOne(id: string): Promise<Document> {
    const doc = await this.documentRepository.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Không tìm thấy tài liệu');
    return doc;
  }

  async update(id: string, dto: UpdateDocumentDto): Promise<Document> {
    const doc = await this.findOne(id);
    Object.assign(doc, dto);
    return this.documentRepository.save(doc);
  }

  async remove(id: string): Promise<{ message: string }> {
    const doc = await this.findOne(id);
    const { publicId, resourceType } = doc;
    await this.documentRepository.remove(doc);
    // Asset dùng chung giữa các tài liệu trùng nội dung: chỉ xoá khỏi Cloudinary khi không còn ai tham chiếu.
    if (publicId && resourceType) {
      const stillUsed = await this.documentRepository.exist({
        where: { publicId },
      });
      if (!stillUsed) {
        await this.cloudinary
          .destroy(publicId, resourceType)
          .catch((err: Error) =>
            this.logger.warn(
              `Không xoá được asset ${publicId}: ${err.message}`,
            ),
          );
      }
    }
    return { message: 'Xóa tài liệu thành công' };
  }
}
