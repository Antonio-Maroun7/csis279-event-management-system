import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import useAuth from "../../auth/context/useAuth";
import useDebounce from "../../../shared/hooks/useDebounce";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Pagination from "../../../shared/components/ui/Pagination";
import Spinner from "../../../shared/components/ui/Spinner";
import StatCard from "../../../shared/components/ui/StatCard";
import { getFullName } from "../../../shared/utils/format";
import { toastAdded } from "../../../shared/store/toastsSlice";
import { fetchRoles, selectRoles } from "../../roles/store/rolesSlice";
import UserFilters from "../components/UserFilters";
import UserFormModal from "../components/UserFormModal";
import UserRolesModal from "../components/UserRolesModal";
import UsersTable from "../components/UsersTable";
import {
  createUser,
  deleteUser,
  fetchUsers,
  resetUserTwoFactor,
  selectUsersError,
  selectUsersErrorCode,
  selectUsersLoading,
  selectUsersPage,
  updateUser as updateUserThunk,
  updateUserRoles,
} from "../store/usersSlice";

const PAGE_SIZE = 8;

/**
 * The admin users page (/admin/users, needs users:read). The filters live in
 * the URL (?search=&roleId=&page=) so a refresh or the back button keeps them.
 * @returns {JSX.Element}
 */
