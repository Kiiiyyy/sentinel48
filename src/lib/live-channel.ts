import { AppMode } from "@prisma/client";
import { prisma } from "@/lib/db";

export async function ensureLiveChannel() {
  return prisma.channel.upsert({
    where: { externalChannelId: "UC_SENTINEL48_LIVE_WORKSPACE" },
    update: {
      name: "Live YouTube Workspace",
      niche: "YouTube Creator Live Audit",
      isMonetized: false,
      defaultRpmIdr: 18500,
      mode: AppMode.LIVE,
    },
    create: {
      externalChannelId: "UC_SENTINEL48_LIVE_WORKSPACE",
      name: "Live YouTube Workspace",
      niche: "YouTube Creator Live Audit",
      isMonetized: false,
      defaultRpmIdr: 18500,
      mode: AppMode.LIVE,
    },
  });
}
