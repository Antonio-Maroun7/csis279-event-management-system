import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `Category`. */
@ObjectType('Category', {
  description: 'A kind of event: Music, Tech Talks, Sports...',
})
export class CategoryType {
  @Field(() => Int, { description: 'Unique id' })
  id: number;

  @Field({ description: 'Category name (unique, case ignored)' })
  name: string;

  @Field(() => String, {
    description:
      'What kind of events belong here (optional, at most 500 characters)',
    nullable: true,
  })
  description: string | null;

  @Field({ description: 'false: hidden, new events cannot use it' })
  isActive: boolean;

  @Field(() => Int, { description: 'How many events use this category' })
  eventCount: number;

  @Field({ description: 'When it was created' })
  createdAt: Date;

  @Field({ description: 'When it was last changed' })
  updatedAt: Date;
}
