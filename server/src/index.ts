import "dotenv/config";
import { createApp } from "./app.js";
import { connectDb } from "./db.js";
import { assertAuthConfig } from "./middleware/auth.js";

const PORT = Number(process.env.PORT ?? 4000);
const MONGODB_URI = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/collectdesk";

async function main() {
  assertAuthConfig();
  if (process.env.NODE_ENV === "production" && !process.env.TOKEN_SECRET) {
    console.warn("TOKEN_SECRET is not set: everyone is signed out whenever the server restarts");
  }
  await connectDb(MONGODB_URI);
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`CollectDesk API listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error("Failed to start server", err);
  process.exit(1);
});
