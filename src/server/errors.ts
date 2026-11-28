/** Errors whose message is safe to show to the user. Everything else becomes a generic message. */
export class AppError extends Error {
  constructor(message: string, public status = 400, public code = 'BAD_REQUEST') {
    super(message);
  }
}
export const notFound = (what = 'Record') => new AppError(`${what} not found`, 404, 'NOT_FOUND');
export const forbidden = () => new AppError('You do not have permission to do that', 403, 'FORBIDDEN');
