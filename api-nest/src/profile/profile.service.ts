import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthPayload, AuthService } from '../auth/auth.service.js';
import { hashPassword, verifyPassword } from '../common/passwords.js';
import { UserRecord, UsersRepository } from '../users/users.repository.js';
import { ProfileDto } from './dto/profile.dto.js';

/**
 * The logged-in user's own account: names and password.
 */
@Injectable()
export class ProfileService {
  /**
   * Creates the ProfileService; Nest provides the dependencies.
   * @param usersRepository the UsersRepository (injected by Nest)
   * @param authService the AuthService (injected by Nest)
   */
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly authService: AuthService,
  ) {}

  /**
   * @param userId the logged-in user
   * @param input first and last name
   * @returns the updated user
   * @throws NotFoundException when the account no longer exists
   */
  async updateProfile(userId: number, input: ProfileDto): Promise<UserRecord> {
    const user = await this.usersRepository.updateProfile(userId, input);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /**
   * Checks the current password, saves the new one, and returns a new session.
   * The database then refuses every token created before the change (migration 006),
   * so the other devices are logged out; this device keeps working with the new token.
   *
   * @param userId the logged-in user
   * @param currentPassword the password the user has now
   * @param newPassword the new password
   * @returns a new token and the user
   * @throws BadRequestException when the current password is wrong or the new one is the same
   * @throws NotFoundException when the account no longer exists
   */
  async changePassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
  ): Promise<AuthPayload> {
    const passwordHash = await this.usersRepository.findPasswordHash(userId);
    if (!passwordHash) throw new NotFoundException('User not found');

    if (!(await verifyPassword(currentPassword, passwordHash))) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (await verifyPassword(newPassword, passwordHash)) {
      throw new BadRequestException(
        'New password must be different from the current password',
      );
    }

    await this.usersRepository.updatePassword(
      userId,
      await hashPassword(newPassword),
    );
    return this.authService.createSession(
      (await this.usersRepository.findById(userId))!,
    );
  }
}
