import { User } from './user.model';

export interface Class {
  id: string;
  name: string;
  description?: string | null;
  students?: User[];
  createdAt: string;
  updatedAt: string;
}
