import { Field, InputType, Int } from '@nestjs/graphql';
import { ArrayMinSize, IsArray, IsInt, Min } from 'class-validator';

const MESSAGE = 'roleIds must be a list of role ids';

/**
 * GraphQL input `UserRolesInput`, used by updateUserRoles.
 */
@InputType('UserRolesInput', {
  description: 'The complete list of roles of a user',
})
export class UserRolesDto {
  @Field(() => [Int], {
    description: "The user's new roles (replaces the old list)",
  })
  @IsArray({ message: MESSAGE })
  @ArrayMinSize(1, { message: 'A user needs at least one role' })
  @IsInt({ each: true, message: MESSAGE })
  @Min(1, { each: true, message: MESSAGE })
  roleIds: number[];
}
