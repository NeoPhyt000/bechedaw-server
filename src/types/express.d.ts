import type { User } from "../modules/user/user.types.js";

// Lets us write req.user in any route that uses verifyToken.
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}
