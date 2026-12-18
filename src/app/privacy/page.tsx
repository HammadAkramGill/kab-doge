import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { COMPANY, CONTACT_EMAIL, MAKER } from "@/lib/site";

export const metadata: Metadata = {
    title: "Privacy – Kab Doge?",
    description: "What Kab Doge? stores, why, and how to download or delete it.",
};

export default function PrivacyPage() {
    return (
        <LegalPage title="Privacy" intro="Kab Doge? keeps only what it needs to send your bills and show who has paid. We don't sell it, we don't show ads, and we don't track you.">
            <h2>Who runs Kab Doge?</h2>
            <p>
                Kab Doge? is made by {MAKER} ({COMPANY}) in Pakistan. Questions or requests about your data: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </p>

            <h2>What we store</h2>
            <ul>
                <li><strong>Your account:</strong> your email address and a scrambled form of your password.</li>
                <li><strong>Your business:</strong> its name, type, WhatsApp number, the day fees are due and your reminder message.</li>
                <li><strong>Your customers:</strong> the names, phone numbers, notes and monthly fees you add.</li>
                <li><strong>Bills:</strong> each month&apos;s amount, whether it&apos;s paid, how and when, and when you sent a reminder.</li>
                <li><strong>Payment methods:</strong> the account titles, numbers, IBANs and payment QR images you add for customers to pay you.</li>
                <li><strong>Payment screenshots:</strong> when a parent or customer says they&apos;ve paid, the screenshot and note they send.</li>
                <li><strong>Activity:</strong> a list of what happened (paid, reminded, confirmed, customer added) for your notifications.</li>
            </ul>

            <h2>Why</h2>
            <p>
                Only to run the app for you: to make the bills, show your customers how to pay, send reminders from your WhatsApp, and show you who has paid. We don&apos;t use your
                data or your customers&apos; data for anything else.
            </p>

            <h2>Where it&apos;s kept</h2>
            <p>
                Your data is stored with <strong>Supabase</strong> (database, sign-in and file storage). The app itself is served by <strong>Vercel</strong>. Both keep it on secure
                servers and only process it to run Kab Doge?.
            </p>

            <h2>No selling, no ads, no tracking</h2>
            <p>
                We don&apos;t sell or share your data. There are no ads, no analytics and no tracking tools. The only cookie is the one that keeps you signed in, and the app
                can&apos;t work without it.
            </p>

            <h2>Payment screenshots</h2>
            <p>
                A screenshot a customer sends can only be seen by the business it was sent to, never by other customers or by anyone with the bill link. It is deleted
                automatically 30 days after the business confirms or rejects the payment.
            </p>

            <h2>Bill links</h2>
            <p>
                Each bill has its own private link, made of random letters, which you share with that customer. Anyone who has the link can see that one bill, so only send it to
                the person it&apos;s for. Bill pages are hidden from Google and other search engines.
            </p>

            <h2>Download or delete everything</h2>
            <p>
                In <strong>Settings › Account</strong> you can download your customers and bills as spreadsheet files (CSV) at any time. You can also delete your account there.
                That removes your business, customers, bills, payment methods, QR images, screenshots and activity for good, and can&apos;t be undone.
            </p>

            <h2>Your customers&apos; details</h2>
            <p>
                You add your customers&apos; details, so you decide what goes in. Only add what you need to collect fees, and see our <Link href="/terms">Terms</Link> for your part
                in looking after it.
            </p>

            <h2>Changes</h2>
            <p>If this policy changes, we&apos;ll update the date at the top of this page.</p>
        </LegalPage>
    );
}
