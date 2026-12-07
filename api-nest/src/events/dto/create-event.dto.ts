import { Field, InputType } from '@nestjs/graphql';
import { IsBoolean, IsOptional } from 'class-validator';
import { EventDto } from './event.dto.js';

/**
 * GraphQL input `CreateEventInput`: the event fields, and whether to publish it now.
 */
@InputType('CreateEventInput', {
  description: 'A new event (the values of EventInput, plus publish)',
})
export class CreateEventDto extends EventDto {
  @Field(() => Boolean, {
    nullable: true,
    description:
      'true: published right away; false or missing: saved as a draft',
  })
  @IsOptional()
  @IsBoolean({ message: 'publish must be true or false' })
  publish?: boolean | null;
}
