import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, WhereOptions, col, fn, literal, where } from 'sequelize';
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

/** What the admin users list can be filtered by (defaults already applied). */
export interface UserFilter {
  search: string | null;
  roleId: number | null;
  page: number;
  limit: number;
}

/** One page of users. */
export interface UserPage {
  items: UserRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Only for login and 2FA. Never send it to the client. */
export interface UserWithSecrets {
  id: number;
  email: string;
  passwordHash: string;
  twoFactorSecret: string | null;
  twoFactorEnabled: boolean;
}

/** Just a user's name, e.g. the organizer shown on an event. */
export interface UserSummary {
  id: number;
  firstName: string;
  lastName: string;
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
  /**
   * Creates the UsersRepository; Nest provides the dependencies.
   * @param userModel the typeof User (injected by Nest)
   * @param userRoleModel the typeof UserRole (injected by Nest)
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(
    @InjectModel(User) private readonly userModel: typeof User,
    @InjectModel(UserRole) private readonly userRoleModel: typeof UserRole,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * One page of users, in two queries: first the ids of the page and the total
   * (no join, so LIMIT counts users, not user-role rows), then those users with their roles.
   *
   * @param filter search text, role, page and page size
   * @returns the users of the page, the total and the number of pages
   */
  async findPage(filter: UserFilter): Promise<UserPage> {
    const { search, roleId, page, limit } = filter;
    const conditions: WhereOptions[] = [];

    if (search) {
      // % and _ typed by the user are searched as text, not as wildcards
      const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push({
        [Op.or]: [
          { firstName: { [Op.iLike]: pattern } },
          { lastName: { [Op.iLike]: pattern } },
          { email: { [Op.iLike]: pattern } },
          where(fn('concat', col('first_name'), ' ', col('last_name')), {
            [Op.iLike]: pattern,
          }),
        ],
      });
    }
    if (roleId) {
      conditions.push({
        id: {
          [Op.in]: literal(
            `(SELECT user_id FROM user_roles WHERE role_id = ${this.sequelize.escape(roleId)})`,
          ),
        },
      });
    }

    const { rows, count } = await this.userModel.findAndCountAll({
      attributes: ['id'],
      where: { [Op.and]: conditions },
      order: [['id', 'ASC']],
      limit,
      offset: (page - 1) * limit,
    });

    const ids = rows.map((row) => row.id);
    const users = ids.length
      ? await this.userModel.findAll({ where: { id: ids }, ...withRoles })
      : [];

    return {
      items: users.map((user) => user.get({ plain: true })),
      total: count,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(count / limit)),
    };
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
   * For UsersLoader: the names of many users in one query.
   * @param ids user ids
   * @returns id, first name and last name of the users found (in any order)
   */
  async findSummariesByIds(ids: number[]): Promise<UserSummary[]> {
    const users = await this.userModel.findAll({
      where: { id: ids },
      attributes: ['id', 'firstName', 'lastName'],
    });
    return users.map((user) => user.get({ plain: true }));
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
   * @throws DatabaseError 23001 when the user still has events or registrations (see isStillReferenced)
   * @throws DatabaseError (P0001) when it is the last admin
   */
  async remove(id: number): Promise<boolean> {
    return (await this.userModel.destroy({ where: { id } })) > 0;
  }

  /**
   * Profile page: only the names (the email is the login and is changed by an admin).
   * @param id the user id
   * @param names first and last name
   * @returns the updated user, or undefined when it doesn't exist
   */
  async updateProfile(
    id: number,
    names: { firstName: string; lastName: string },
  ): Promise<UserRecord | undefined> {
    const [count] = await this.userModel.update(
      { firstName: names.firstName, lastName: names.lastName },
      { where: { id } },
    );
    return count ? this.findById(id) : undefined;
  }

  /**
   * @param id the user id
   * @returns the bcrypt hash of the user's password, or undefined
   */
  async findPasswordHash(id: number): Promise<string | undefined> {
    const user = await this.userModel.unscoped().findOne({
      where: { id },
      attributes: ['passwordHash'],
    });
    return user?.passwordHash;
  }

  /**
   * Saves a new password hash. The trigger trg_users_password_changed_at
   * (migration 006) then sets password_changed_at, which logs out the old tokens.
   * @param id the user id
   * @param passwordHash the bcrypt hash of the new password
   */
  async updatePassword(id: number, passwordHash: string): Promise<void> {
    await this.userModel.update({ passwordHash }, { where: { id } });
  }

  /**
   * Read by AuthGuard on every request.
   * @param id the user id from the token
   * @returns when the password was last changed, or undefined when the account doesn't exist
   */
  async findPasswordChangedAt(id: number): Promise<Date | undefined> {
    const user = await this.userModel.unscoped().findOne({
      where: { id },
      attributes: ['passwordChangedAt'],
    });
    return user?.passwordChangedAt;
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
