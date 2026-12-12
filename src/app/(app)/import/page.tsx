import { ImportWords } from "@/components/ImportWords";
import { getDb } from "@/lib/db/client";
import { listWords } from "@/lib/db/words";
import { requireUser } from "@/lib/session";

export default async function ImportPage() {
  const user = await requireUser();
  const saved = (await listWords(await getDb(), user.id)).map(({ term }) => term);
  return <ImportWords saved={saved} />;
}
