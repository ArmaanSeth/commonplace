import { DailyWord } from "@/components/DailyWord";
import { getDb } from "@/lib/db/client";
import { listWords } from "@/lib/db/words";
import { getUser } from "@/lib/session";

export default async function TodayPage() {
  const user = (await getUser())!;
  const saved = (await listWords(await getDb(), user.id)).map(({ id, term }) => ({ id, term }));
  return <DailyWord saved={saved} />;
}
