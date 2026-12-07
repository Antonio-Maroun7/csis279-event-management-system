import {
  collectErrors,
  email,
  maxLength,
  password,
  required,
} from "../../shared/utils/validators";

/**
 * @param {{ firstName: string, lastName: string }} values the profile form
 * @returns {Object<string, string>} one message per invalid field
 */
export const validateProfile = (values) =>
  collectErrors({
    firstName:
      required(values.firstName, "First name") ||
      maxLength(values.firstName, 60, "First name"),
    lastName:
      required(values.lastName, "Last name") ||
      maxLength(values.lastName, 60, "Last name"),
  });

/**
 * @param {{ currentPassword: string, newPassword: string, confirmPassword: string }} values
 *   the change-password form
 * @returns {Object<string, string>} one message per invalid field
 */
export const validateChangePassword = (values) =>
  collectErrors({
    currentPassword: values.currentPassword
      ? undefined
      : "Current password is required",
    newPassword:
      password(values.newPassword) ||
      (values.newPassword === values.currentPassword
        ? "New password must be different from the current password"
        : undefined),
    confirmPassword:
      values.confirmPassword !== values.newPassword
        ? "Passwords do not match"
        : undefined,
  });

/**
 * Admin form to edit a user: the profile fields plus the email.
 * @param {{ firstName: string, lastName: string, email: string }} values
 * @returns {Object<string, string>} one message per invalid field
 */
export const validateUserEdit = (values) =>
  collectErrors({
    ...validateProfile(values),
    email: email(values.email) || maxLength(values.email, 255, "Email"),
  });

/**
 * Admin form to create a user: same as the edit form plus the first password.
 * @param {{ firstName: string, lastName: string, email: string, password: string }} values
 * @returns {Object<string, string>} one message per invalid field
 */
export const validateUserCreate = (values) =>
  collectErrors({
    ...validateUserEdit(values),
    password: password(values.password),
  });
