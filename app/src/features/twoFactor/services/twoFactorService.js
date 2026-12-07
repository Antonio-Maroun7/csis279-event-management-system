import graphqlFetch from "../../../shared/api/graphqlFetch";

/**
 * query twoFactorStatus: the logged-in user's 2FA status.
 * @returns {Promise<{ enabled: boolean, backupCodesLeft: number }>}
 */
export const getTwoFactorStatus = async () => {
  const data = await graphqlFetch(
    `query TwoFactorStatus { twoFactorStatus { enabled backupCodesLeft } }`,
  );
  return data.twoFactorStatus;
};

/**
 * mutation setupTwoFactor: step 1, creates the secret and its QR code.
 * @returns {Promise<{ secret: string, otpauthUrl: string, qrCode: string }>}
 */
export const startTwoFactorSetup = async () => {
  const data = await graphqlFetch(
    `mutation SetupTwoFactor { setupTwoFactor { secret otpauthUrl qrCode } }`,
  );
  return data.setupTwoFactor;
};

/**
 * mutation enableTwoFactor: step 2, confirms a code and turns 2FA on.
 * @param {string} code the 6-digit code from the authenticator app
 * @returns {Promise<{ backupCodes: string[], user: { twoFactorEnabled: boolean } }>}
 *   the backup codes are only sent this once
 */
export const enableTwoFactor = async (code) => {
  const data = await graphqlFetch(
    `mutation EnableTwoFactor($input: TwoFactorCodeInput!) {
      enableTwoFactor(input: $input) { backupCodes user { id twoFactorEnabled } }
    }`,
    { input: { code } },
  );
  return data.enableTwoFactor;
};

/**
 * mutation disableTwoFactor: turns 2FA off.
 * @param {string} code the 6-digit code or a backup code
 * @returns {Promise<{ twoFactorEnabled: boolean }>} the user
 */
export const disableTwoFactor = async (code) => {
  const data = await graphqlFetch(
    `mutation DisableTwoFactor($input: TwoFactorCodeOrBackupInput!) {
      disableTwoFactor(input: $input) { id twoFactorEnabled }
    }`,
    { input: { code } },
  );
  return data.disableTwoFactor;
};

/**
 * mutation regenerateBackupCodes: the old codes stop working.
 * @param {string} code the 6-digit code from the authenticator app
 * @returns {Promise<string[]>} the new backup codes
 */
export const regenerateBackupCodes = async (code) => {
  const data = await graphqlFetch(
    `mutation RegenerateBackupCodes($input: TwoFactorCodeInput!) {
      regenerateBackupCodes(input: $input)
    }`,
    { input: { code } },
  );
  return data.regenerateBackupCodes;
};
