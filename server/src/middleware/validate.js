import { z } from 'zod';
import { AppError } from '../utils/AppError.js';

// validate({ body, query, params }) parses each part with its Zod schema and
// stores the results on req.valid. Handlers read only req.valid, never raw
// req.body or req.query (which is read-only in Express 5 anyway).
// A part without a schema is parsed as an empty strict object, so unexpected
// input is rejected rather than silently ignored.
const empty = z.object({}).strict();

export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    const parts = { body: body ?? null, query: query ?? empty, params: params ?? null };
    const valid = {};
    const issues = [];

    for (const [part, schema] of Object.entries(parts)) {
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        valid[part] = result.data;
      } else {
        for (const i of result.error.issues) {
          issues.push({ location: part, path: i.path.join('.'), message: i.message });
        }
      }
    }

    if (issues.length) {
      return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid request', issues));
    }
    req.valid = valid;
    next();
  };
}
