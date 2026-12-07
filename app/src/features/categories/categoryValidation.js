import {
  collectErrors,
  maxLength,
  required,
} from "../../shared/utils/validators";

/**
 * Same rules as the backend: name required, at most 100 characters
 * (VARCHAR(100)); description optional, at most 500.
 * @param {{ name: string, description?: string }} values the form values
 * @returns {Object<string, string>} one message per invalid field
 */
export const validateCategory = (values) =>
  collectErrors({
    name:
      required(values.name, "Category name") ||
      maxLength(values.name, 100, "Category name"),
    description: maxLength(values.description, 500, "Description"),
  });
