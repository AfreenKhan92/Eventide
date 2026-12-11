import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '../api/client';
import { useDebouncedValue } from './useDebouncedValue';

export const EMPTY_FILTERS = {
  q: '',
  category: '',
  venue: '',
  from: '',
  to: '',
  minPrice: '',
  maxPrice: '',
  includePast: false,
};

function clean(value) {
  const trimmed = String(value ?? '').trim();
  return trimmed === '' ? undefined : trimmed;
}

export function useEventSearch({ token, isAdmin = false, includePastDefault = false }) {
  const [filters, setFilters] = useState(() => ({
    ...EMPTY_FILTERS,
    includePast: includePastDefault,
  }));
  const [events, setEvents] = useState([]);
  const [knownCategories, setKnownCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const debouncedQuery = useDebouncedValue(filters.q, 350);

  const query = useMemo(() => {
    const params = {};
    const q = clean(debouncedQuery);
    const venue = clean(filters.venue);
    if (q) params.q = q;
    if (filters.category) params.category = filters.category;
    if (venue) params.venue = venue;
    if (filters.from) params.from = filters.from;
    if (filters.to) params.to = filters.to;
    if (filters.minPrice !== '') params.minPrice = filters.minPrice;
    if (filters.maxPrice !== '') params.maxPrice = filters.maxPrice;
    if (isAdmin && filters.includePast) params.includePast = 'true';
    return params;
  }, [
    debouncedQuery,
    filters.category,
    filters.venue,
    filters.from,
    filters.to,
    filters.minPrice,
    filters.maxPrice,
    filters.includePast,
    isAdmin,
  ]);

  useEffect(() => {
    if (!token) return undefined;

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    api.events
      .search(query, token, controller.signal)
      .then((data) => {
        setEvents(data);
        setKnownCategories((current) => {
          const merged = new Set(current);
          data.forEach((event) => merged.add(event.category));
          return Array.from(merged).sort();
        });
        setLoading(false);
      })
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return;
        setError(errorMessage(requestError));
        setLoading(false);
      });

    return () => controller.abort();
  }, [query, token, reloadKey]);

  const updateFilters = useCallback((patch) => {
    setFilters((current) => ({ ...current, ...patch }));
  }, []);

  const clearFilters = useCallback(() => {
    setFilters({ ...EMPTY_FILTERS, includePast: includePastDefault });
  }, [includePastDefault]);

  const refresh = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  return {
    filters,
    updateFilters,
    clearFilters,
    events,
    knownCategories,
    loading,
    error,
    refresh,
  };
}
