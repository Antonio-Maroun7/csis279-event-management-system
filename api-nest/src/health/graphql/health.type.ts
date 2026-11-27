import { Field, Float, ObjectType } from '@nestjs/graphql';

/**
 * Result of the health check, as GraphQL type `Health`.
 * The descriptions appear in src/schema.gql and in the Apollo Sandbox docs.
 */
@ObjectType('Health', {
  description: 'Tells whether the API and the database are running',
})
export class HealthType {
  @Field({ description: '"ok" when the API answers' })
  status: string;

  @Field({ description: '"connected" when PostgreSQL answers' })
  database: string;

  @Field({ description: 'NOW() as returned by PostgreSQL' })
  databaseTime: Date;

  @Field(() => Float, { description: 'Seconds since the API started' })
  uptimeSeconds: number;
}
