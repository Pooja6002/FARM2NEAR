import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

export async function hashPassword(password: string): Promise<string> {
  const rounds = env.isTest ? 4 : env.BCRYPT_ROUNDS;
  return bcrypt.hash(password, rounds);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
