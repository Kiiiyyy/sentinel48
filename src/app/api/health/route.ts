import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isGoogleOAuthConfigured } from "@/lib/google-oauth";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, database: "connected", geminiConfigured: Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY), youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY), googleOAuthConfigured: isGoogleOAuthConfigured(), timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json({ ok: false, database: "disconnected", timestamp: new Date().toISOString() }, { status: 503 });
  }
}
