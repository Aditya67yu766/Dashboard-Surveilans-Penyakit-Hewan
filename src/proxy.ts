import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "../auth.config";

const { auth } = NextAuth(authConfig);

export default auth((request) => {
  const { pathname } = request.nextUrl;
  const session = request.auth;
  const isLoggedIn = Boolean(session?.user);
  const mustChangePassword = session?.user.mustChangePassword ?? false;

  if (pathname.startsWith("/laporan/")) return NextResponse.next();
  if (pathname.startsWith("/api/reports/") && pathname !== "/api/reports/send") return NextResponse.next();

  // Halaman depan selalu login, termasuk saat sesi masih aktif.
  if (pathname === "/") return NextResponse.redirect(new URL("/login", request.url));

  if (pathname === "/login") {
    if (isLoggedIn) {
      return NextResponse.redirect(new URL(mustChangePassword ? "/ganti-password" : "/dashboard", request.url));
    }
    return NextResponse.next();
  }

  if (!isLoggedIn) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (mustChangePassword && pathname !== "/ganti-password" && pathname !== "/api/account/password") {
    return NextResponse.redirect(new URL("/ganti-password", request.url));
  }

  if (!mustChangePassword && pathname === "/ganti-password") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
});

export const config = {
  // Jangan jalankan middleware untuk aset statis (gambar, font, ikon, dll.)
  // agar file di /public tidak ikut dialihkan ke halaman login.
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpe?g|gif|svg|webp|ico|txt|xml|woff2?|ttf|otf)$).*)"],
};
