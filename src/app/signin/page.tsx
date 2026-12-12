import { redirect } from "next/navigation";
import { googleEnabled } from "@/lib/auth";
import { getUser } from "@/lib/session";
import { SignInForm } from "./SignInForm";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getUser()) redirect("/");
  const { error } = await searchParams;
  return (
    <main className="mx-auto grid min-h-screen max-w-5xl content-center gap-8 p-4 sm:p-8 md:grid-cols-[1.15fr_1fr] md:items-stretch md:gap-14">
      {/* The app introduces itself as an entry in its own dictionary. */}
      <div className="plate flex flex-col justify-center md:min-h-[34rem] md:px-8!">
        <h1 className="headword text-5xl min-[420px]:text-6xl sm:text-7xl md:text-5xl lg:text-6xl">commonplace</h1>
        <p className="mt-3 font-serif text-xl text-lilac italic">noun</p>
        <p className="mt-6 max-w-xs font-serif text-2xl leading-snug">Your own dictionary of the words you meet.</p>
      </div>
      <div className="mx-auto w-full max-w-sm self-center">
        <SignInForm google={googleEnabled()} oauthError={error} />
      </div>
    </main>
  );
}
