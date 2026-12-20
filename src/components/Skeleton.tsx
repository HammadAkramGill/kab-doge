/** Grey shapes shown the moment a screen is opened, until it's there. */
export function Bone({ className = "" }: { className?: string }) {
    return <span aria-hidden className={`pulse block bg-mist ${className}`} />;
}

/** /login: the logo, heading, two fields and the button, where they'll appear. */
export function LoginSkeleton() {
    return (
        <main className="min-h-dvh lg:grid lg:grid-cols-2" role="status" aria-label="Loading">
            <div className="min-h-dvh w-full max-w-md mx-auto flex flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-10 lg:justify-center lg:py-12">
                <div className="flex items-center gap-2 sm:gap-3">
                    <Bone className="size-10 rounded-full" />
                    <Bone className="size-13 max-sm:size-11 rounded-full" />
                </div>
                <Bone className="mt-10 lg:mt-12 h-10 w-4/5 rounded-[14px]" />
                <Bone className="mt-4 h-5 w-3/5 rounded-full" />
                <Bone className="mt-12 h-14 rounded-[18px]" />
                <Bone className="mt-8 h-14 rounded-[18px]" />
                <Bone className="mt-5 h-14 rounded-full" />
            </div>
            <div aria-hidden className="hidden lg:block m-4 rounded-[30px] bg-ink" />
        </main>
    );
}
