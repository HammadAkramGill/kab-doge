import Link from "next/link";
import { COMPANY, CONTACT_EMAIL, MAKER } from "@/lib/site";

const link = "font-semibold text-ink/70 underline-offset-[3px] hover:underline";

/** "Privacy · Terms" */
export function LegalLinks({ className = "" }: { className?: string }) {
    return (
        <p className={`text-[13px] text-muted ${className}`}>
            <Link href="/privacy" prefetch={false} className={link}>Privacy</Link>
            <span aria-hidden> · </span>
            <Link href="/terms" prefetch={false} className={link}>Terms</Link>
        </p>
    );
}

/** "Built by Hammad Akram Gill · HAG LABS · haglabsofficial@gmail.com" */
export function MadeBy({ className = "" }: { className?: string }) {
    return (
        <p className={`text-[13px] text-muted ${className}`}>
            Built by {MAKER} · {COMPANY} ·{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className={link}>
                {CONTACT_EMAIL}
            </a>
        </p>
    );
}
