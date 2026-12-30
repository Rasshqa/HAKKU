import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth/server";
import ConsultationWorkspace from "./ConsultationWorkspace";

export default async function KonsultasiPage() {
  const user = await getServerSessionUser();
  if (!user) redirect("/auth/masuk?callbackUrl=/konsultasi");
  return <ConsultationWorkspace key={user.id} owner={user.id} />;
}
