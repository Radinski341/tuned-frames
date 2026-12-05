import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { ContactRequestSchema } from "@/lib/photography/contact";
import { CONTACT_EMAIL } from "@/lib/photography/site";

const RATE_LIMIT_WINDOW = 1000 * 60 * 15; // 15 minutes
const RATE_LIMIT_MAX = 5;
const rateLimitMap = new Map<string, { count: number; reset: number }>();

function getClientKey(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "anonymous";
  }
  return  "anonymous";
}

function checkRateLimit(key: string) {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || entry.reset < now) {
    rateLimitMap.set(key, { count: 1, reset: now + RATE_LIMIT_WINDOW });
    return { allowed: true };
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return { allowed: false, retryAfter: Math.ceil((entry.reset - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true };
}

async function sendEmail(data: ReturnType<typeof ContactRequestSchema.parse>) {
 const transporter = nodemailer.createTransport({
   host: "smtp.gmail.com",
   port: 587,
   secure: false,
   auth: {
     user: "pecinski5@gmail.com",
     pass: process.env.GMAIL_PASS,
   },
 });

  const bodyLines = [
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    data.phone ? `Phone: ${data.phone}` : null,
    `Project Type: ${data.projectType}`,
    data.budget ? `Budget: ${data.budget}` : null,
    "",
    "Message:",
    data.message,
  ].filter(Boolean);

  const mailOptions = {
      from: "pecinski5@gmail.com",
      to: [
        CONTACT_EMAIL,
        "radinskikire@gmail.com",
        "pecinski5@gmail.com"
      ],
      subject: `New photography inquiry — ${data.projectType}`,
      text: bodyLines.join("\n"),
    };

  const result = await transporter.sendMail(mailOptions);
  if (result.accepted.length === 0) throw new Error("SMTP did not accept any recipient");
}

export async function POST(request: NextRequest) {
  const ipKey = getClientKey(request);
  const limit = checkRateLimit(ipKey);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again soon." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } }
    );
  }

  const json = await request.json().catch(() => null);
  if (!json) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (typeof json.website === "string" && json.website.trim().length > 0) {
    return NextResponse.json({ success: true, skipped: true });
  }

  const parseResult = ContactRequestSchema.safeParse(json);
  if (!parseResult.success) {
    return NextResponse.json({ error: parseResult.error.flatten() }, { status: 422 });
  }

  if (!process.env.GMAIL_PASS) {
    return NextResponse.json({ success: false, delivered: false }, { status: 503 });
  }

  try {
    await sendEmail(parseResult.data);
    return NextResponse.json({ success: true, delivered: true });
  } catch (error) {
    console.error("Failed to send contact email", error);
    return NextResponse.json({ success: false, delivered: false }, { status: 502 });
  }
}
