import Link from "next/link";
import { Play } from "lucide-react";

/** "Try the demo" → /demo: a business of any type with sample data, no sign-up. */
export default function TryDemoLink({ className = "" }: { className?: string }) {
    return (
        <Link href="/demo" className={`press h-14 lg:px-7 rounded-full bg-mist text-ink text-base font-semibold flex items-center justify-center gap-2 ${className}`}>
            <Play size={16} strokeWidth={2.2} className="fill-current" /> Try the demo
        </Link>
    );
}
