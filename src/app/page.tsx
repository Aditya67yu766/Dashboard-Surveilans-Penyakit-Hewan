import { redirect } from "next/navigation";

// Halaman depan selalu login. Dashboard tersedia di /dashboard setelah masuk.
export default function HomePage() {
  redirect("/login");
}
