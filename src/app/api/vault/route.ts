import { AssetType } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AppMode } from "@prisma/client";
import { ensureLiveChannel } from "@/lib/live-channel";

const createLicenseSchema = z.object({
  mode: z.enum([AppMode.SANDBOX, AppMode.LIVE]).optional().default(AppMode.SANDBOX),
  channelId: z.string().min(1).optional(),
  assetTitle: z.string().min(1),
  artistOrCreator: z.string().min(1),
  provider: z.string().min(1),
  licenseCode: z.string().min(1),
  assetType: z.nativeEnum(AssetType),
  validFrom: z.string().datetime({ offset: true }).or(z.string().date()).transform((value) => new Date(value)),
  validUntil: z.string().datetime({ offset: true }).or(z.string().date()).transform((value) => new Date(value)).optional(),
  certificateUrl: z.string().url().optional().or(z.literal("")),
  notes: z.string().optional(),
}).superRefine((value, context) => {
  for (const [field, date] of [["validFrom", value.validFrom], ["validUntil", value.validUntil]] as const) {
    if (date && (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1970 || date.getUTCFullYear() > 2099)) {
      context.addIssue({ code: "custom", path: [field], message: "Date must be between 1970 and 2099." });
    }
  }
  if (value.validUntil && value.validUntil < value.validFrom) {
    context.addIssue({ code: "custom", path: ["validUntil"], message: "validUntil cannot be earlier than validFrom." });
  }
});

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const channelId = params.get("channelId");
  const mode = params.get("mode") ?? AppMode.SANDBOX;
  if (mode !== AppMode.SANDBOX && mode !== AppMode.LIVE) {
    return NextResponse.json({ error: "mode must be SANDBOX or LIVE" }, { status: 400 });
  }
  const channel = channelId
    ? await prisma.channel.findUnique({ where: { id: channelId }, select: { id: true } })
    : mode === AppMode.LIVE
      ? await ensureLiveChannel()
      : await prisma.channel.findFirst({ where: { mode }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!channel) return NextResponse.json({ error: `${mode} channel not found` }, { status: 404 });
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
    : input.mode === AppMode.LIVE
      ? await ensureLiveChannel()
      : await prisma.channel.findFirst({ where: { mode: input.mode }, orderBy: { createdAt: "asc" }, select: { id: true } });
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
