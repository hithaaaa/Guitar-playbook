import { mongo, seed } from "./db.js";

const client = mongo();
try {
  await seed(client.db());
  console.log("Seeded the guitar database.");
} finally {
  await client.close();
}
