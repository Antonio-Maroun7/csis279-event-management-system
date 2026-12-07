import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { UserSummary, UsersRepository } from '../users.repository.js';

/**
 * One loader per request: every user name asked for while resolving a query
 * (e.g. `events { organizer { firstName } }`) is fetched in a single
 * SELECT ... WHERE id IN (...), instead of one query per event.
 */
@Injectable({ scope: Scope.REQUEST })
export class UsersLoader extends DataLoader<number, UserSummary | null> {
  /**
   * Creates the UsersLoader; Nest provides the dependencies.
   * @param usersRepository loads many users at once
   */
  constructor(usersRepository: UsersRepository) {
    super(async (ids) => {
      const users = await usersRepository.findSummariesByIds([...ids]);
      const byId = new Map(users.map((user) => [user.id, user]));
      return ids.map((id) => byId.get(id) ?? null); // same order as the ids asked for
    });
  }
}
