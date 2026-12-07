import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import useAuth from "../../auth/context/useAuth";
import forSession from "../../../shared/api/forSession";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Spinner from "../../../shared/components/ui/Spinner";
import { toastAdded } from "../../../shared/store/toastsSlice";
import TwoFactorStatusCard from "../components/TwoFactorStatusCard";
import AuthenticatorSetupCard from "../components/AuthenticatorSetupCard";
import ConfirmSetupCard from "../components/ConfirmSetupCard";
import AuthenticatorInfoCard from "../components/AuthenticatorInfoCard";
import BackupCodesCard from "../components/BackupCodesCard";
import BackupCodesModal from "../components/BackupCodesModal";
import CodeConfirmModal from "../components/CodeConfirmModal";
import FaceCheckInCard from "../../faceRecognition/components/FaceCheckInCard";
import FaceSignInCard from "../../faceRecognition/components/FaceSignInCard";
import {
  fetchMyFaceProfile,
  selectFaceProfile,
  selectFaceSaving,
  selectFaceStatus,
  setFaceLogin,
} from "../../faceRecognition/store/faceSlice";
import {
  disableTwoFactor,
  enableTwoFactor,
  getTwoFactorStatus,
  regenerateBackupCodes,
  startTwoFactorSetup,
} from "../services/twoFactorService";

/**
 * The security page (/security): turn 2FA on or off and manage the backup
 * codes; face check-in and "sign in with face".
 * After a 2FA change the session user is updated, so every page shows the new status.
 * @returns {JSX.Element}
 */
