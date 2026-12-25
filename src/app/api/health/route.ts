import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, database: "connected", geminiConfigured: Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY), youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY), timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json({ ok: false, database: "disconnected", timestamp: new Date().toISOString() }, { status: 503 });
  }
}
