import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await prisma.licenseVault.deleteMany({ where: { id } });
  if (result.count === 0) return NextResponse.json({ error: "License not found" }, { status: 404 });
  return NextResponse.json({ ok: true, deletedId: id });
}
