import { Field, InputType, Int } from '@nestjs/graphql';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * GraphQL input `NotificationFilterInput` for the notifications list (the bell).
 */
@InputType('NotificationFilterInput', {
  description: 'Filters of the notification list',
})
export class NotificationFilterDto {
  // explicit type: "boolean | null" can't be guessed by GraphQL (UndefinedTypeError)
  @Field(() => Boolean, {
    nullable: true,
    description: 'Only the unread ones (default false)',
  })
  @IsOptional()
  @IsBoolean({ message: 'unreadOnly must be true or false' })
  unreadOnly?: boolean | null;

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
    description: 'Notifications per page, 1 to 50 (default 10)',
  })
  @IsOptional()
  @IsInt({ message: 'Limit must be between 1 and 50' })
  @Min(1, { message: 'Limit must be between 1 and 50' })
  @Max(50, { message: 'Limit must be between 1 and 50' })
  limit?: number | null;
}
