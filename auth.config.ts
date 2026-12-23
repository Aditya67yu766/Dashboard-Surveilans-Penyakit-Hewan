import type { NextAuthConfig } from "next-auth";

/**
 * Konfigurasi Auth.js yang ringan (tanpa database/bcrypt) untuk dipakai di proxy.
 * Tujuannya agar middleware tidak perlu memuat driver database saat cold start.
 */
export const authConfig = {
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/login" },
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.mustChangePassword = user.mustChangePassword;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = token.role === "admin" || token.role === "petugas" ? token.role : "petugas";
        session.user.mustChangePassword = token.mustChangePassword === true;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
