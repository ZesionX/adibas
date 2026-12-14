import { z } from 'zod';

// Shared Zod pieces.
export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'must be a valid id');
export const idParams = z.object({ id: objectId });

const int = (min, max) => z.coerce.number().int().min(min).max(max);
export const paginationQuery = (maxPageSize = 50, defaultPageSize = 10) =>
  z.object({
    page: int(1, 1000).default(1),
    pageSize: int(1, maxPageSize).default(defaultPageSize),
  });
