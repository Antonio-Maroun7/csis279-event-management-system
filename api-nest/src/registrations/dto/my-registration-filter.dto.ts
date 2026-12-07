import { Field, InputType, Int } from '@nestjs/graphql';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { RegistrationTab } from '../registration-status.enum.js';

/**
 * GraphQL input `MyRegistrationFilterInput` for the attendee's "My tickets" page.
 */
@InputType('MyRegistrationFilterInput', {
  description: "Filters of the user's registrations (My tickets)",
})
export class MyRegistrationFilterDto {
  @Field(() => RegistrationTab, {
    description: 'UPCOMING (the default), PAST or CANCELLED',
    nullable: true,
  })
  @IsOptional()
  @IsEnum(RegistrationTab, { message: 'Unknown tab' })
  tab?: RegistrationTab | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Page number, from 1 (default 1)',
  })
  @IsOptional()
  @IsInt({ message: 'Page must be a whole number' })
  @Min(1, { message: 'Page must be 1 or more' })
  page?: number | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Registrations per page, 1 to 50 (default 10)',
  })
  @IsOptional()
  @IsInt({ message: 'Limit must be between 1 and 50' })
  @Min(1, { message: 'Limit must be between 1 and 50' })
  @Max(50, { message: 'Limit must be between 1 and 50' })
  limit?: number | null;
}
