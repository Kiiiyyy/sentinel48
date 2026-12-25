import { PrismaClient } from "@prisma/client";
import { resetSandboxDatabase } from "../src/lib/sandbox-seed";

const prisma = new PrismaClient();

async function main() {
  const channel = await resetSandboxDatabase(prisma);
  console.log(
    `✅ Sandbox seeded: ${channel.name} (${channel.videos.length} videos, ${channel.licenses.length} licenses)`
  );
}

main()
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });