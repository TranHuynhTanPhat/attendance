export interface User {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  phone?: string;
  role: string;
  createdAt: Date;
  updatedAt: Date;
}
