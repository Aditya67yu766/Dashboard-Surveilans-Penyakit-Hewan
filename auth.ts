import { compare } from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Kata sandi", type: "password" },
      },
      async authorize(credentials) {
        const email = typeof credentials.email === "string" ? credentials.email.trim().toLowerCase() : "";
        const password = typeof credentials.password === "string" ? credentials.password : "";
        if (!email || !password) return null;

        const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
        if (!user || !user.isActive) return null;
        if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) return null;

        const passwordMatches = await compare(password, user.passwordHash);
        if (!passwordMatches) {
          const attempts = user.failedLoginAttempts + 1;
          await db.update(users).set({
            failedLoginAttempts: attempts,
            lockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null,
            updatedAt: new Date(),
          }).where(eq(users.id, user.id));
          return null;
        }

        await db.update(users).set({
          failedLoginAttempts: 0,
          lockedUntil: null,
          updatedAt: new Date(),
        }).where(eq(users.id, user.id));

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          mustChangePassword: user.mustChangePassword,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.role = user.role;
        token.mustChangePassword = user.mustChangePassword;
      }
      if (trigger === "update" && token.sub) {
        const [account] = await db.select({
          name: users.name,
          email: users.email,
          role: users.role,
          mustChangePassword: users.mustChangePassword,
          isActive: users.isActive,
        }).from(users).where(eq(users.id, token.sub)).limit(1);
        if (account?.isActive) {
          token.name = account.name;
          token.email = account.email;
          token.role = account.role;
          token.mustChangePassword = account.mustChangePassword;
        }
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = token.role === "admin" || token.role === "petugas" ? token.role : "petugas";
        session.user.mustChangePassword = token.mustChangePassword === true;
      }
      return session;
    },
  },
});
