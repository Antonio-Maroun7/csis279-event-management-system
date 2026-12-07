import { InputType } from '@nestjs/graphql';
import { CreateUserDto } from '../../users/dto/create-user.dto.js';

/**
 * GraphQL input `RegisterInput`: first name, last name, email and password,
 * with the same validation as CreateUserInput. The role is never chosen by the
 * user: the database gives new accounts the default role (attendee).
 */
@InputType('RegisterInput', { description: 'A new attendee account' })
export class RegisterDto extends CreateUserDto {}
