import SignOutButton from "@/components/SignOutButton";

export default function Page() {
    return (
        <main className="px-5 pt-16">
            <h1 className="text-[40px] font-bold tracking-[-1.9px]">Settings</h1>
            <div className="mt-8">
                <SignOutButton />
            </div>
        </main>
    );
}
