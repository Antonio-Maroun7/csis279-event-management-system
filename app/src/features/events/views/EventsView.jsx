import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import useUrlFilters from "../../../shared/hooks/useUrlFilters";
import Alert from "../../../shared/components/ui/Alert";
import EmptyState from "../../../shared/components/ui/EmptyState";
import Pagination from "../../../shared/components/ui/Pagination";
import Spinner from "../../../shared/components/ui/Spinner";
import {
  fetchCategories,
  selectCategories,
} from "../../categories/store/categoriesSlice";
import {
  fetchVenueCities,
  selectVenueCities,
} from "../../venues/store/venuesSlice";
import EventCard from "../components/EventCard";
import useEventSeats from "../hooks/useEventSeats";
import EventFilters from "../components/EventFilters";
import EventsHero from "../components/EventsHero";
import {
  fetchEvents,
  selectEventsList,
  selectEventsListLoading,
} from "../store/eventsSlice";

const PAGE_SIZE = 9;

/**
 * Events Home (/events): the public list with search, category and city
 * filters and pagination. The filters live in the URL (?search=&categoryId=&city=&page=).
 * @returns {JSX.Element}
 */
const EventsView = () => {
  const dispatch = useDispatch();
  const { params, page, searchText, setSearchText, setFilter, setPage } =
    useUrlFilters();
  const search = params.get("search") ?? "";
  const categoryId = params.get("categoryId") ?? "";
  const city = params.get("city") ?? "";

  const categories = useSelector(selectCategories);
  const cities = useSelector(selectVenueCities);
  const list = useSelector(selectEventsList);
  // the seats of the cards on screen stay live (one shared WebSocket)
  useEventSeats(list.items.map((event) => event.id));
  const loading = useSelector(selectEventsListLoading);

  // options of the two filters; the filters still work if they fail to load
  useEffect(() => {
    dispatch(fetchCategories());
    dispatch(fetchVenueCities());
  }, [dispatch]);

  // the server filters and paginates; `list.stale` reloads the page when an
  // event changed (e.g. someone registered) while it is open
  useEffect(() => {
    dispatch(
      fetchEvents({
        search,
        categoryId: categoryId ? Number(categoryId) : undefined,
        city,
        page,
        limit: PAGE_SIZE,
      }),
    );
  }, [dispatch, search, categoryId, city, page, list.stale]);

  // a page that no longer exists (old link, last event gone): go back
  useEffect(() => {
    if (list.status === "succeeded" && list.items.length === 0 && page > 1) {
      setPage(Math.min(page - 1, list.totalPages));
    }
  }, [list.status, list.items.length, list.totalPages, page, setPage]);

  const hasFilters = Boolean(search || categoryId || city);

  return (
    <>
      <EventsHero />

      <section id="upcoming-events" className="mt-4">
        <div className="section-head">
          <div>
            <h2 className="section-title">Upcoming events</h2>
            <p className="subtitle">
              Browse published events and find your next experience.
            </p>
          </div>
          <EventFilters
            search={searchText}
            categoryId={categoryId}
            city={city}
            categories={categories}
            cities={cities}
            onSearchChange={setSearchText}
            onCategoryChange={(value) => setFilter("categoryId", value)}
            onCityChange={(value) => setFilter("city", value)}
          />
        </div>

        <Alert variant="danger" className="mb-3">
          {list.error}
        </Alert>

        {loading ? (
          <div className="card">
            <Spinner label="Loading events..." />
          </div>
        ) : list.items.length === 0 ? (
          <div className="card">
            <EmptyState
              icon="▦"
              title={hasFilters ? "No events found" : "No upcoming events yet"}
              text={
                hasFilters
                  ? "Try another search, category or city."
                  : "New events will appear here as soon as organizers publish them."
              }
            />
          </div>
        ) : (
          <>
            <div className="grid grid-3">
              {list.items.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
            <Pagination
              page={list.page}
              totalPages={list.totalPages}
              total={list.total}
              onPageChange={setPage}
            />
          </>
        )}
      </section>
    </>
  );
};

export default EventsView;
