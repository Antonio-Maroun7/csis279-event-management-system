import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ForeignKeyConstraintError, UniqueConstraintError } from 'sequelize';
import { isStillReferenced } from '../common/foreign-key.js';
import { hashPassword } from '../common/passwords.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UserFilterDto } from './dto/user-filter.dto.js';
import { UserDto } from './dto/user.dto.js';
import { UserPage, UserRecord, UsersRepository } from './users.repository.js';

/**
 * @param error what the repository threw
 * @returns a clear CONFLICT error for a duplicate email, otherwise the error unchanged
 */
const toConflict = (error: unknown) =>
  error instanceof UniqueConstraintError
    ? new ConflictException('A user with this email already exists')
    : error;

/**
 * Business rules for managing users (admin pages).
 */
@Injectable()
export class UsersService {
  /**
   * Creates the UsersService; Nest provides the dependencies.
   * @param usersRepository the UsersRepository (injected by Nest)
   */
  constructor(private readonly usersRepository: UsersRepository) {}

  /**
   * Admin users list.
   * @param filter search, roleId, page (default 1), limit (default 10); may be omitted
   * @returns one page of users with their roles
   */
  findPage(filter?: UserFilterDto | null): Promise<UserPage> {
    return this.usersRepository.findPage({
      search: filter?.search ?? null,
      roleId: filter?.roleId ?? null,
      page: filter?.page ?? 1,
      limit: filter?.limit ?? 10,
    });
  }

  /**
   * @param id the user id
   * @returns the user
   * @throws NotFoundException when it doesn't exist
   */
  async findOne(id: number): Promise<UserRecord> {
    const user = await this.usersRepository.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /**
   * Creates an account with a password; the database gives it the default role.
   * @param input profile fields and password
   * @returns the new user
   * @throws ConflictException when the email is taken
   */
  async create({ password, ...user }: CreateUserDto): Promise<UserRecord> {
    const passwordHash = await hashPassword(password);
    try {
      return await this.usersRepository.create(user, passwordHash);
    } catch (error) {
      throw toConflict(error);
    }
  }

  /**
   * @param id the user id
   * @param user the profile fields
   * @returns the updated user
   * @throws NotFoundException / ConflictException
   */
  async update(id: number, user: UserDto): Promise<UserRecord> {
    let updated: UserRecord | undefined;
    try {
      updated = await this.usersRepository.update(id, user);
    } catch (error) {
      throw toConflict(error);
    }
    if (!updated) throw new NotFoundException('User not found');
    return updated;
  }

  /**
   * @param id the user to delete
   * @param currentUserId the logged-in admin
   * @throws ConflictException (own account, or the user still has events/registrations)
   * @throws NotFoundException
   */
  async remove(id: number, currentUserId: number): Promise<void> {
    if (id === currentUserId)
      throw new ConflictException("You can't delete your own account");

    let deleted: boolean;
    try {
      deleted = await this.usersRepository.remove(id);
    } catch (error) {
      // events, registrations and notifications reference users ON DELETE RESTRICT
      if (isStillReferenced(error)) {
        throw new ConflictException(
          'This user still has events or registrations and cannot be deleted',
        );
      }
      throw error; // e.g. "There must always be at least one admin" from the database
    }
    if (!deleted) throw new NotFoundException('User not found');
  }

  /**
   * Replaces the user's roles. Changing your own roles is blocked, so an admin
   * can't remove their own access by mistake.
   *
   * @param id the user id
   * @param roleIds the new role ids
   * @param currentUserId the logged-in admin
   * @returns the user with the new roles
   * @throws ConflictException / NotFoundException / BadRequestException (unknown role)
   */
  async updateRoles(
    id: number,
    roleIds: number[],
    currentUserId: number,
  ): Promise<UserRecord> {
    if (id === currentUserId)
      throw new ConflictException("You can't change your own roles");
    await this.findOne(id);

    try {
      await this.usersRepository.setRoles(id, [...new Set(roleIds)]);
    } catch (error) {
      if (error instanceof ForeignKeyConstraintError) {
        throw new BadRequestException('One or more roles do not exist');
      }
      throw error; // e.g. "There must always be at least one admin" from the database
    }
    return this.findOne(id);
  }
}
