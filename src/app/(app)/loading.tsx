import { Bone } from "@/components/Skeleton";

/** Any owner screen while it opens: heading, a card and rows (the tab bar and sidebar are already there). */
export default function Loading() {
    return (
        <main role="status" aria-label="Loading" className="opening px-5 pt-[calc(var(--sat)+16px)] lg:pt-10">
            <Bone className="h-10 w-44 rounded-[14px]" />
            <Bone className="mt-6 h-44 rounded-[28px]" />
            <div className="mt-5 flex flex-col gap-3">
                {[0, 1, 2, 3].map((i) => (
                    <Bone key={i} className="h-16 rounded-2xl" />
                ))}
            </div>
        </main>
    );
}
