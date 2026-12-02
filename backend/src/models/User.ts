/**
 * User model — corresponds to solarshare-users table.
 * Stores account profile, role, and credentials for JWT authentication.
 */

export type UserRole = 'CUSTOMER' | 'PROVIDER' | 'ADMIN';
export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'DELETED';

export interface User {
  userId: string;
  email: string;
  name: string;
  phone?: string;
  role: UserRole;
  profileImage?: string;
  status: UserStatus;
  passwordHash?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserInput {
  userId: string;
  email: string;
  name: string;
  phone?: string;
  role: UserRole;
  profileImage?: string;
}

export interface UpdateUserInput {
  name?: string;
  phone?: string;
  profileImage?: string;
}
