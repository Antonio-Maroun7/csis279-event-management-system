import AuthLayout from "../../../shared/components/layout/AuthLayout";
import useAuth from "../context/useAuth";
import RegisterForm from "../components/RegisterForm";

const FEATURES = [
  { title: "One account", text: "Manage your profile in one place." },
  { title: "Find events", text: "Search by title, category or city." },
  { title: "Secure access", text: "Protect your account with optional 2FA." },
];

/**
 * The register page. The API logs the new user in and GuestRoute redirects.
 * @returns {JSX.Element}
 */
const RegisterView = () => {
  const { register } = useAuth();

  /**
   * @param {{ firstName: string, lastName: string, email: string, password: string }} values the form
   * @returns {Promise<void>} resolves when the account exists and the user is logged in
   */
  const handleRegister = async ({ firstName, lastName, email, password }) => {
    await register({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      password,
    });
  };

  return (
    <AuthLayout
      eyebrow="JOIN THE EXPERIENCE"
      title="Your next event starts here."
      text="Discover local events, filter them by category or city and see how many seats are left."
      features={FEATURES}
    >
      <RegisterForm onSubmit={handleRegister} />
    </AuthLayout>
  );
};

export default RegisterView;
