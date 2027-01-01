import { Nav } from "@/components/Nav";
import { RelationSync } from "@/components/RelationSync";
import { SelectionLookup } from "@/components/SelectionLookup";
import { getDb } from "@/lib/db/client";
import { listUnchecked } from "@/lib/db/words";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const unchecked = await listUnchecked(await getDb(), user.id);
  return (
    <>
      <Nav />
      <main className="pb-32 sm:pb-20">{children}</main>
      <RelationSync words={unchecked} />
      <SelectionLookup />
    </>
  );
}
