import { AppShell } from "@/components/app-shell";
import { AuthProvider } from "@/components/auth-provider";
import { listInvestigations } from "@/db/repository";
import { InvestigationsProvider } from "@/lib/use-investigations";

// Data awal diambil per request (tetap memakai cache data Next.js) agar halaman
// terautentikasi tidak perlu fetch daftar investigasi dari browser saat pertama dibuka.
export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let initialInvestigations;
  try {
    initialInvestigations = await listInvestigations();
  } catch (error) {
    console.error("Gagal memuat data awal investigasi:", error);
    initialInvestigations = undefined;
  }

  return (
    <AuthProvider>
      <InvestigationsProvider initialInvestigations={initialInvestigations}>
        <AppShell>{children}</AppShell>
      </InvestigationsProvider>
    </AuthProvider>
  );
}
