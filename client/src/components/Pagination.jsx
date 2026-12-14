// Page numbers with a window around the current page. The API caps page at 50.
export default function Pagination({ page, totalPages, onPage }) {
  if (totalPages <= 1) return null;
  const from = Math.max(1, Math.min(page - 2, totalPages - 4));
  const pages = Array.from({ length: Math.min(5, totalPages) }, (_, i) => from + i);
  const btn = 'min-w-9 rounded-md border px-3 py-1.5 text-sm disabled:opacity-40';

  return (
    <nav className="flex items-center justify-center gap-1" aria-label="Pagination">
      <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Prev
      </button>
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onPage(p)}
          aria-current={p === page ? 'page' : undefined}
          className={`${btn} ${p === page ? 'border-gray-900 bg-gray-900 text-white' : 'bg-white hover:bg-gray-50'}`}
        >
          {p}
        </button>
      ))}
      <button
        type="button"
        className={btn}
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
