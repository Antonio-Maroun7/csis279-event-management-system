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
import { formatNumber } from "../../../shared/utils/format";
import Can from "../../auth/components/Can";
import VenueFilters from "../components/VenueFilters";
import VenueFormModal from "../components/VenueFormModal";
import VenuesTable from "../components/VenuesTable";
import {
  createVenue,
  deleteVenue,
  fetchVenueCities,
  fetchVenues,
  selectVenueCities,
  selectVenues,
  selectVenuesError,
  selectVenuesLoading,
  updateVenue,
} from "../store/venuesSlice";

/**
 * /admin/venues: the venues table with create, edit and delete. The search
 * and the city filter run on the server (venues(filter)) and are kept in the
 * URL (?search=&city=); the city options come from venueCities.
 * @returns {JSX.Element}
 */
const AdminVenuesView = () => {
  const dispatch = useDispatch();
  const venues = useSelector(selectVenues);
  const cities = useSelector(selectVenueCities);
  const citiesStatus = useSelector((state) => state.venues.citiesStatus);
  const loading = useSelector(selectVenuesLoading);
  const loadError = useSelector(selectVenuesError);

  const [searchParams, setSearchParams] = useSearchParams();
  const city = searchParams.get("city") ?? "";
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const debouncedSearch = useDebounce(search);
  const term = debouncedSearch.trim();

  // form dialog: closed | add (venue = null) | edit (venue = {...})
  const [formOpen, setFormOpen] = useState(false);
  const [venueToEdit, setVenueToEdit] = useState(null);

  const [venueToDelete, setVenueToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState("");

  // the server filters: ask again whenever the search or the city changes
  useEffect(() => {
    dispatch(fetchVenues({ search: term, city }));
  }, [dispatch, term, city]);

  useEffect(() => {
    dispatch(fetchVenueCities());
  }, [dispatch]);

  // keep the search in the URL so a refresh or "back" keeps it
  useEffect(() => {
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
  }, [term, setSearchParams]);

  /**
   * Puts the city in the URL (empty: all cities).
   * @param {string} value the city, or "" for all
   */
  const changeCity = (value) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) {
          next.set("city", value);
        } else {
          next.delete("city");
        }
        return next;
      },
      { replace: true },
    );
  };

  // the filtered city may have lost its last venue (edited or deleted): show all again
  useEffect(() => {
    if (
      citiesStatus === "succeeded" &&
      city &&
      !cities.some((name) => name.toLowerCase() === city.toLowerCase())
    ) {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.delete("city");
          return next;
        },
        { replace: true },
      );
    }
  }, [citiesStatus, cities, city, setSearchParams]);

  const totalSeats = venues.reduce((sum, venue) => sum + venue.maxCapacity, 0);
  const inUseCount = venues.filter((venue) => venue.eventCount > 0).length;
  const hasFilter = Boolean(term || city);

  /** Reloads the list and the city options after a change (counts, filter). */
  const refresh = () => {
    dispatch(fetchVenues({ search: term, city }));
    dispatch(fetchVenueCities());
  };

  /** Opens the dialog empty, to add a venue. */
  const openAddForm = () => {
    setVenueToEdit(null);
    setFormOpen(true);
  };

  /**
   * Opens the dialog filled with a venue.
   * @param {Object} venue the venue to edit
   */
  const openEditForm = (venue) => {
    setVenueToEdit(venue);
    setFormOpen(true);
  };

  /** Closes the dialog. */
  const closeForm = () => {
    setFormOpen(false);
    setVenueToEdit(null);
  };

  /**
   * Creates or updates the venue. An error thrown here (e.g. a capacity below
   * an event's capacity) is shown inside the dialog by useForm.
   * @param {{ name: string, address: string, city: string, maxCapacity: number }} values
   */
  const handleSave = async (values) => {
    setActionError("");

    if (venueToEdit) {
      const updated = await dispatch(
        updateVenue({ id: venueToEdit.id, venue: values }),
      ).unwrap();
      dispatch(toastAdded(`Venue "${updated.name}" was updated.`));
    } else {
      const created = await dispatch(createVenue(values)).unwrap();
      dispatch(
        toastAdded(`Venue "${created.name}" was added in ${created.city}.`),
      );
    }

    closeForm();
    refresh();
  };

  /** Deletes the venue chosen in the confirmation dialog. */
  const handleConfirmDelete = async () => {
    setActionError("");
    setDeleting(true);
    try {
      await dispatch(deleteVenue(venueToDelete.id)).unwrap();
      dispatch(toastAdded(`Venue "${venueToDelete.name}" was deleted.`));
    } catch (err) {
      // an event may have started using it: the DB's message, and the new counts
      setActionError(err.message);
    } finally {
      refresh();
      setDeleting(false);
      setVenueToDelete(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="SYSTEM ADMINISTRATION"
        title="Venues"
        subtitle="Capacity and location settings used by organizers when they create an event."
        actions={
          <Can permission="venues:create">
            <Button onClick={openAddForm}>＋ Add venue</Button>
          </Can>
        }
      />

      <div className="grid grid-4">
        <StatCard
          label="Venues"
          value={venues.length}
          icon="⌂"
          hint={hasFilter ? "Matching the filter" : "Active locations"}
        />
        <StatCard
          label="Cities"
          value={cities.length}
          icon="◎"
          hint="Where events take place"
        />
        <StatCard
          label="Total seats"
          value={formatNumber(totalSeats)}
          icon="▦"
          hint={hasFilter ? "In the listed venues" : "Across all venues"}
        />
        <StatCard
          label="In use"
          value={inUseCount}
          icon="✦"
          hint="Hosting at least one event"
        />
      </div>

      <div className="notice notice-info mt-4">
        Administrators manage global venues and categories. Organizers use them
        when creating events.
      </div>

      <div className="section-head mt-4">
        <div>
          <h2 className="section-title">All venues</h2>
          <p className="subtitle">
            Edit a venue at any time. Only unused venues can be deleted.
          </p>
        </div>
        <VenueFilters
          search={search}
          city={city}
          cities={cities}
          onSearchChange={setSearch}
          onCityChange={changeCity}
        />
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
          <Spinner label="Loading venues..." />
        </div>
      ) : loadError && venues.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="!"
            title="Could not load the venues"
            text={loadError}
            action={<Button onClick={refresh}>Try again</Button>}
          />
        </div>
      ) : venues.length === 0 && !hasFilter ? (
        <div className="card">
          <EmptyState
            icon="⌂"
            title="No venues yet"
            text="Add the first location so organizers can create events."
            action={
              <Can permission="venues:create">
                <Button onClick={openAddForm}>＋ Add venue</Button>
              </Can>
            }
          />
        </div>
      ) : venues.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="⌕"
            title="No venues found"
            text="Try another name, address or city."
          />
        </div>
      ) : (
        <VenuesTable
          venues={venues}
          busyId={deleting ? venueToDelete?.id : null}
          onEdit={openEditForm}
          onDelete={setVenueToDelete}
        />
      )}

      <VenueFormModal
        show={formOpen}
        venue={venueToEdit}
        onSubmit={handleSave}
        onClose={closeForm}
      />

      <ConfirmModal
        show={Boolean(venueToDelete)}
        title="Delete this venue?"
        message={
          venueToDelete &&
          `"${venueToDelete.name}" (${venueToDelete.city}) will be removed permanently. Organizers will no longer be able to choose it.`
        }
        confirmLabel="Delete venue"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setVenueToDelete(null)}
      />
    </>
  );
};

export default AdminVenuesView;
