'use client';

interface PaginationBarProps {
  page: number;
  limit: number;
  totalDocs: number;
  totalPages: number;
  hasPrevPage: boolean;
  hasNextPage: boolean;
  itemCount: number;
  itemLabel: string;
  loading?: boolean;
  pageSizeOptions?: readonly number[];
  compact?: boolean;
  onPageChange: (nextPage: number) => void;
  onLimitChange?: (nextLimit: number) => void;
}

/** Responsive pagination footer shared across custom admin list and directory views. */
export function PaginationBar({
  page,
  limit,
  totalDocs,
  totalPages,
  hasPrevPage,
  hasNextPage,
  itemCount,
  itemLabel,
  loading = false,
  pageSizeOptions,
  compact = false,
  onPageChange,
  onLimitChange,
}: PaginationBarProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const maxPageWindow = Math.min(compact ? 3 : 5, safeTotalPages);
  const windowStart = Math.max(
    1,
    Math.min(page - Math.floor(maxPageWindow / 2), safeTotalPages - maxPageWindow + 1),
  );
  const pageNumbers = Array.from({ length: maxPageWindow }, (_, idx) => windowStart + idx);
  const startItem = totalDocs === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = totalDocs === 0 ? 0 : Math.min(totalDocs, startItem + Math.max(0, itemCount - 1));

  return (
    <div className={`za-pagination ${compact ? 'za-pagination--compact' : ''}`}>
      <div className="za-pagination__meta">
        <span className="za-muted">
          {totalDocs === 0
            ? `Showing 0 ${itemLabel}`
            : compact
              ? `${startItem}–${endItem} of ${totalDocs} · Page ${page}/${safeTotalPages}`
              : `Showing ${startItem}–${endItem} of ${totalDocs} ${itemLabel} · Page ${page} of ${safeTotalPages}`}
        </span>
        {pageSizeOptions && pageSizeOptions.length > 0 && onLimitChange && (
          <label className="za-pagination__size">
            <span className="za-muted">Per page</span>
            <select
              aria-label={`Items per page for ${itemLabel}`}
              className="za-select za-select--compact"
              value={String(limit)}
              disabled={loading}
              onChange={(e) => onLimitChange(Number(e.target.value))}
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={String(opt)}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="za-page-nums">
        <button
          type="button"
          className="za-page-btn"
          disabled={!hasPrevPage || loading}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          {compact ? 'Prev' : 'Previous'}
        </button>
        {pageNumbers.map((num) => (
          <button
            key={num}
            type="button"
            className={`za-page-btn ${page === num ? 'is-active' : ''}`}
            aria-current={page === num ? 'page' : undefined}
            disabled={loading}
            onClick={() => onPageChange(num)}
          >
            {num}
          </button>
        ))}
        <button
          type="button"
          className="za-page-btn"
          disabled={!hasNextPage || loading}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
