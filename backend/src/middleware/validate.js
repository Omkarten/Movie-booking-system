import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req.body / req.params / req.query against zod schemas and REPLACES
 * each part with the parsed output, so controllers receive coerced, typed data
 * (e.g. numeric ids as numbers) and never touch raw strings.
 *
 * Usage: router.post('/x', validate({ body: schema }), controller)
 */
export function validate(schemas) {
  return (req, _res, next) => {
    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({
          field: [part, ...issue.path].join('.'),
          message: issue.message,
        }));
        return next(ApiError.badRequest('Request validation failed', details));
      }

      // req.query is a getter-only property on Express 5; assigning to a local
      // copy keeps this working across both 4 and 5.
      Object.defineProperty(req, part, { value: result.data, writable: true, configurable: true });
    }
    return next();
  };
}
