import { Field, Int, ObjectType } from '@nestjs/graphql';
import { UserType } from './user.type.js';

/** GraphQL type `UserPage`: one page of the admin users list. */
@ObjectType('UserPage')
export class UserPageType {
  @Field(() => [UserType])
  items: UserType[];

  @Field(() => Int, { description: 'Users matching the filter, on all pages' })
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;
}
