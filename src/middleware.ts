import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const protectedPaths = ["/meals", "/tasks", "/settings", "/year", "/dashboard", "/calendar", "/analytics", "/reflections", "/planner"];

function generateNonce() {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  let binary = "";
  for (let i = 0; i < array.length; i++) {
    binary += String.fromCharCode(array[i]);
  }
  return btoa(binary);
}

function contentSecurityPolicy(nonce: string) {
  // webpack HMR evaluates strings as JS in dev; allow eval only outside production.
  const devEval = process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${devEval} https://va.vercel-scripts.com`,
    // style-src allows 'unsafe-inline': React SSR + GSAP/Framer scroll animation
    // rely on dynamic inline styles (positions, transforms, widths) that can't
    // carry a nonce. Inline STYLE can't execute JS, so the real injection
    // boundary — script-src — stays strict (nonce only). A nonce here would
    // silently disable 'unsafe-inline' per the CSP spec, so it's intentionally
    // dropped from style-src.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.canva.com",
    // pdf.js renders imported planner PDFs in a same-origin worker.
    "worker-src 'self' blob:",
    "font-src 'self'",
    "connect-src 'self' https://vitals.vercel-insights.com https://va.vercel-scripts.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

function setSecurityHeaders(response: NextResponse, csp: string) {
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = generateNonce();
  const csp = contentSecurityPolicy(nonce);

  const isProtected = protectedPaths.some(
    (path) => pathname === path || pathname.startsWith(path + "/")
  );

  if (isProtected) {
    const sessionToken =
      request.cookies.get("next-auth.session-token") ??
      request.cookies.get("__Secure-next-auth.session-token");
    if (!sessionToken) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname + request.nextUrl.search);
      const redirectResponse = NextResponse.redirect(loginUrl);
      setSecurityHeaders(redirectResponse, csp);
      return redirectResponse;
    }
  }

  const requestHeaders = new Headers(request.headers);
  // Next.js reads the nonce from the incoming CSP during server rendering.
  // On Vercel, response headers alone reach the browser but not the renderer.
  requestHeaders.set("Content-Security-Policy", csp);
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  setSecurityHeaders(response, csp);

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js|register-sw.js|api/auth).*)",
  ],
};
