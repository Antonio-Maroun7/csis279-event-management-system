import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import useDebounce from "./useDebounce";

/**
 * Keeps the filters of a list page in the URL query string, so a refresh or
 * the back button keep them: /events?search=jazz&city=Beirut&page=2.
 *
 *   const { params, page, searchText, setSearchText, setFilter, setPage } =
 *     useUrlFilters();
 *   const filter = { search: params.get("search") ?? "", page };
 *
 * The search box keeps what the user types in `searchText`; 400 ms after the
 * last key press it is copied to the URL (and the page goes back to 1), so
 * the API is not called on every key.
 *
 * @returns {{
 *   params: URLSearchParams,
 *   page: number,
 *   searchText: string,
 *   setSearchText: (text: string) => void,
 *   setFilter: (name: string, value: string) => void,
 *   setPage: (page: number) => void
 * }} `params` is the current query string; `setFilter` changes one filter
 *   and goes back to page 1; an empty value removes the filter from the URL
 */
const useUrlFilters = () => {
  const [params, setParams] = useSearchParams();
  const [searchText, setSearchText] = useState(params.get("search") ?? "");
  const debouncedSearch = useDebounce(searchText.trim());

  const setFilter = useCallback(
    (name, value) => {
      setParams(
        (previous) => {
          // nothing changes (e.g. the first run of the search effect): keep the page
          if ((previous.get(name) ?? "") === (value ?? "")) return previous;
          const next = new URLSearchParams(previous);
          if (value) next.set(name, value);
          else next.delete(name);
          next.delete("page");
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // the typed text reaches the URL (and so the request) only when it settles
  useEffect(() => {
    setFilter("search", debouncedSearch);
  }, [debouncedSearch, setFilter]);

  const setPage = useCallback(
    (page) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (page > 1) next.set("page", String(page));
          else next.delete("page");
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);

  return {
    /** the URLSearchParams of the page */
    params,
    /** the page number of the URL (1 when absent) */
    page,
    /** what the search box shows (written to the URL after a pause) */
    searchText,
    /** sets the search box text */
    setSearchText,
    /** setFilter(name, value): writes a filter to the URL, back to page 1 */
    setFilter,
    /** setPage(page): writes the page number to the URL */
    setPage,
  };
};

export default useUrlFilters;
