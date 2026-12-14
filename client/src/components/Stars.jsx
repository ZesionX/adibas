export default function Stars({ rating, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 text-sm ${className}`}>
      <span className="rounded bg-green-700 px-1.5 py-0.5 text-xs font-semibold text-white">
        {rating.toFixed(1)} ★
      </span>
    </span>
  );
}
