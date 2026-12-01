import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { col, fn, where } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { Role } from '../roles/role.model.js';
import { UserRole } from '../roles/user-role.model.js';
import { UserDto } from './dto/user.dto.js';
import { User } from './user.model.js';

/** A user as the API returns it: no password hash, no 2FA secret. */
export interface UserRecord {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  twoFactorEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
  roles: { id: number; name: string }[];
}

/** Only for login and 2FA. Never send it to the client. */
export interface UserWithSecrets {
  id: number;
  email: string;
  passwordHash: string;
  twoFactorSecret: string | null;
  twoFactorEnabled: boolean;
}

// the user's roles as [{ id, name }], sorted by name
const withRoles = {
  include: [
    { model: Role, attributes: ['id', 'name'], through: { attributes: [] } },
  ],
  order: [
    ['id', 'ASC'],
    [{ model: Role, as: 'roles' }, 'name', 'ASC'],
  ] as never,
};

/**
 * @param user the validated input
 * @returns the columns to write
 */
const toRow = (user: UserDto) => ({
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
});

/**
 * Database access for users and their role assignments.
 */
@Injectable()
export class UsersRepository {
  constructor(
    @InjectModel(User) private readonly userModel: typeof User,
    @InjectModel(UserRole) private readonly userRoleModel: typeof UserRole,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * @returns every user with their roles
   */
  async findAll(): Promise<UserRecord[]> {
    const users = await this.userModel.findAll(withRoles);
    return users.map((user) => user.get({ plain: true }));
  }

  /**
   * @param id the user id
   * @returns the user with their roles, or undefined
   */
  async findById(id: number): Promise<UserRecord | undefined> {
    const user = await this.userModel.findOne({ where: { id }, ...withRoles });
    return user?.get({ plain: true });
  }

  /**
   * Inserts the user. The trigger trg_users_assign_initial_role (migration 004)
   * gives the account the default role, so the API doesn't do it.
   *
   * @param user the profile fields
   * @param passwordHash the bcrypt hash of the password
   * @returns the new user with their roles
   * @throws UniqueConstraintError when the email is taken
   */
  async create(user: UserDto, passwordHash: string): Promise<UserRecord> {
    const created = await this.userModel.create({
      ...toRow(user),
      passwordHash,
    });
    return (await this.findById(created.id))!;
  }

  /**
   * The only query that returns the password hash. Email is compared ignoring case.
   * @param email the email typed at login
   * @returns the user with secrets, or undefined
   */
  async findByEmailWithSecrets(
    email: string,
  ): Promise<UserWithSecrets | undefined> {
    const user = await this.userModel.scope('withSecrets').findOne({
      where: where(fn('lower', col('email')), email.trim().toLowerCase()),
    });
    return user?.get({ plain: true });
  }

  /**
   * @param id the user id
   * @param user the profile fields
   * @returns the updated user, or undefined when it doesn't exist
   * @throws UniqueConstraintError when the email is taken
   */
  async update(id: number, user: UserDto): Promise<UserRecord | undefined> {
    const [count] = await this.userModel.update(toRow(user), { where: { id } });
    return count ? this.findById(id) : undefined;
  }

  /**
   * @param id the user id
   * @returns true when a row was deleted
   * @throws ForeignKeyConstraintError when the user still has events or registrations
   * @throws DatabaseError (P0001) when it is the last admin
   */
  async remove(id: number): Promise<boolean> {
    return (await this.userModel.destroy({ where: { id } })) > 0;
  }

  /**
   * Replaces all of the user's roles in one transaction. The deferred trigger
   * trg_user_roles_keep_an_admin checks at COMMIT that an admin remains.
   *
   * @param userId the user id
   * @param roleIds the new role ids
   * @throws ForeignKeyConstraintError when a role doesn't exist
   * @throws DatabaseError (P0001) when it would remove the last admin
   */
  async setRoles(userId: number, roleIds: number[]): Promise<void> {
    await this.sequelize.transaction(async (transaction) => {
      await this.userRoleModel.destroy({ where: { userId }, transaction });
      await this.userRoleModel.bulkCreate(
        roleIds.map((roleId) => ({ userId, roleId })),
        { transaction },
      );
    });
  }
}
