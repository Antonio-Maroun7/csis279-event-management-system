import {
  collectErrors,
  email,
  maxLength,
  password,
  required,
} from "../../shared/utils/validators";

/**
 * @param {{ email: string, password: string }} values the login form
 * @returns {Object<string, string>} one message per invalid field
 */
export const validateLogin = (values) =>
  collectErrors({
    email: email(values.email),
    password: values.password ? undefined : "Password is required",
  });

/**
 * @param {{ firstName: string, lastName: string, email: string, password: string, confirmPassword: string }} values the register form
 * @returns {Object<string, string>} one message per invalid field
 */
export const validateRegister = (values) =>
  collectErrors({
    firstName:
      required(values.firstName, "First name") ||
      maxLength(values.firstName, 60, "First name"),
    lastName:
      required(values.lastName, "Last name") ||
      maxLength(values.lastName, 60, "Last name"),
    email: email(values.email),
    password: password(values.password),
    confirmPassword:
      values.confirmPassword !== values.password
        ? "Passwords do not match"
        : undefined,
  });
