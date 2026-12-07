import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "../../../shared/components/layout/AuthLayout";
import useAuth from "../context/useAuth";
import FaceLoginForm from "../components/FaceLoginForm";
import LoginForm from "../components/LoginForm";

const FEATURES = [
  { title: "Seat availability", text: "See how many seats are left." },
  { title: "Secure access", text: "Role-based access and optional 2FA." },
  { title: "Easy management", text: "Organizers publish and manage events." },
];

/**
 * The login page: step 1 with the password, or with the face (opt-in);
 * accounts with 2FA continue on /2fa either way. The typed email is kept when
 * switching between the two.
 * @returns {JSX.Element}
 */
const LoginView = () => {
  const { login, startFaceLogin, loginWithFace } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  // "password" | "face", and the email carried from one form to the other
  const [mode, setMode] = useState("password");
  const [email, setEmail] = useState("");

  /**
   * After step 1: 2FA on → the code page (keep "from" so we can return there
   * after); otherwise GuestRoute redirects automatically once the user is set.
   * @param {{ requiresTwoFactor: boolean }} result what the login thunk answered
   */
  const continueAfterFirstFactor = (result) => {
    if (result.requiresTwoFactor) {
      navigate("/2fa", { state: location.state });
    }
  };

  /**
   * @param {{ email: string, password: string, remember: boolean }} values the form
   * @returns {Promise<void>} resolves once logged in (or sent to the 2FA page)
   * @throws {ApiError} when the credentials are refused or the email is locked
   */
  const handleLogin = async ({ email: typed, password, remember }) => {
    continueAfterFirstFactor(await login(typed.trim(), password, remember));
  };

  /**
   * @param {{ email: string, challengeToken: string, frontImage: string, turnedImage: string }} input
   * @returns {Promise<void>} resolves once logged in (or sent to the 2FA page)
   * @throws {ApiError} "Face sign-in failed. Try again or use your password.", a photo problem, a lock
   */
  const handleFaceLogin = async (input) => {
    continueAfterFirstFactor(await loginWithFace(input));
  };

  /**
   * @param {"password"|"face"} next the form to show
   * @returns {(typed: string) => void} switches, keeping the typed email
   */
  const switchTo = (next) => (typed) => {
    setEmail(typed);
    setMode(next);
  };

  return (
    <AuthLayout
      eyebrow="EVENT MANAGEMENT"
      title="Everything your event needs, in one place."
      text="Create, discover and manage memorable events with clear seat availability and secure, role-based access."
      features={FEATURES}
    >
      {mode === "face" ? (
        <FaceLoginForm
          initialEmail={email}
          startChallenge={startFaceLogin}
          onSubmit={handleFaceLogin}
          onUsePassword={switchTo("password")}
        />
      ) : (
        <LoginForm
          onSubmit={handleLogin}
          initialEmail={email}
          onUseFace={switchTo("face")}
          notice={location.state?.from ? "Please sign in to continue." : ""}
        />
      )}
    </AuthLayout>
  );
};

export default LoginView;
