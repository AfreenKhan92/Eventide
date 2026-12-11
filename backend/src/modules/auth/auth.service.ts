import bcrypt from 'bcryptjs';
import { asDuplicateKeyError } from '../../db/errors';
import { normalizeEmail } from '../../domain/normalize';
import type { AuthResult, UserDto, UserRecord } from '../../domain/types';
import { AppError, conflict, notFound } from '../../errors/AppError';
import { toUserDto } from '../../utils/dto';
import type { LoginInput, RegisterInput } from './auth.schemas';
import { signAccessToken } from './token';
import type { UserRepository } from './user.repository';

export interface AuthServiceOptions {
  jwtSecret: string;
  jwtExpiresIn: string;
  bcryptRounds: number;
}

// A fixed hash keeps login timing close for unknown emails. It is a hash of a
// random throwaway string, never a real account password.
const DUMMY_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly options: AuthServiceOptions,
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const localPart = email.split('@')[0] || 'guest';
    const name = input.name?.trim() || (localPart.length >= 2 ? localPart : `${localPart} user`);

    const existing = await this.users.findByEmail(email);
    if (existing) {
      throw conflict('EMAIL_TAKEN', 'An account with that email already exists.');
    }

    const passwordHash = await bcrypt.hash(input.password, this.options.bcryptRounds);

    try {
      const user = await this.users.create({ name, email, passwordHash, role: 'user' });
      return { token: this.tokenFor(user), user: toUserDto(user) };
    } catch (error) {
      if (asDuplicateKeyError(error)) {
        throw conflict('EMAIL_TAKEN', 'An account with that email already exists.');
      }
      throw error;
    }
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const user = await this.users.findByEmailWithPassword(email);
    const matches = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);

    // Identical response for unknown email and wrong password: no user
    // enumeration through the login endpoint.
    if (!user || !matches) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    return { token: this.tokenFor(user), user: toUserDto(user) };
  }

  async me(userId: string): Promise<UserDto> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw notFound('User not found.');
    }
    return toUserDto(user);
  }

  /**
   * Creates the bootstrap admin only when the email is unused. An existing
   * normal account is never silently promoted, which would be an escalation
   * vector. The caller decides whether to abort boot.
   */
  async ensureAdmin(email: string, password: string): Promise<'created' | 'exists'> {
    const normalized = normalizeEmail(email);
    const existing = await this.users.findByEmail(normalized);

    if (existing) {
      if (existing.role !== 'admin') {
        throw new Error(
          `ADMIN_EMAIL ${normalized} already belongs to a non-admin account. Refusing to elevate it.`,
        );
      }
      return 'exists';
    }

    const passwordHash = await bcrypt.hash(password, this.options.bcryptRounds);
    try {
      await this.users.create({ name: 'Eventide Admin', email: normalized, passwordHash, role: 'admin' });
      return 'created';
    } catch (error) {
      if (asDuplicateKeyError(error)) {
        // Another process won the race; verify it is an admin rather than
        // assuming the seed succeeded.
        const raced = await this.users.findByEmail(normalized);
        if (raced?.role === 'admin') {
          return 'exists';
        }
      }
      throw error;
    }
  }

  private tokenFor(user: UserRecord): string {
    return signAccessToken(user, this.options.jwtSecret, this.options.jwtExpiresIn);
  }
}
