import { NextRequest, NextResponse } from "next/server";

const STATE_CHANGING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function extractExpectedHost(req: NextRequest): string {
  const forwardedHost = req.headers.get("x-forwarded-host");
  if (forwardedHost) {
    return forwardedHost.split(",")[0].trim().toLowerCase();
  }
  return (req.headers.get("host") || req.nextUrl.host || "").trim().toLowerCase();
}

function isSameOriginUrl(rawUrl: string, expectedHost: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

export function middleware(req: NextRequest) {
  if (!STATE_CHANGING_METHODS.has(req.method.toUpperCase())) {
    return NextResponse.next();
  }

  const secFetchSite = req.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") {
    return NextResponse.json(
      { error: "Forbidden: cross-site request blocked by CSRF protection." },
      { status: 403 }
    );
  }

  const expectedHost = extractExpectedHost(req);
  if (!expectedHost) {
    return NextResponse.json(
      { error: "Forbidden: missing request host." },
      { status: 403 }
    );
  }

  const origin = req.headers.get("origin");
  if (origin) {
    if (!isSameOriginUrl(origin, expectedHost)) {
      return NextResponse.json(
        { error: "Forbidden: CSRF origin mismatch." },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  const referer = req.headers.get("referer");
  if (referer && !isSameOriginUrl(referer, expectedHost)) {
    return NextResponse.json(
      { error: "Forbidden: CSRF referer mismatch." },
      { status: 403 }
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
