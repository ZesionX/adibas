import { useQuery } from '@tanstack/react-query';
import { catalogApi } from '../api/endpoints.js';

// The catalog config changes only on deploy, so fetch it once per session.
export function useCatalogConfig() {
  return useQuery({
    queryKey: ['catalog-config'],
    queryFn: catalogApi.config,
    staleTime: Infinity,
  });
}
