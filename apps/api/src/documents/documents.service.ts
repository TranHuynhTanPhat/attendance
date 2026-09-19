import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Document } from './document.entity';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { User } from '../users/user.entity';
import { DocumentsQueryDto } from './dto/documents-query.dto';
import { PaginatedResult } from '../common/dto/paginated-result';

@Injectable()
export class DocumentsService {
  constructor(
    @InjectRepository(Document)
    private readonly documentRepository: Repository<Document>,
  ) {}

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
    await this.documentRepository.remove(doc);
    return { message: 'Xóa tài liệu thành công' };
  }
}