const AdminUsersView = () => {
  const { user: currentUser, can, updateUser, refreshUser } = useAuth();
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    items: users,
    page,
    total,
    totalPages,
  } = useSelector(selectUsersPage);
  const loading = useSelector(selectUsersLoading);
  const error = useSelector(selectUsersError);
  const errorCode = useSelector(selectUsersErrorCode);
  const roles = useSelector(selectRoles);
  const canReadRoles = can("roles:read");

  // filters from the URL
  const search = searchParams.get("search") ?? "";
  const roleId = searchParams.get("roleId") ?? "";
  const currentPage = Math.max(1, Number(searchParams.get("page")) || 1);

  const [searchInput, setSearchInput] = useState(search);
  const [seenSearch, setSeenSearch] = useState(search);
  const debouncedSearch = useDebounce(searchInput.trim());
  const writtenSearch = useRef(search);

  const [userForm, setUserForm] = useState(null); // { user: Object|null } while the form is open
  const [userToEditRoles, setUserToEditRoles] = useState(null);
  const [userToDelete, setUserToDelete] = useState(null);
  const [userToReset, setUserToReset] = useState(null);
  const [busy, setBusy] = useState(false);

  // the URL changed from outside (back button): show its search text
  if (search !== seenSearch) {
    setSeenSearch(search);
    setSearchInput(search);
  }

  /**
   * Changes some URL parameters (an empty value removes the parameter).
   * @param {Object<string, string|number|null>} changes
   */
  const updateParams = useCallback(
    (changes) =>
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        Object.entries(changes).forEach(([key, value]) =>
          value ? next.set(key, value) : next.delete(key),
        );
        return next;
      }),
    [setSearchParams],
  );

  // the search text reaches the URL (and the API) only after the user stopped typing
  useEffect(() => {
    if (debouncedSearch !== writtenSearch.current) {
      writtenSearch.current = debouncedSearch;
      updateParams({ search: debouncedSearch, page: null });
    }
  }, [debouncedSearch, updateParams]);

  const filter = useMemo(
    () => ({
      search: search || undefined,
      roleId: roleId ? Number(roleId) : undefined,
      page: currentPage,
      limit: PAGE_SIZE,
    }),
    [search, roleId, currentPage],
  );

  useEffect(() => {
    dispatch(fetchUsers({ filter }));
  }, [dispatch, filter]);

  // the roles feed the filter, the role dialog and the stat cards
  useEffect(() => {
    if (canReadRoles) dispatch(fetchRoles());
  }, [dispatch, canReadRoles]);

  /**
   * Loads the list again (after a create / delete), without the spinner.
   * @returns {Promise<void>}
   */
  const reload = useCallback(
    () => dispatch(fetchUsers({ filter, force: true })),
    [dispatch, filter],
  );

  /**
   * Shows a success toast.
   * @param {string} message
   */
  const notify = (message) => dispatch(toastAdded(message, "success"));

  /**
   * Shows the API's message (e.g. "You can't delete your own account") as a toast.
   * @param {Error} err
   */
  const notifyError = (err) => dispatch(toastAdded(err.message, "danger"));

  /**
   * Creates or edits a user from the form dialog (errors stay in the form).
   * Editing your own account also updates the name in the top bar.
   * @param {{ firstName: string, lastName: string, email: string, password?: string }} values
   * @returns {Promise<void>}
   */
  const handleSaveUser = async ({ firstName, lastName, email, password }) => {
    const input = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
    };

    if (userForm.user) {
      const updated = await dispatch(
        updateUserThunk({ id: userForm.user.id, input }),
      ).unwrap();
      if (updated.id === currentUser.id) {
        updateUser({
          firstName: updated.firstName,
          lastName: updated.lastName,
          email: updated.email,
        });
      }
      notify(`${getFullName(updated)} was updated.`);
    } else {
      const created = await dispatch(
        createUser({ ...input, password }),
      ).unwrap();
      notify(`${getFullName(created)} was created.`);
      reload();
    }
    setUserForm(null);
  };

  /**
   * Saves the roles chosen in the dialog (errors stay in the dialog). When the
   * logged-in user's own roles changed, the session is reloaded so the menus
   * and the permissions follow; the role counts are reloaded too.
   * @param {number[]} roleIds
   * @returns {Promise<void>}
   */
  const handleSaveRoles = async (roleIds) => {
    const updated = await dispatch(
      updateUserRoles({ id: userToEditRoles.id, roleIds }),
    ).unwrap();
    if (updated.id === currentUser.id) await refreshUser();
    if (canReadRoles) dispatch(fetchRoles({ force: true }));
    notify(`The roles of ${getFullName(updated)} were updated.`);
    setUserToEditRoles(null);
  };

  /**
   * Deletes the user chosen in the confirmation. The API refuses to delete
   * your own account or a user who owns events: its message is shown.
   * @returns {Promise<void>}
   */
  const handleConfirmDelete = async () => {
    try {
      setBusy(true);
      await dispatch(deleteUser(userToDelete.id)).unwrap();
      notify(`${getFullName(userToDelete)} was deleted.`);

      // deleting the last user of a page goes back one page
      if (users.length === 1 && currentPage > 1) {
        updateParams({ page: currentPage - 1 > 1 ? currentPage - 1 : null });
      } else {
        reload();
      }
      if (canReadRoles) dispatch(fetchRoles({ force: true }));
    } catch (err) {
      notifyError(err);
    } finally {
      setBusy(false);
      setUserToDelete(null);
    }
  };

  /**
   * Turns off the 2FA of the user chosen in the confirmation.
   * @returns {Promise<void>}
   */
  const handleConfirmResetTwoFactor = async () => {
    try {
      setBusy(true);
      await dispatch(resetUserTwoFactor(userToReset.id)).unwrap();
      notify(
        `Two-factor authentication was reset for ${getFullName(userToReset)}. They can sign in with their password only.`,
      );
    } catch (err) {
      notifyError(err);
    } finally {
      setBusy(false);
      setUserToReset(null);
    }
  };

  if (errorCode === "FORBIDDEN" || errorCode === "NOT_FOUND") {
    return (
      <div className="card">
        <EmptyState
          icon="◎"
          title="You can't see the users"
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
        title="User management"
        subtitle="Create accounts, assign roles, reset two-factor authentication and remove inactive users."
        actions={
          can("users:create") && (
            <Button onClick={() => setUserForm({ user: null })}>
              New user
            </Button>
          )
        }
      />

      {canReadRoles && roles.length > 0 && (
        <div className="grid grid-4">
          {roles.map((role) => (
            <StatCard
              key={role.id}
              label={role.name}
              value={role.userCount}
              icon="◎"
              hint={role.description ?? "Users with this role"}
            />
          ))}
        </div>
      )}

      <div className="section-head mt-4">
        <div>
          <h2 className="section-title">All users</h2>
          <p className="subtitle">{total} users match the filters.</p>
        </div>
        <UserFilters
          search={searchInput}
          roleId={roleId}
          roles={canReadRoles ? roles : null}
          onSearchChange={setSearchInput}
          onRoleChange={(value) => updateParams({ roleId: value, page: null })}
        />
      </div>

      <Alert variant="danger" className="mb-3">
        {error}
      </Alert>

      {loading ? (
        <div className="card">
          <Spinner label="Loading users..." />
        </div>
      ) : users.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="◎"
            title="No users found"
            text="Try another name, email or role filter."
          />
        </div>
      ) : (
        <>
          <UsersTable
            users={users}
            currentUserId={currentUser.id}
            busy={busy}
            onEdit={(user) => setUserForm({ user })}
            onEditRoles={setUserToEditRoles}
            onResetTwoFactor={setUserToReset}
            onDelete={setUserToDelete}
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            onPageChange={(next) =>
              updateParams({ page: next > 1 ? next : null })
            }
          />
        </>
      )}

      <UserFormModal
        show={Boolean(userForm)}
        user={userForm?.user ?? null}
        onSubmit={handleSaveUser}
        onClose={() => setUserForm(null)}
      />

      <UserRolesModal
        user={userToEditRoles}
        roles={roles}
        onSubmit={handleSaveRoles}
        onClose={() => setUserToEditRoles(null)}
      />

      <ConfirmModal
        show={Boolean(userToDelete)}
        title="Delete this user?"
        message={
          userToDelete &&
          `${getFullName(userToDelete)} (${userToDelete.email}) will be removed permanently. Users with events or registrations cannot be deleted.`
        }
        confirmLabel="Delete user"
        loading={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setUserToDelete(null)}
      />

      <ConfirmModal
        show={Boolean(userToReset)}
        title="Reset two-factor authentication?"
        message={
          userToReset &&
          `Use this only after confirming the identity of ${getFullName(userToReset)}. Their authenticator and backup codes will stop working, and they will sign in with their password only.`
        }
        confirmLabel="Reset 2FA"
        icon="✦"
        loading={busy}
        onConfirm={handleConfirmResetTwoFactor}
        onCancel={() => setUserToReset(null)}
      />
    </>
  );
};

export default AdminUsersView;
