import { Field, Int, ObjectType } from '@nestjs/graphql';
import { UserType } from './user.type.js';

/** GraphQL type `UserPage`: one page of the admin users list. */
@ObjectType('UserPage', { description: 'One page of users' })
export class UserPageType {
  @Field(() => [UserType], { description: 'The rows of this page' })
  items: UserType[];

  @Field(() => Int, { description: 'Users matching the filter, on all pages' })
  total: number;

  @Field(() => Int, { description: "This page's number (the first is 1)" })
  page: number;

  @Field(() => Int, { description: 'Rows per page' })
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;
}
