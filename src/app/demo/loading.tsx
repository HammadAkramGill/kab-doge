import { Bone } from "@/components/Skeleton";

/** The logo, heading and five cards, where they'll appear. */
export default function Loading() {
    return (
        <main role="status" aria-label="Loading" className="min-h-dvh w-full max-w-md lg:max-w-4xl mx-auto flex flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-10 lg:justify-center lg:py-12">
            <div className="flex items-center gap-2 sm:gap-3">
                <Bone className="size-10 rounded-full" />
                <Bone className="size-13 rounded-full" />
            </div>
            <Bone className="mt-8 h-10 w-3/4 max-w-sm rounded-[14px]" />
            <Bone className="mt-4 h-5 w-full max-w-xl rounded-full" />
            <div className="mt-8 grid grid-cols-1 lg:grid-cols-6 gap-3">
                {[0, 1, 2, 3, 4].map((i) => (
                    <Bone key={i} className={`h-[104px] lg:h-[176px] rounded-[26px] lg:col-span-2 ${i === 3 ? "lg:col-start-2" : ""}`} />
                ))}
            </div>
        </main>
    );
}
