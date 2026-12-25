import { AssetType } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const createLicenseSchema = z.object({
  channelId: z.string().min(1).optional(),
  assetTitle: z.string().min(1),
  artistOrCreator: z.string().min(1),
  provider: z.string().min(1),
  licenseCode: z.string().min(1),
  assetType: z.nativeEnum(AssetType),
  validFrom: z.coerce.date(),
  validUntil: z.coerce.date().optional(),
  certificateUrl: z.string().url().optional().or(z.literal("")),
  notes: z.string().optional(),
});

export async function GET(request: Request) {
  const channelId = new URL(request.url).searchParams.get("channelId");
  const channel = channelId
    ? await prisma.channel.findUnique({ where: { id: channelId }, select: { id: true } })
    : await prisma.channel.findFirst({ where: { mode: "SANDBOX" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!channel) return NextResponse.json({ error: "Sandbox channel not found" }, { status: 404 });
  const licenses = await prisma.licenseVault.findMany({ where: { channelId: channel.id }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ licenses });
}

export async function POST(request: Request) {
  let input: z.infer<typeof createLicenseSchema>;
  try {
    input = createLicenseSchema.parse(await request.json());
  } catch (error) {
    return NextResponse.json({ error: error instanceof z.ZodError ? error.flatten() : "Invalid JSON body" }, { status: 400 });
  }
  const channel = input.channelId
    ? await prisma.channel.findUnique({ where: { id: input.channelId }, select: { id: true } })
    : await prisma.channel.findFirst({ where: { mode: "SANDBOX" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!channel) return NextResponse.json({ error: "Channel not found" }, { status: 404 });
  try {
    const license = await prisma.licenseVault.create({
      data: {
        channelId: channel.id, assetTitle: input.assetTitle, artistOrCreator: input.artistOrCreator,
        provider: input.provider, licenseCode: input.licenseCode, assetType: input.assetType,
        validFrom: input.validFrom, validUntil: input.validUntil,
        certificateUrl: input.certificateUrl || null, notes: input.notes,
      },
    });
    return NextResponse.json({ license }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "licenseCode already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not create license" }, { status: 500 });
  }
}
