import { api } from './client.js';

export const authApi = {
  register: (body) => api.post('/auth/register', body).then((r) => r.data),
  login: (body) => api.post('/auth/login', body).then((r) => r.data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me').then((r) => r.data.user),
};

export const catalogApi = {
  config: () => api.get('/catalog/config').then((r) => r.data),
  // `params` is a URLSearchParams string built from the page URL.
  products: (category, params) =>
    api.get(`/products?category=${encodeURIComponent(category)}&${params}`).then((r) => r.data),
  suggest: (q, signal) =>
    api.get('/products/suggest', { params: { q }, signal }).then((r) => r.data.items),
  product: (slug) => api.get(`/products/${encodeURIComponent(slug)}`).then((r) => r.data),
};

export const cartApi = {
  get: () => api.get('/cart').then((r) => r.data),
  setItem: (productId, qty) => api.put('/cart/items', { productId, qty }).then((r) => r.data),
  clear: () => api.delete('/cart').then((r) => r.data),
};

export const ordersApi = {
  place: (shippingAddress) => api.post('/orders', { shippingAddress }).then((r) => r.data),
  mine: (page) => api.get('/orders/mine', { params: { page, pageSize: 10 } }).then((r) => r.data),
  get: (id) => api.get(`/orders/${encodeURIComponent(id)}`).then((r) => r.data),
};

export const adminApi = {
  stats: () => api.get('/admin/stats').then((r) => r.data),
  products: (params) => api.get('/admin/products', { params }).then((r) => r.data),
  createProduct: (body) => api.post('/admin/products', body).then((r) => r.data),
  updateProduct: (id, body) => api.patch(`/admin/products/${id}`, body).then((r) => r.data),
  deleteProduct: (id) => api.delete(`/admin/products/${id}`),
  orders: (params) => api.get('/admin/orders', { params }).then((r) => r.data),
  setOrderStatus: (id, status) =>
    api.patch(`/admin/orders/${id}/status`, { status }).then((r) => r.data),
};