const SecuritySettingsView = () => {
  const { user, updateUser } = useAuth();
  const dispatch = useDispatch();
  const location = useLocation();

  const [status, setStatus] = useState(null); // { enabled, backupCodesLeft }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [setupData, setSetupData] = useState(null); // { qrCode, secret } while setting up
  const [starting, setStarting] = useState(false);
  const [backupCodes, setBackupCodes] = useState(null); // codes shown once in a dialog
  const [codeAction, setCodeAction] = useState(null); // "disable" | "regenerate"

  // shown after signing in with a backup code (sent by TwoFactorVerifyView)
  const usedBackupCode = location.state?.usedBackupCode;
  const backupCodesLeft = location.state?.backupCodesLeft;

  // the face check-in card (its own slice, shared with /face-check-in)
  const faceProfile = useSelector(selectFaceProfile);
  const faceStatus = useSelector(selectFaceStatus);
  const faceSaving = useSelector(selectFaceSaving);
  useEffect(() => {
    dispatch(fetchMyFaceProfile());
  }, [dispatch]);

  useEffect(() => {
    let cancelled = false;

    /**
     * Loads the 2FA status; the answer is dropped if the page was left or the session changed.
     * @returns {Promise<void>}
     */
    const loadStatus = async () => {
      try {
        const data = await forSession(() => getTwoFactorStatus());
        if (!cancelled) setStatus(data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadStatus();

    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Step 1: asks the API for a secret and its QR code.
   * @returns {Promise<void>}
   */
  const handleStartSetup = async () => {
    try {
      setStarting(true);
      setError("");
      setSetupData(await startTwoFactorSetup());
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  };

  /**
   * Step 2: confirms the first code, then shows the backup codes once.
   * Errors are shown inside ConfirmSetupCard (it catches what we throw).
   * @param {string} code the 6-digit code from the app
   * @returns {Promise<void>}
   */
  const handleEnable = async (code) => {
    const result = await enableTwoFactor(code);
    setSetupData(null);
    setStatus({ enabled: true, backupCodesLeft: result.backupCodes.length });
    updateUser({ twoFactorEnabled: true });
    setBackupCodes(result.backupCodes);
    dispatch(
      toastAdded("Two-factor authentication is now enabled.", "success"),
    );
  };

  /**
   * Disables 2FA or creates new backup codes, depending on the open dialog.
   * Errors are shown inside CodeConfirmModal.
   * @param {string} code the 6-digit code (or a backup code to disable)
   * @returns {Promise<void>}
   */
  const handleCodeAction = async (code) => {
    if (codeAction === "disable") {
      await disableTwoFactor(code);
      updateUser({ twoFactorEnabled: false });
      setStatus({ enabled: false, backupCodesLeft: 0 });
      dispatch(
        toastAdded("Two-factor authentication was turned off.", "success"),
      );
    } else {
      const codes = await regenerateBackupCodes(code);
      setStatus({ enabled: true, backupCodesLeft: codes.length });
      setBackupCodes(codes);
      dispatch(
        toastAdded(
          "New backup codes were created. The old ones no longer work.",
          "success",
        ),
      );
    }
    setCodeAction(null);
  };

  /**
   * Turns "sign in with face" on; the dialog shows the API's message on failure.
   * @param {string} password the current password
   * @returns {Promise<void>}
   * @throws {Error} e.g. "Your password is not correct"
   */
  const handleEnableFaceLogin = async (password) => {
    await dispatch(setFaceLogin({ enabled: true, password })).unwrap();
    dispatch(toastAdded("Sign in with face is on.", "success"));
  };

  /**
   * Turns "sign in with face" off (no password needed).
   * @returns {Promise<void>}
   */
  const handleDisableFaceLogin = async () => {
    try {
      setError("");
      await dispatch(setFaceLogin({ enabled: false })).unwrap();
      dispatch(toastAdded("Sign in with face was turned off.", "success"));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="page-narrow">
      <PageHeader
        eyebrow="ACCOUNT SECURITY"
        title="Security settings"
        subtitle="Protect your EventFlow account with two-factor authentication."
        actions={
          <Button variant="ghost" to="/profile">
            ← Back to profile
          </Button>
        }
      />

      {usedBackupCode && status?.enabled && (
        <Alert variant="info" className="mb-3">
          You signed in with a backup code ({backupCodesLeft} left). If you lost
          your phone, disable 2FA and set it up again, or generate new backup
          codes.
        </Alert>
      )}
      <Alert variant="danger" onClose={() => setError("")} className="mb-3">
        {error}
      </Alert>

      {loading ? (
        <div className="card">
          <Spinner label="Loading security settings..." />
        </div>
      ) : (
        status && (
          <>
            <TwoFactorStatusCard
              enabled={status.enabled}
              recommended={user.role !== "attendee"}
              settingUp={Boolean(setupData)}
              starting={starting}
              onSetup={handleStartSetup}
              onCancelSetup={() => setSetupData(null)}
              onDisable={() => setCodeAction("disable")}
            />

            <div className="grid grid-2 mt-4">
              {setupData ? (
                <>
                  <AuthenticatorSetupCard
                    qrCode={setupData.qrCode}
                    secret={setupData.secret}
                  />
                  <ConfirmSetupCard onConfirm={handleEnable} />
                </>
              ) : (
                <>
                  <AuthenticatorInfoCard enabled={status.enabled} />
                  {status.enabled && (
                    <BackupCodesCard
                      remaining={status.backupCodesLeft}
                      onRegenerate={() => setCodeAction("regenerate")}
                    />
                  )}
                </>
              )}
            </div>
          </>
        )
      )}

      <FaceCheckInCard
        profile={faceProfile}
        loading={faceStatus === "idle" || faceStatus === "loading"}
      />
      <FaceSignInCard
        profile={faceProfile}
        loading={faceStatus === "idle" || faceStatus === "loading"}
        saving={faceSaving}
        onEnable={handleEnableFaceLogin}
        onDisable={handleDisableFaceLogin}
      />

      <BackupCodesModal
        codes={backupCodes}
        onClose={() => setBackupCodes(null)}
      />

      <CodeConfirmModal
        show={codeAction === "disable"}
        title="Disable two-factor authentication?"
        message="Enter a code from your authenticator app (or a backup code). After this, only your password will be needed to sign in."
        confirmLabel="Disable 2FA"
        variant="danger-solid"
        tone="danger"
        allowBackupCode
        onSubmit={handleCodeAction}
        onClose={() => setCodeAction(null)}
      />
      <CodeConfirmModal
        show={codeAction === "regenerate"}
        title="Generate new backup codes?"
        message="Enter a code from your authenticator app. Your old backup codes will stop working."
        confirmLabel="Generate codes"
        onSubmit={handleCodeAction}
        onClose={() => setCodeAction(null)}
      />
    </div>
  );
};

export default SecuritySettingsView;
