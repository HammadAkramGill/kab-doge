import { Suspense } from "react";
import { LoginSkeleton } from "@/components/Skeleton";
import LoginScreen, { type Mode } from "./LoginScreen";

type Search = Promise<{ [key: string]: string | string[] | undefined }>;

/** Reads ?mode= on the server, so /login?mode=signup opens straight on Create account (no flash of Sign in). */
async function WithMode({ searchParams }: { searchParams: Search }) {
    const m = (await searchParams).mode;
    const mode: Mode = m === "signup" || m === "reset" ? m : "signin";
    return <LoginScreen initialMode={mode} />;
}

export default function LoginPage({ searchParams }: { searchParams: Search }) {
    return (
        <Suspense fallback={<LoginSkeleton />}>
            <WithMode searchParams={searchParams} />
        </Suspense>
    );
}
