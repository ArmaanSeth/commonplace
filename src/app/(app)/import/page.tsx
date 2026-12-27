import { ImportWords } from "@/components/ImportWords";
import { getDb } from "@/lib/db/client";
import { listTerms } from "@/lib/db/words";
import { requireUser } from "@/lib/session";

export default async function ImportPage() {
  const user = await requireUser();
  const saved = (await listTerms(await getDb(), user.id)).map(({ id, term }) => ({ id, term }));
  return <ImportWords saved={saved} />;
}
