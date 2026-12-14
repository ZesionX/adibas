import { Link, Outlet } from 'react-router';
import SearchBox from './SearchBox.jsx';
import { useAuth } from '../features/auth/authContext.js';
import { useCart } from '../features/cart/useCart.js';

function CartLink() {
  const { data } = useCart();
  const count = data?.itemCount ?? 0;
  return (
    <Link to="/cart" className="relative font-medium hover:underline">
      Cart
      {count > 0 && (
        <span
          aria-label={`${count} items in cart`}
          className="absolute -right-4 -top-2 rounded-full bg-gray-900 px-1.5 text-[10px] font-semibold leading-4 text-white"
        >
          {count}
        </span>
      )}
    </Link>
  );
}

function UserMenu() {
  const { user, status, isAdmin, logout } = useAuth();
  if (status === 'loading') return <div className="h-5 w-24 animate-pulse rounded bg-gray-200" />;
  if (!user) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <Link to="/login" className="font-medium hover:underline">
          Log in
        </Link>
        <Link
          to="/register"
          className="rounded-md bg-gray-900 px-3 py-1.5 font-medium text-white hover:bg-gray-700"
        >
          Sign up
        </Link>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-5 text-sm">
      <span className="hidden text-gray-600 sm:inline">Hi, {user.name.split(' ')[0]}</span>
      {isAdmin && (
        <Link to="/admin" className="font-medium text-blue-700 hover:underline">
          Admin
        </Link>
      )}
      <Link to="/orders" className="font-medium hover:underline">
        Orders
      </Link>
      <CartLink />
      <button type="button" onClick={logout} className="font-medium hover:underline">
        Log out
      </button>
    </div>
  );
}

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
          <Link to="/" className="shrink-0 text-lg font-bold tracking-tight">
            MERN Shop
          </Link>
          <div className="flex flex-1 justify-center">
            <SearchBox />
          </div>
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="border-t bg-white py-4 text-center text-xs text-gray-500">
        MERN Shop · demo store, no real payments
      </footer>
    </div>
  );
}
