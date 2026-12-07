import { useState } from "react";
import { useDispatch } from "react-redux";
import useAuth from "../../auth/context/useAuth";
import PageHeader from "../../../shared/components/ui/PageHeader";
import { toastAdded } from "../../../shared/store/toastsSlice";
import ProfileHeader from "../components/ProfileHeader";
import ProfileDetails from "../components/ProfileDetails";
import ProfileForm from "../components/ProfileForm";
import SecurityCard from "../components/SecurityCard";
import ChangePasswordModal from "../components/ChangePasswordModal";
import { updateMyProfile } from "../services/userService";

/**
 * The profile page (/profile): account information, edit name, change password.
 * @returns {JSX.Element}
 */
const ProfileView = () => {
  const { user, updateUser, changePassword } = useAuth();
  const dispatch = useDispatch();
  const [editing, setEditing] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  /**
   * Saves the new name; updateUser puts it in the session so the topbar changes too.
   * @param {{ firstName: string, lastName: string }} values the profile form
   * @returns {Promise<void>}
   */
  const handleSaveProfile = async ({ firstName, lastName }) => {
    const updated = await updateMyProfile({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
    });
    updateUser({ firstName: updated.firstName, lastName: updated.lastName });
    setEditing(false);
    dispatch(toastAdded("Your profile was updated.", "success"));
  };

  /**
   * Changes the password. The session continues with the new token the API
   * returns (changePassword saves it), so the user stays logged in.
   * @param {{ currentPassword: string, newPassword: string }} values the form
   * @returns {Promise<void>}
   */
  const handleChangePassword = async ({ currentPassword, newPassword }) => {
    await changePassword({ currentPassword, newPassword });
    setShowPasswordModal(false);
    dispatch(toastAdded("Your password was changed.", "success"));
  };

  return (
    <div className="page-narrow">
      <PageHeader
        eyebrow="ACCOUNT"
        title="Profile & preferences"
        subtitle="Review your account information and security settings."
      />

      <ProfileHeader
        user={user}
        editing={editing}
        onEdit={() => setEditing(true)}
      />

      <div className="grid grid-2 mt-4">
        <section className="card card-pad">
          <div className="eyebrow">
            {editing ? "EDIT PROFILE" : "PERSONAL INFORMATION"}
          </div>
          {editing ? (
            <ProfileForm
              user={user}
              onSave={handleSaveProfile}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <ProfileDetails user={user} />
          )}
        </section>

        <SecurityCard
          user={user}
          onChangePassword={() => setShowPasswordModal(true)}
        />
      </div>

      <ChangePasswordModal
        show={showPasswordModal}
        onSubmit={handleChangePassword}
        onClose={() => setShowPasswordModal(false)}
      />
    </div>
  );
};

export default ProfileView;
