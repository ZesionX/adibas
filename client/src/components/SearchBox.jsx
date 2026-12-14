import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { catalogApi } from '../api/endpoints.js';
import { useDebouncedValue } from '../hooks/useDebouncedValue.js';

// Header search: prefix suggestions from /api/products/suggest, debounced by
// 250 ms so typing "laptop" sends one request, not six.
export default function SearchBox() {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = useDebouncedValue(text.trim(), 250);

  const { data: items = [], isFetching } = useQuery({
    queryKey: ['suggest', q.toLowerCase()],
    queryFn: ({ signal }) => catalogApi.suggest(q, signal),
    enabled: q.length >= 2,
    staleTime: 60_000,
  });

  const show = open && q.length >= 2;

  function go(slug) {
    setOpen(false);
    setText('');
    setActive(-1);
    navigate(`/p/${slug}`);
  }

  function onKeyDown(e) {
    if (!show || !items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      go(items[active].slug);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="relative w-full max-w-md">
      <input
        type="search"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder="Search products by name, e.g. Dell"
        aria-label="Search products"
        className="w-full rounded-md border border-gray-300 bg-gray-50 px-3 py-1.5 text-sm focus:border-gray-900 focus:bg-white focus:outline-none"
      />
      {show && (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border bg-white shadow-lg">
          {items.length === 0 && (
            <li className="px-3 py-2 text-sm text-gray-500">
              {isFetching ? 'Searching…' : 'No matches'}
            </li>
          )}
          {items.map((item, i) => (
            <li key={item.slug}>
              <button
                type="button"
                // mousedown fires before the input's blur closes the list
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(item.slug);
                }}
                className={`block w-full truncate px-3 py-2 text-left text-sm ${
                  i === active ? 'bg-gray-100' : 'hover:bg-gray-50'
                }`}
              >
                {item.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
