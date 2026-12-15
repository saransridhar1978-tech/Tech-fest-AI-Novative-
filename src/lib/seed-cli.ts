import { getDb } from "./db";

async function main() {
  await getDb();
  console.log("AI NOVATIVE database initialized and seeded successfully.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Database seed failed:", err);
  process.exit(1);
});
