import { InputType, PickType } from '@nestjs/graphql';
import { UserDto } from '../../users/dto/user.dto.js';

/**
 * GraphQL input `ProfileInput`: first and last name, with the same validation
 * as UserInput (PickType copies the fields and their validation rules).
 */
@InputType('ProfileInput', {
  description: 'The new name of the logged-in user',
})
export class ProfileDto extends PickType(
  UserDto,
  ['firstName', 'lastName'] as const,
  InputType,
) {}
