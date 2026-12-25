import { prisma } from "@/lib/db";

const WINDOW_MS = 60 * 60 * 1000; // 1 jam

export async function checkRateLimit(identifier: string) {
  const maxRequests = Number(process.env.AGENT_RATE_LIMIT_MAX_PER_HOUR ?? 10);
  const now = new Date();
  const key = `investigate:${identifier}`;

  const existing = await prisma.rateLimit.findUnique({ where: { key } });

  if (!existing || now.getTime() - existing.windowStart.getTime() >= WINDOW_MS) {
    const updated = await prisma.rateLimit.upsert({
      where: { key },
      update: { count: 1, windowStart: now },
      create: { key, count: 1, windowStart: now },
    });

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - updated.count),
      resetAt: new Date(updated.windowStart.getTime() + WINDOW_MS),
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: new Date(existing.windowStart.getTime() + WINDOW_MS),
    };
  }

  const updated = await prisma.rateLimit.update({
    where: { key },
    data: { count: { increment: 1 } },
  });

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - updated.count),
    resetAt: new Date(updated.windowStart.getTime() + WINDOW_MS),
  };
}