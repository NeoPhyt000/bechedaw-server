// An error with a status code and a message that is safe to show the user.
// Example: throw new AppError(404, "Category not found.")
export class AppError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
