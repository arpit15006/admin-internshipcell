"use client";

import { useMemo, useState } from "react";

/**
 * Paginate a list the page already holds in memory.
 *
 * These tables filter client-side over a payload the API returns whole, so
 * paging them server-side would mean moving the filters to the server too.
 * Slicing here keeps the filters instant and stops the page rendering every
 * row at once.
 *
 * The page number is clamped rather than reset by an effect: when a filter
 * shrinks the list below the current page, the clamp moves the view to the
 * last page during the same render, so there is never a frame showing an
 * empty table.
 */
export function useClientPagination<T>(items: T[], pageSize = 10) {
  const [requestedPage, setPage] = useState(1);

  return useMemo(() => {
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, requestedPage), totalPages);
    const start = (page - 1) * pageSize;

    return {
      pageItems: items.slice(start, start + pageSize),
      page,
      totalPages,
      total,
      setPage,
      /** True once there is more than one page — what the bar is rendered on. */
      showBar: totalPages > 1,
    };
  }, [items, pageSize, requestedPage]);
}
