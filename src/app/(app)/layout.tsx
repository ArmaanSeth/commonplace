import { redirect } from "next/navigation";
import { Nav } from "@/components/Nav";
import { getUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await getUser())) redirect("/signin");
  return (
    <>
      <Nav />
      <main className="pb-32 sm:pb-20">{children}</main>
    </>
  );
}
