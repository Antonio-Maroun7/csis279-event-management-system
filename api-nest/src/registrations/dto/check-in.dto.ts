import { Field, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsInt, IsString, Matches, Min } from 'class-validator';

/**
 * GraphQL input `CheckInInput`: the code the organizer typed or scanned at the door.
 * "  evt-x8k2p9t " is accepted and becomes "EVT-X8K2P9T".
 */
@InputType('CheckInInput', {
  description: 'The ticket code typed or scanned at the door',
})
export class CheckInDto {
  @Field(() => Int, { description: 'Id of the event' })
  @IsInt({ message: 'eventId must be an event id' })
  @Min(1, { message: 'eventId must be an event id' })
  eventId: number;

  @Field({ description: 'e.g. EVT-X8K2P9T' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: 'Ticket code must be text' })
  @Matches(/^EVT-[A-Z0-9]{7}$/, {
    message: 'A ticket code looks like EVT-X8K2P9T',
  })
  ticketCode: string;
}
