import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import useAuth from "../../auth/context/useAuth";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Spinner from "../../../shared/components/ui/Spinner";
import { toastAdded } from "../../../shared/store/toastsSlice";
import RoleFormModal from "../components/RoleFormModal";
import RolesTable from "../components/RolesTable";
import {
  createRole,
  deleteRole,
  fetchPermissions,
  fetchRoles,
  selectPermissionGroups,
  selectPermissionsError,
  selectRoles,
  selectRolesError,
  selectRolesErrorCode,
  selectRolesLoading,
  updateRole,
} from "../store/rolesSlice";

/**
 * The roles & permissions page (/admin/roles). Reading needs roles:read;
 * creating, editing and deleting need roles:manage (the buttons are hidden
 * without it, and the API checks it again).
 * @returns {JSX.Element}
 */
const AdminRolesView = () => {
  const { user, can, refreshUser } = useAuth();
  const dispatch = useDispatch();
  const roles = useSelector(selectRoles);
  const loading = useSelector(selectRolesLoading);
  const error = useSelector(selectRolesError);
  const errorCode = useSelector(selectRolesErrorCode);
  const permissionsError = useSelector(selectPermissionsError);
  const groups = useSelector(selectPermissionGroups);
  const canManage = can("roles:manage");

  const [roleForm, setRoleForm] = useState(null); // { role: Object|null } while the dialog is open
  const [roleToDelete, setRoleToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dispatch(fetchRoles());
    dispatch(fetchPermissions());
  }, [dispatch]);

  /**
   * Creates or updates a role from the dialog (errors stay in the form: a
   * duplicate name, a built-in role, an unknown permission...).
   * @param {{ name: string, description: string|null, isDefault: boolean, permissions: string[] }} input
   * @returns {Promise<void>}
   */
  const handleSaveRole = async (input) => {
    const saved = roleForm.role
      ? await dispatch(
          updateRole({ id: roleForm.role.id, role: input }),
        ).unwrap()
      : await dispatch(createRole(input)).unwrap();
    dispatch(
      toastAdded(
        `The ${saved.name} role was ${roleForm.role ? "updated" : "created"}.`,
        "success",
      ),
    );
    setRoleForm(null);
    // the logged-in user has this role: their permissions may have changed
    if (user.roles.some((role) => role.id === saved.id)) await refreshUser();
    // "default" moves from one role to another: reload so every badge is right
    if (input.isDefault) dispatch(fetchRoles({ force: true }));
  };

  /**
   * Deletes the role chosen in the confirmation. The API's message is shown
   * when it refuses (built-in role, or still given to users).
   * @returns {Promise<void>}
   */
  const handleConfirmDelete = async () => {
    try {
      setBusy(true);
      await dispatch(deleteRole(roleToDelete.id)).unwrap();
      dispatch(
        toastAdded(`The ${roleToDelete.name} role was deleted.`, "success"),
      );
    } catch (err) {
      dispatch(toastAdded(err.message, "danger"));
    } finally {
      setBusy(false);
      setRoleToDelete(null);
    }
  };

  if (errorCode === "FORBIDDEN" || errorCode === "NOT_FOUND") {
    return (
      <div className="card">
        <EmptyState
          icon="✦"
          title="You can't see the roles"
          text={error}
          action={
            <Button variant="secondary" to="/">
              Back to home
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="SYSTEM ADMINISTRATION"
        title="Roles & permissions"
        subtitle="A role is a set of permissions. Give roles to users from the users page."
        actions={
          canManage && (
            <Button onClick={() => setRoleForm({ role: null })}>
              New role
            </Button>
          )
        }
      />

      <Alert variant="danger" className="mb-3">
        {error || permissionsError}
      </Alert>

      {loading ? (
        <div className="card">
          <Spinner label="Loading roles..." />
        </div>
      ) : roles.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="✦"
            title="No roles yet"
            text="Create a role and choose what it allows."
          />
        </div>
      ) : (
        <RolesTable
          roles={roles}
          busy={busy}
          onOpen={(role) => setRoleForm({ role })}
          onDelete={setRoleToDelete}
        />
      )}

      <RoleFormModal
        state={roleForm}
        groups={groups}
        canManage={canManage}
        onSubmit={handleSaveRole}
        onClose={() => setRoleForm(null)}
      />

      <ConfirmModal
        show={Boolean(roleToDelete)}
        title="Delete this role?"
        message={
          roleToDelete &&
          `The ${roleToDelete.name} role will be removed. A role that is still given to users cannot be deleted.`
        }
        confirmLabel="Delete role"
        loading={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRoleToDelete(null)}
      />
    </>
  );
};

export default AdminRolesView;
