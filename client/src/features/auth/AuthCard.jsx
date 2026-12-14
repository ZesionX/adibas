export default function AuthCard({ title, children, footer }) {
  return (
    <div className="mx-auto mt-8 max-w-sm rounded-xl border bg-white p-6 shadow-sm">
      <h1 className="mb-5 text-xl font-bold">{title}</h1>
      {children}
      {footer && <div className="mt-5 text-center text-sm text-gray-600">{footer}</div>}
    </div>
  );
}
