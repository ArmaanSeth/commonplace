import { DailyWord } from "@/components/DailyWord";
import { getDb } from "@/lib/db/client";
import { listWords } from "@/lib/db/words";
import { requireUser } from "@/lib/session";

export default async function TodayPage() {
  const user = await requireUser();
  const saved = (await listWords(await getDb(), user.id)).map(({ id, term }) => ({ id, term }));
  return <DailyWord saved={saved} />;
}
