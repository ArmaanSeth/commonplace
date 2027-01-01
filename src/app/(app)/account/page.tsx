import Link from "next/link";
import { DailyNotifications } from "@/components/DailyNotifications";
import { GeminiKey } from "@/components/GeminiKey";
import { Page } from "@/components/Masthead";
import { SignOutButton } from "@/components/SignOutButton";
import { requireUser } from "@/lib/session";

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <Page title="Account">
      <div className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-plum font-serif text-2xl text-white" aria-hidden>
          {user.name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{user.name}</p>
          <p className="break-all text-sm text-muted">{user.email}</p>
        </div>
      </div>
      <div className="sheet divide-y divide-line">
        <DailyNotifications publicKey={process.env.VAPID_PUBLIC_KEY} />
        <GeminiKey userId={user.id} />
        <section className="space-y-3 p-5 sm:p-7">
          <h2 className="font-serif text-2xl">Import</h2>
          <p className="text-[0.95rem] text-muted">Add many words at once from your notes or search tabs.</p>
          <Link href="/import" className="btn-soft w-full">Import words</Link>
        </section>
        <section className="space-y-3 p-5 sm:p-7">
          <h2 className="font-serif text-2xl">Backup</h2>
          <p className="text-[0.95rem] text-muted">Download all your words.</p>
          <div className="flex gap-2">
            <a className="btn-soft flex-1" href="/api/export?format=csv" download>CSV</a>
            <a className="btn-soft flex-1" href="/api/export?format=json" download>JSON</a>
          </div>
        </section>
      </div>
      <SignOutButton userId={user.id} />
    </Page>
  );
}
