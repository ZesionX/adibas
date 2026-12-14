import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi, catalogApi } from '../../api/endpoints.js';
import { errorMessage } from '../../api/client.js';
import { useCatalogConfig } from '../../hooks/useCatalogConfig.js';
import FormField from '../../components/FormField.jsx';
import { ErrorState, PageLoader } from '../../components/states.jsx';
import { productFormSchema, toApiBody, toFormValues } from './productSchema.js';

const selectClass = 'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm';

function ProductForm({ product }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: config } = useCatalogConfig();
  const [serverError, setServerError] = useState(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm({ resolver: zodResolver(productFormSchema), defaultValues: toFormValues(product) });

  const category = useWatch({ control, name: 'category' });
  const brands = config?.categories.find((c) => c.slug === category)?.brands ?? [];

  const save = useMutation({
    mutationFn: (body) =>
      product ? adminApi.updateProduct(product._id, body) : adminApi.createProduct(body),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      queryClient.invalidateQueries({ queryKey: ['product', saved.slug] });
      navigate('/admin/products');
    },
    onError: (err) => setServerError(errorMessage(err, 'Save failed')),
  });

  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) => {
        setServerError(null);
        save.mutate(toApiBody(v));
      })}
      className="grid max-w-2xl gap-4 rounded-lg border bg-white p-6 sm:grid-cols-2"
    >
      {serverError && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2"
        >
          {serverError}
        </p>
      )}
      <div className="sm:col-span-2">
        <FormField id="name" label="Name" error={errors.name?.message} {...register('name')} />
      </div>
      <div>
        <label htmlFor="category" className="mb-1 block text-sm font-medium">
          Category
        </label>
        <select
          id="category"
          className={selectClass}
          {...register('category', {
            // A brand only makes sense within its category.
            onChange: () => setValue('brand', ''),
          })}
        >
          <option value="">Choose…</option>
          {config?.categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        {errors.category && <p className="mt-1 text-xs text-red-600">{errors.category.message}</p>}
      </div>
      <div>
        <label htmlFor="brand" className="mb-1 block text-sm font-medium">
          Brand
        </label>
        <select id="brand" className={selectClass} disabled={!category} {...register('brand')}>
          <option value="">Choose…</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        {errors.brand && <p className="mt-1 text-xs text-red-600">{errors.brand.message}</p>}
      </div>
      <FormField
        id="priceRupees"
        label="Price (₹)"
        type="number"
        step="0.01"
        min="0"
        error={errors.priceRupees?.message}
        {...register('priceRupees')}
      />
      <FormField
        id="stock"
        label="Stock"
        type="number"
        min="0"
        error={errors.stock?.message}
        {...register('stock')}
      />
      <FormField
        id="rating"
        label="Rating (0–5)"
        type="number"
        step="0.1"
        min="0"
        max="5"
        error={errors.rating?.message}
        {...register('rating')}
      />
      <FormField
        id="imageUrl"
        label="Image URL"
        type="url"
        error={errors.imageUrl?.message}
        {...register('imageUrl')}
      />
      <div className="sm:col-span-2">
        <label htmlFor="description" className="mb-1 block text-sm font-medium">
          Description
        </label>
        <textarea id="description" rows={4} className={selectClass} {...register('description')} />
      </div>
      <div className="flex gap-3 sm:col-span-2">
        <button
          type="submit"
          disabled={save.isPending}
          className="rounded-md bg-gray-900 px-5 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
        >
          {save.isPending ? 'Saving…' : product ? 'Save changes' : 'Create product'}
        </button>
        <Link to="/admin/products" className="rounded-md border px-5 py-2 text-sm">
          Cancel
        </Link>
      </div>
    </form>
  );
}

export default function ProductFormPage() {
  const { slug } = useParams();
  const {
    data: product,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['product', slug],
    queryFn: () => catalogApi.product(slug),
    enabled: !!slug,
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{slug ? 'Edit product' : 'New product'}</h1>
      {slug && isPending && <PageLoader />}
      {slug && isError && <ErrorState message="Could not load the product." onRetry={refetch} />}
      {(!slug || product) && <ProductForm key={product?._id ?? 'new'} product={product} />}
    </div>
  );
}
