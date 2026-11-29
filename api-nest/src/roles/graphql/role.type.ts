import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `Role`. */
@ObjectType('Role', { description: 'A set of permissions given to users' })
export class RoleType {
  @Field(() => Int)
  id: number;

  @Field()
  name: string;

  @Field(() => String, { nullable: true })
  description: string | null;

  @Field({ description: "Built-in roles (admin) can't be edited or deleted" })
  isSystem: boolean;

  @Field({ description: 'Given to newly registered accounts' })
  isDefault: boolean;

  @Field(() => [String], { description: 'Permission codes of this role' })
  permissions: string[];

  @Field(() => Int, { description: 'How many users have this role' })
  userCount: number;
}
