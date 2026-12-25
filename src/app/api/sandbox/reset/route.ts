import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resetSandboxDatabase } from "@/lib/sandbox-seed";

export async function POST() {
  try {
    const channel = await resetSandboxDatabase(prisma);
    return NextResponse.json({ ok: true, channelName: channel.name, resetAt: new Date().toISOString() });
  } catch {
    return NextResponse.json({ error: "Sandbox reset failed" }, { status: 500 });
  }
}
