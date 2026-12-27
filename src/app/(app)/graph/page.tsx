import { AllWordsGraph } from "@/components/AllWordsGraph";
import { Page } from "@/components/Masthead";
import { ViewSwitch } from "@/components/ViewSwitch";
import { getDb } from "@/lib/db/client";
import { listLinks, listTerms } from "@/lib/db/words";
import { requireUser } from "@/lib/session";

export default async function GraphPage() {
  const user = await requireUser();
  const db = await getDb();
  const [terms, links] = await Promise.all([listTerms(db, user.id), listLinks(db, user.id)]);
  return (
    <Page title="Your words" aside={<ViewSwitch current="graph" />}>
      <AllWordsGraph terms={terms} links={links} />
    </Page>
  );
}
