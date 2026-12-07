import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { User } from '../users/user.model.js';

/** The 2FA columns of a user. Never send it to the client. */
export interface TwoFactorUser {
  id: number;
  email: string;
  twoFactorSecret: string | null;
  twoFactorEnabled: boolean;
}

/**
 * Database access for two-factor authentication.
 * The backup codes are generated, hashed and checked by SQL functions (migration 005);
 * this class only calls them.
 */
@Injectable()
export class TwoFactorRepository {
  /**
   * Creates the TwoFactorRepository; Nest provides the dependencies.
   * @param userModel the typeof User (injected by Nest)
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(
    @InjectModel(User) private readonly userModel: typeof User,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * @param userId the user id
   * @returns the user's 2FA columns (including the encrypted secret), or undefined
   */
  async findUser(userId: number): Promise<TwoFactorUser | undefined> {
    const user = await this.userModel.unscoped().findOne({
      where: { id: userId },
      attributes: ['id', 'email', 'twoFactorSecret', 'twoFactorEnabled'],
    });
    return user?.get({ plain: true });
  }

  /**
   * Saves a new secret while 2FA is still off (setup can be restarted).
   * @param userId the user id
   * @param encryptedSecret "iv:authTag:cipherText"
   */
  async saveSecret(userId: number, encryptedSecret: string): Promise<void> {
    await this.userModel.update(
      { twoFactorSecret: encryptedSecret },
      { where: { id: userId, twoFactorEnabled: false } },
    );
  }

  /**
   * Turns 2FA on and creates the backup codes, in one transaction:
   * either both happen or neither.
   *
   * @param userId the user id
   * @returns the 10 backup codes in plain text (only their hashes are stored)
   */
  async enable(userId: number): Promise<string[]> {
    return this.sequelize.transaction(async (transaction) => {
      await this.userModel.update(
        { twoFactorEnabled: true },
        { where: { id: userId }, transaction },
      );
      return this.generateBackupCodes(userId, transaction);
    });
  }

  /**
   * Turns 2FA off. The trigger trg_users_two_factor_off (migration 005) then
   * forgets the secret and deletes the backup codes.
   * @param userId the user id
   */
  async disable(userId: number): Promise<void> {
    await this.userModel.update(
      { twoFactorEnabled: false },
      { where: { id: userId } },
    );
  }

  /**
   * Replaces the user's backup codes with 10 new ones (SQL function generate_backup_codes).
   * @param userId the user id
   * @param transaction when called inside a transaction
   * @returns the new codes in plain text, e.g. ["K7QF-M2XA", ...]
   */
  async generateBackupCodes(
    userId: number,
    transaction?: Transaction,
  ): Promise<string[]> {
    const rows = await this.sequelize.query<{ code: string }>(
      'SELECT code FROM public.generate_backup_codes(:userId) AS code',
      { replacements: { userId }, type: QueryTypes.SELECT, transaction },
    );
    return rows.map((row) => row.code);
  }

  /**
   * Uses a backup code (SQL function use_backup_code): it works only once.
   * @param userId the user id
   * @param code the code typed by the user, in any format ("k7qf m2xa")
   * @returns true when an unused code matched
   */
  async useBackupCode(userId: number, code: string): Promise<boolean> {
    const row = await this.sequelize.query<{ used: boolean }>(
      'SELECT public.use_backup_code(:userId, :code) AS used',
      { replacements: { userId, code }, type: QueryTypes.SELECT, plain: true },
    );
    return row?.used ?? false;
  }

  /**
   * @param userId the user id
   * @returns how many backup codes are still unused
   */
  async countUnusedBackupCodes(userId: number): Promise<number> {
    const row = await this.sequelize.query<{ total: number }>(
      `SELECT count(*)::int AS total
       FROM public.two_factor_backup_codes
       WHERE user_id = :userId AND used_at IS NULL`,
      { replacements: { userId }, type: QueryTypes.SELECT, plain: true },
    );
    return row?.total ?? 0;
  }
}
