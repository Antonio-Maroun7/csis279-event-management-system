import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `Permission`. */
@ObjectType('Permission', {
  description: 'Something a role allows, e.g. "users:delete"',
})
export class PermissionType {
  @Field(() => Int)
  id: number;

  @Field({ description: '"<resource>:<action>", e.g. "users:delete"' })
  code: string;

  @Field(() => String, { nullable: true })
  description: string | null;
}
