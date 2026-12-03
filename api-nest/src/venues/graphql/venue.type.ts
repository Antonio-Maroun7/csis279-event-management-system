import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `Venue`. */
@ObjectType('Venue', { description: 'A place where events are held' })
export class VenueType {
  @Field(() => Int)
  id: number;

  @Field()
  name: string;

  @Field()
  address: string;

  @Field()
  city: string;

  @Field(() => Int, { description: 'No event here can have more seats' })
  maxCapacity: number;

  @Field(() => Int, { description: 'How many events are held here' })
  eventCount: number;

  @Field()
  createdAt: Date;

  @Field()
  updatedAt: Date;
}
