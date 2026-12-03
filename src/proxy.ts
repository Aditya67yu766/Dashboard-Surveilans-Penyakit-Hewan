import { NextResponse } from "next/server";
import { auth } from "../auth";

export default auth((request) => {
  const { pathname } = request.nextUrl;
  const session = request.auth;
  const isLoggedIn = Boolean(session?.user);
  const mustChangePassword = session?.user.mustChangePassword ?? false;

  if (pathname.startsWith("/laporan/")) return NextResponse.next();
  if (pathname.startsWith("/api/reports/") && pathname !== "/api/reports/send") return NextResponse.next();

  if (pathname === "/login") {
    if (!isLoggedIn) return NextResponse.next();
    return NextResponse.redirect(new URL(mustChangePassword ? "/ganti-password" : "/", request.url));
  }

  if (!isLoggedIn) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (mustChangePassword && pathname !== "/ganti-password" && pathname !== "/api/account/password") {
    return NextResponse.redirect(new URL("/ganti-password", request.url));
  }

  if (!mustChangePassword && pathname === "/ganti-password") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|logo-bv-lampung.png).*)"],
};
