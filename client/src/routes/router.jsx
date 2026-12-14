import { createBrowserRouter } from 'react-router';
import Layout from '../components/Layout.jsx';
import NotFoundPage from '../components/NotFoundPage.jsx';
import HomePage from '../features/catalog/HomePage.jsx';
import CatalogPage from '../features/catalog/CatalogPage.jsx';
import ProductPage from '../features/catalog/ProductPage.jsx';
import LoginPage from '../features/auth/LoginPage.jsx';
import RegisterPage from '../features/auth/RegisterPage.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';
import CartPage from '../features/cart/CartPage.jsx';
import CheckoutPage from '../features/orders/CheckoutPage.jsx';
import MyOrdersPage from '../features/orders/MyOrdersPage.jsx';
import OrderDetailPage from '../features/orders/OrderDetailPage.jsx';
import AdminRoute from './AdminRoute.jsx';
import AdminLayout from '../features/admin/AdminLayout.jsx';
import DashboardPage from '../features/admin/DashboardPage.jsx';
import AdminProductsPage from '../features/admin/ProductsPage.jsx';
import ProductFormPage from '../features/admin/ProductFormPage.jsx';
import AdminOrdersPage from '../features/admin/OrdersPage.jsx';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'c/:category', element: <CatalogPage /> },
      { path: 'p/:slug', element: <ProductPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      {
        element: <ProtectedRoute />,
        children: [
          { path: 'cart', element: <CartPage /> },
          { path: 'checkout', element: <CheckoutPage /> },
          { path: 'orders', element: <MyOrdersPage /> },
          { path: 'orders/:id', element: <OrderDetailPage /> },
        ],
      },
      {
        path: 'admin',
        element: <AdminRoute />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'products', element: <AdminProductsPage /> },
              { path: 'products/new', element: <ProductFormPage /> },
              { path: 'products/:slug/edit', element: <ProductFormPage /> },
              { path: 'orders', element: <AdminOrdersPage /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
