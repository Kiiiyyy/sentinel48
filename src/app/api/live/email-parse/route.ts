import { NextResponse } from "next/server";
import { z } from "zod";
import { parseAndCreateEmailIncident } from "@/lib/email-alert-parser";

const schema = z.object({ subject: z.string().min(1).max(500), body: z.string().min(1).max(20000), youtubeUrlOrId: z.string().optional() });

export async function POST(request: Request) {
  let input: z.infer<typeof schema>;
  try { input = schema.parse(await request.json()); }
  catch (error) { return NextResponse.json({ error: error instanceof z.ZodError ? error.flatten() : "Invalid JSON body" }, { status: 400 }); }
  const result = await parseAndCreateEmailIncident(input);
  return NextResponse.json(result, { status: 201 });
}
