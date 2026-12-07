import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `Venue`. */
@ObjectType('Venue', { description: 'A place where events are held' })
export class VenueType {
  @Field(() => Int, { description: 'Unique id' })
  id: number;

  @Field({ description: 'Venue name (unique within its city)' })
  name: string;

  @Field({ description: 'Street address' })
  address: string;

  @Field({ description: 'City (e.g. Koura, Beirut)' })
  city: string;

  @Field(() => Int, { description: 'No event here can have more seats' })
  maxCapacity: number;

  @Field(() => Int, { description: 'How many events are held here' })
  eventCount: number;

  @Field({ description: 'When it was created' })
  createdAt: Date;

  @Field({ description: 'When it was last changed' })
  updatedAt: Date;
}
