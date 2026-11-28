import { useMemo } from 'react';

export type PaginationItem = number | 'ellipsis';

const range = (start: number, end: number): number[] =>
  Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => start + i);

/**
 * Page numbers to render, with 'ellipsis' gaps. Always shows first and last page, the current
 * page and `siblingCount` pages either side. Output length is constant (2*siblings + 5) once
 * there are enough pages, so the control does not jump around.
 *
 * getPaginationRange(5, 10) -> [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]
 */
export function getPaginationRange(page: number, totalPages: number, siblingCount = 1): PaginationItem[] {
  if (totalPages <= 0) return [];
  const current = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const totalSlots = siblingCount * 2 + 5; // first, last, current, two ellipses + siblings

  if (totalPages <= totalSlots) return range(1, totalPages);

  const leftSibling = Math.max(current - siblingCount, 1);
  const rightSibling = Math.min(current + siblingCount, totalPages);
  const showLeftEllipsis = leftSibling > 2;
  const showRightEllipsis = rightSibling < totalPages - 1;
  const edgeCount = 3 + 2 * siblingCount;

  if (!showLeftEllipsis && showRightEllipsis) {
    return [...range(1, edgeCount), 'ellipsis', totalPages];
  }
  if (showLeftEllipsis && !showRightEllipsis) {
    return [1, 'ellipsis', ...range(totalPages - edgeCount + 1, totalPages)];
  }
  return [1, 'ellipsis', ...range(leftSibling, rightSibling), 'ellipsis', totalPages];
}

export function usePagination({
  page,
  totalPages,
  siblingCount = 1,
}: {
  page: number;
  totalPages: number;
  siblingCount?: number;
}): PaginationItem[] {
  return useMemo(() => getPaginationRange(page, totalPages, siblingCount), [page, totalPages, siblingCount]);
}
