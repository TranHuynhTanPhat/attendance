import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Document } from './document.entity';
import { CreateDocumentDto } from './dto/create-document.dto';
import { User } from '../users/user.entity';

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

  async findAll(): Promise<Document[]> {
    return this.documentRepository.find({
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: number): Promise<Document> {
    const doc = await this.documentRepository.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Không tìm thấy tài liệu');
    return doc;
  }

  async update(
    id: number,
    dto: Partial<CreateDocumentDto>,
  ): Promise<Document> {
    const doc = await this.findOne(id);
    Object.assign(doc, dto);
    return this.documentRepository.save(doc);
  }

  async remove(id: number): Promise<{ message: string }> {
    const doc = await this.findOne(id);
    await this.documentRepository.remove(doc);
    return { message: 'Xóa tài liệu thành công' };
  }
}
