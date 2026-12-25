import app from "./app.js";
import { connectToDatabase } from "./config/db.js";
import { env } from "./config/env.js";

await connectToDatabase();

app.listen(env.port, () => {
  console.log(`Server running at http://localhost:${env.port}`);
});
