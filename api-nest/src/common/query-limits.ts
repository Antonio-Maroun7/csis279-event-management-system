import {
  ASTVisitor,
  FragmentDefinitionNode,
  GraphQLError,
  Kind,
  OperationDefinitionNode,
  SelectionSetNode,
  ValidationContext,
} from 'graphql';

/** The deepest nesting an operation may use (event → venue → events → … counts one per level). */
export const MAX_QUERY_DEPTH = 8;

/**
 * The most fields one operation may select in total (fragments expanded).
 * The largest query of the React app selects about 60.
 */
export const MAX_QUERY_FIELDS = 300;

/** What a selection set measures: its depth and how many fields it selects. */
interface Measure {
  depth: number;
  fields: number;
}

/**
 * Measures a selection set, following fragment spreads and inline fragments.
 * Introspection fields (`__schema`, `__type`, `__typename`) are not counted:
 * GraphiQL's own schema query is deeper than any real query.
 *
 * @param selectionSet the selections to measure
 * @param fragments the named fragments of the document
 * @param visiting fragment names on the current path (a cycle is reported by
 *   another GraphQL rule; it must not loop forever here)
 * @returns the depth below this set and the number of fields it selects
 */
const measure = (
  selectionSet: SelectionSetNode | undefined,
  fragments: Record<string, FragmentDefinitionNode>,
  visiting: Set<string>,
): Measure => {
  let depth = 0;
  let fields = 0;
  for (const selection of selectionSet?.selections ?? []) {
    if (selection.kind === Kind.FIELD) {
      if (selection.name.value.startsWith('__')) continue;
      const child = measure(selection.selectionSet, fragments, visiting);
      depth = Math.max(depth, 1 + child.depth);
      fields += 1 + child.fields;
    } else if (selection.kind === Kind.INLINE_FRAGMENT) {
      const child = measure(selection.selectionSet, fragments, visiting);
      depth = Math.max(depth, child.depth);
      fields += child.fields;
    } else {
      const name = selection.name.value;
      const fragment = fragments[name];
      if (!fragment || visiting.has(name)) continue;
      visiting.add(name);
      const child = measure(fragment.selectionSet, fragments, visiting);
      visiting.delete(name);
      depth = Math.max(depth, child.depth);
      fields += child.fields;
    }
  }
  return { depth, fields };
};

/**
 * GraphQL validation rule that refuses an operation nested deeper than
 * `maxDepth` or selecting more than `maxFields` fields, before anything runs:
 * a malicious query like `event { venue { events { venue { events … } } } }`
 * could otherwise make the API load thousands of rows.
 * The error carries `extensions.code = "BAD_REQUEST"`.
 *
 * Used in app.module.ts through Apollo's `validationRules` (also applied to
 * subscriptions received over graphql-ws).
 *
 * @param maxDepth the deepest allowed nesting (default MAX_QUERY_DEPTH)
 * @param maxFields the most fields allowed in one operation (default MAX_QUERY_FIELDS)
 * @returns a validation rule for `validationRules`
 */
export const queryLimitsRule =
  (maxDepth = MAX_QUERY_DEPTH, maxFields = MAX_QUERY_FIELDS) =>
  (context: ValidationContext): ASTVisitor => {
    const fragments: Record<string, FragmentDefinitionNode> = {};
    for (const definition of context.getDocument().definitions) {
      if (definition.kind === Kind.FRAGMENT_DEFINITION) {
        fragments[definition.name.value] = definition;
      }
    }

    return {
      OperationDefinition(operation: OperationDefinitionNode) {
        const { depth, fields } = measure(
          operation.selectionSet,
          fragments,
          new Set(),
        );
        if (depth > maxDepth) {
          context.reportError(
            new GraphQLError(
              `This query is too deep (${depth} levels, at most ${maxDepth})`,
              { nodes: [operation], extensions: { code: 'BAD_REQUEST' } },
            ),
          );
        } else if (fields > maxFields) {
          context.reportError(
            new GraphQLError(
              `This query asks for too many fields (${fields}, at most ${maxFields})`,
              { nodes: [operation], extensions: { code: 'BAD_REQUEST' } },
            ),
          );
        }
      },
    };
  };
