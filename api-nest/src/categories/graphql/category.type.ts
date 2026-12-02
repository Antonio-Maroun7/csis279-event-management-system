import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `Category`. */
@ObjectType('Category', {
  description: 'A kind of event: Music, Tech Talks, Sports...',
})
export class CategoryType {
  @Field(() => Int)
  id: number;

  @Field()
  name: string;

  @Field(() => String, { nullable: true })
  description: string | null;

  @Field({ description: 'false: hidden, new events cannot use it' })
  isActive: boolean;

  @Field(() => Int, { description: 'How many events use this category' })
  eventCount: number;

  @Field()
  createdAt: Date;

  @Field()
  updatedAt: Date;
}
