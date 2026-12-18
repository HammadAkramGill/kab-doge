import Link from "next/link";
import RedirectIfSignedIn from "@/components/RedirectIfSignedIn";

export default function Page() {
  return (
    <main className="min-h-dvh max-w-md mx-auto px-5 pt-16 pb-[max(env(safe-area-inset-bottom),40px)] flex flex-col">
      <div className="in w-13 h-13 rounded-full bg-mist flex items-center justify-center text-xl font-bold">
        k<span className="text-paid">?</span>
      </div>
      <h1 className="in mt-14 text-[44px] leading-[1.04] font-bold tracking-[-2px]">
        Monthly fees,<br />
        <span className="bg-mint rounded-2xl px-2 -ml-1">collected.</span><br />
        <span className="text-[#8A8A86]">No register.</span>
      </h1>
      <p className="in mt-6 text-muted">
        Kab Doge? is being built live for Banao Express. Check back soon.
      </p>
      <Link
        href="/login"
        className="in press mt-auto h-14 rounded-full bg-ink text-white text-base font-semibold flex items-center justify-center"
        style={{ animationDelay: "120ms" }}
      >
        Get started
      </Link>
      <RedirectIfSignedIn />
    </main>
  );
}