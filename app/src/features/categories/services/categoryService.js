import graphqlFetch from "../../../shared/api/graphqlFetch";
import { compactFilter } from "../../../shared/utils/format";

// every operation returns the same fields, so the slice can swap a category
// for the one the API sends back
const CATEGORY = `id name description isActive eventCount createdAt updatedAt`;

/**
 * query categories: sorted by name. Hidden ones (isActive: false) are only
 * returned when asked for with includeInactive.
 * @param {{ search?: string, includeInactive?: boolean }} [filter]
 * @returns {Promise<Array<{ id: number, name: string, description: string|null,
 *   isActive: boolean, eventCount: number, createdAt: string, updatedAt: string }>>}
 */
export const getCategories = async (filter = {}) => {
  const data = await graphqlFetch(
    `query Categories($filter: CategoryFilterInput) {
      categories(filter: $filter) { ${CATEGORY} }
    }`,
    { filter: compactFilter(filter) },
  );
  return data.categories;
};

/**
 * mutation createCategory (needs categories:create).
 * @param {{ name: string, description?: string|null, isActive?: boolean }} input
 * @returns {Promise<Object>} the new category
 * @throws {ApiError} e.g. CONFLICT when the name already exists
 */
export const createCategory = async (input) => {
  const data = await graphqlFetch(
    `mutation CreateCategory($input: CategoryInput!) {
      createCategory(input: $input) { ${CATEGORY} }
    }`,
    { input },
  );
  return data.createCategory;
};

/**
 * mutation updateCategory (needs categories:update). All the fields are sent:
 * the API replaces the category, so a missing isActive would turn into true.
 * @param {number} id
 * @param {{ name: string, description?: string|null, isActive?: boolean }} input
 * @returns {Promise<Object>} the updated category
 * @throws {ApiError} e.g. CONFLICT when the name already exists
 */
export const updateCategory = async (id, input) => {
  const data = await graphqlFetch(
    `mutation UpdateCategory($id: Int!, $input: CategoryInput!) {
      updateCategory(id: $id, input: $input) { ${CATEGORY} }
    }`,
    { id, input },
  );
  return data.updateCategory;
};

/**
 * mutation deleteCategory (needs categories:delete).
 * @param {number} id
 * @returns {Promise<boolean>} true
 * @throws {ApiError} e.g. CONFLICT when events use the category
 */
export const deleteCategory = async (id) => {
  const data = await graphqlFetch(
    `mutation DeleteCategory($id: Int!) { deleteCategory(id: $id) }`,
    { id },
  );
  return data.deleteCategory;
};
