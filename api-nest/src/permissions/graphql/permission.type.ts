import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `Permission`. */
@ObjectType('Permission', {
  description: 'Something a role allows, e.g. "users:delete"',
})
export class PermissionType {
  @Field(() => Int, { description: 'Unique id' })
  id: number;

  @Field({ description: '"<resource>:<action>", e.g. "users:delete"' })
  code: string;

  @Field(() => String, {
    description: 'What the permission allows',
    nullable: true,
  })
  description: string | null;
}
