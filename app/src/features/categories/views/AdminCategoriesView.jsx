import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Spinner from "../../../shared/components/ui/Spinner";
import StatCard from "../../../shared/components/ui/StatCard";
import useDebounce from "../../../shared/hooks/useDebounce";
import { toastAdded } from "../../../shared/store/toastsSlice";
import Can from "../../auth/components/Can";
import CategoriesTable from "../components/CategoriesTable";
import CategoryFilters from "../components/CategoryFilters";
import CategoryFormModal from "../components/CategoryFormModal";
import {
  createCategory,
  deleteCategory,
  fetchCategories,
  selectCategories,
  selectCategoriesError,
  selectCategoriesLoading,
  updateCategory,
} from "../store/categoriesSlice";

/**
 * /admin/categories: the categories table (hidden ones included) with
 * create, edit, hide / show and delete. The list comes from the shared
 * categories cache; the search is kept in the URL (?search=).
 * @returns {JSX.Element}
 */
const AdminCategoriesView = () => {
  const dispatch = useDispatch();
  const categories = useSelector(selectCategories);
  const loading = useSelector(selectCategoriesLoading);
  const loadError = useSelector(selectCategoriesError);

  // there are only a few categories, so the whole list is cached and searched in the browser
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const debouncedSearch = useDebounce(search);

  // form dialog: closed | add (category = null) | edit (category = {...})
  const [formOpen, setFormOpen] = useState(false);
  const [categoryToEdit, setCategoryToEdit] = useState(null);

  const [categoryToDelete, setCategoryToDelete] = useState(null);
  // the category whose hide / show / delete request is running
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  // refresh in the background every time the page opens (counts may have changed)
  useEffect(() => {
    dispatch(fetchCategories());
  }, [dispatch]);

  // keep the search in the URL so a refresh or "back" keeps it
  useEffect(() => {
    const term = debouncedSearch.trim();
    setSearchParams(
      (previous) => {
        if ((previous.get("search") ?? "") === term) {
          return previous;
        }
        const next = new URLSearchParams(previous);
        if (term) {
          next.set("search", term);
        } else {
          next.delete("search");
        }
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, setSearchParams]);

  const term = debouncedSearch.trim().toLowerCase();
  const visibleCategories = categories.filter((category) =>
    category.name.toLowerCase().includes(term),
  );
  const inUseCount = categories.filter((c) => c.eventCount > 0).length;
  const hiddenCount = categories.filter((c) => !c.isActive).length;

  /** Opens the dialog empty, to add a category. */
  const openAddForm = () => {
    setCategoryToEdit(null);
    setFormOpen(true);
  };

  /**
   * Opens the dialog filled with a category.
   * @param {Object} category the category to edit
   */
  const openEditForm = (category) => {
    setCategoryToEdit(category);
    setFormOpen(true);
  };

  /** Closes the dialog. */
  const closeForm = () => {
    setFormOpen(false);
    setCategoryToEdit(null);
  };

  /**
   * Creates or updates the category. An error thrown here (e.g. the name is
   * taken) is shown inside the dialog by useForm.
   * @param {{ name: string, description: string|null, isActive: boolean }} values
   */
  const handleSave = async (values) => {
    setActionError("");

    if (categoryToEdit) {
      const updated = await dispatch(
        updateCategory({ id: categoryToEdit.id, category: values }),
      ).unwrap();
      dispatch(toastAdded(`Category "${updated.name}" was updated.`));
    } else {
      const created = await dispatch(createCategory(values)).unwrap();
      dispatch(toastAdded(`Category "${created.name}" was added.`));
    }

    closeForm();
  };

  /**
   * Hides a category from the dropdowns, or shows it again.
   * @param {Object} category the category to toggle
   */
  const handleToggleActive = async (category) => {
    setActionError("");
    setBusyId(category.id);
    try {
      const updated = await dispatch(
        updateCategory({
          id: category.id,
          category: {
            name: category.name,
            description: category.description,
            isActive: !category.isActive,
          },
        }),
      ).unwrap();
      dispatch(
        toastAdded(
          updated.isActive
            ? `"${updated.name}" is visible again.`
            : `"${updated.name}" is hidden from new events.`,
        ),
      );
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  /** Deletes the category chosen in the confirmation dialog. */
  const handleConfirmDelete = async () => {
    setActionError("");
    setBusyId(categoryToDelete.id);
    try {
      await dispatch(deleteCategory(categoryToDelete.id)).unwrap();
      dispatch(toastAdded(`Category "${categoryToDelete.name}" was deleted.`));
    } catch (err) {
      // an event may have started using it: show the new counts as well as the DB's message
      dispatch(fetchCategories());
      setActionError(err.message);
    } finally {
      setBusyId(null);
      setCategoryToDelete(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="SYSTEM ADMINISTRATION"
        title="Categories"
        subtitle="Reusable event types that organizers pick when they create an event."
        actions={
          <Can permission="categories:create">
            <Button onClick={openAddForm}>＋ Add category</Button>
          </Can>
        }
      />

      <div className="grid grid-3">
        <StatCard
          label="Categories"
          value={categories.length}
          icon="#"
          hint={`${hiddenCount} hidden`}
        />
        <StatCard
          label="In use"
          value={inUseCount}
          icon="▦"
          hint="Used by at least one event"
        />
        <StatCard
          label="Unused"
          value={categories.length - inUseCount}
          icon="○"
          hint="Can be deleted"
        />
      </div>

      <div className="notice notice-info mt-4">
        Administrators manage global venues and categories. Organizers use them
        when creating events.
      </div>

      <div className="section-head mt-4">
        <div>
          <h2 className="section-title">All categories</h2>
          <p className="subtitle">
            Hide a category to stop new events from using it. Only unused
            categories can be deleted.
          </p>
        </div>
        <CategoryFilters search={search} onSearchChange={setSearch} />
      </div>

      <Alert
        variant="danger"
        onClose={() => setActionError("")}
        className="mb-3"
      >
        {actionError}
      </Alert>

      {loading ? (
        <div className="card">
          <Spinner label="Loading categories..." />
        </div>
      ) : loadError && categories.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="!"
            title="Could not load the categories"
            text={loadError}
            action={
              <Button onClick={() => dispatch(fetchCategories())}>
                Try again
              </Button>
            }
          />
        </div>
      ) : categories.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="#"
            title="No categories yet"
            text="Add the first event type so organizers can use it."
            action={
              <Can permission="categories:create">
                <Button onClick={openAddForm}>＋ Add category</Button>
              </Can>
            }
          />
        </div>
      ) : visibleCategories.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="⌕"
            title="No categories found"
            text={`Nothing matches "${debouncedSearch.trim()}".`}
          />
        </div>
      ) : (
        <CategoriesTable
          categories={visibleCategories}
          busyId={busyId}
          onEdit={openEditForm}
          onToggleActive={handleToggleActive}
          onDelete={setCategoryToDelete}
        />
      )}

      <CategoryFormModal
        show={formOpen}
        category={categoryToEdit}
        onSubmit={handleSave}
        onClose={closeForm}
      />

      <ConfirmModal
        show={Boolean(categoryToDelete)}
        title="Delete this category?"
        message={
          categoryToDelete &&
          `"${categoryToDelete.name}" will be removed permanently. Organizers will no longer be able to choose it.`
        }
        confirmLabel="Delete category"
        loading={busyId !== null && busyId === categoryToDelete?.id}
        onConfirm={handleConfirmDelete}
        onCancel={() => setCategoryToDelete(null)}
      />
    </>
  );
};

export default AdminCategoriesView;
