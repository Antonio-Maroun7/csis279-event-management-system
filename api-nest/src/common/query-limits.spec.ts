import { buildSchema, getIntrospectionQuery, parse, validate } from 'graphql';
import { queryLimitsRule } from './query-limits.js';

// a schema where nesting can go on forever, like event → venue → events → …
const schema = buildSchema(`
  type Venue { id: Int! name: String! events: [Event!]! }
  type Event { id: Int! title: String! venue: Venue! }
  type Query { event(id: Int!): Event! }
`);

/**
 * @param query the GraphQL document to check
 * @param maxDepth the depth limit to apply
 * @param maxFields the field limit to apply
 * @returns the messages and codes of the validation errors
 */
const check = (query: string, maxDepth = 4, maxFields = 20) =>
  validate(schema, parse(query), [queryLimitsRule(maxDepth, maxFields)]).map(
    (error) => ({ message: error.message, code: error.extensions.code }),
  );

describe('queryLimitsRule', () => {
  it('accepts a query within the limits', () => {
    expect(check('{ event(id: 1) { id venue { name } } }')).toEqual([]);
  });

  it('refuses a query that is too deep, with code BAD_REQUEST', () => {
    const errors = check(
      '{ event(id: 1) { venue { events { venue { events { id } } } } } }',
    );
    expect(errors).toEqual([
      {
        message: 'This query is too deep (6 levels, at most 4)',
        code: 'BAD_REQUEST',
      },
    ]);
  });

  it('counts the depth through named and inline fragments', () => {
    const query = `
      { event(id: 1) { ...E } }
      fragment E on Event { venue { ... on Venue { events { venue { id } } } } }
    `;
    expect(check(query)[0].message).toContain('too deep (5 levels');
  });

  it('refuses a query selecting too many fields (aliases count)', () => {
    const aliases = Array.from({ length: 25 }, (_, i) => `a${i}: id`).join(' ');
    expect(check(`{ event(id: 1) { ${aliases} } }`)[0].message).toBe(
      'This query asks for too many fields (26, at most 20)',
    );
  });

  it('does not loop on a fragment cycle', () => {
    const query = `
      { event(id: 1) { ...A } }
      fragment A on Event { venue { events { ...A } } }
    `;
    expect(() => check(query)).not.toThrow();
  });

  it('ignores introspection, so GraphiQL can load the schema', () => {
    const errors = validate(schema, parse(getIntrospectionQuery()), [
      queryLimitsRule(4, 20),
    ]);
    expect(errors).toEqual([]);
  });
});
