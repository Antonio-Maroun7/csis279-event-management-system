import {
  collectErrors,
  maxLength,
  required,
} from "../../shared/utils/validators";

/**
 * @param {{ name: string, description: string }} values the role form
 * @returns {Object<string, string>} one message per invalid field
 */
export const validateRole = (values) =>
  collectErrors({
    name: required(values.name, "Name") || maxLength(values.name, 50, "Name"),
  });
