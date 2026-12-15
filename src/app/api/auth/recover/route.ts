import { NextRequest, NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const accountType =
      body.account_type === "admin" || body.account_type === "super_admin"
        ? "admin"
        : "participant";

    const rlIp = checkRateLimit(`recover-ip:${ip}`, 15, 15 * 60_000);
    const rlEmail = checkRateLimit(`recover-email:${email}`, 5, 15 * 60_000);
    if (!rlIp.allowed || !rlEmail.allowed) {
      return NextResponse.json(
        {
          error: `Too many recovery requests. Please retry in ${
            rlEmail.retryAfterSec || rlIp.retryAfterSec
          }s.`,
        },
        { status: 429 }
      );
    }

    if (!email || !EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    // Log safely without confirming or exposing whether any account (or owner) exists
    await logActivity({
      actor_type: accountType === "admin" ? "admin" : "participant",
      actor_identity: email,
      activity_type: "PASSWORD_RECOVERY_REQUESTED",
      status: "info",
      details: {
        account_type: accountType,
        ip,
      },
    });

    return NextResponse.json({
      ok: true,
      message:
        "If an active account matches that email address, your recovery request has been logged safely. Contact the AI NOVATIVE administrator or owner to reset access credentials.",
    });
  } catch (error) {
    console.error("Password recovery error:", error);
    return NextResponse.json(
      { error: "Unable to process password recovery request." },
      { status: 500 }
    );
  }
}
