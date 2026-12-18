import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { COMPANY, CONTACT_EMAIL, MAKER } from "@/lib/site";

export const metadata: Metadata = {
    title: "Terms – Kab Doge?",
    description: "The simple rules for using Kab Doge?.",
};

export default function TermsPage() {
    return (
        <LegalPage title="Terms" intro="The simple rules for using Kab Doge?. By creating an account, you agree to them.">
            <h2>Free during beta</h2>
            <p>
                Kab Doge? is free while it&apos;s in beta. If we ever start charging, we&apos;ll tell you first, and you can download your data or leave before paying anything.
            </p>

            <h2>Who can use it</h2>
            <p>You must be 18 or older to create an account. You&apos;re responsible for keeping your password safe and for everything done in your account.</p>

            <h2>Your customers&apos; details</h2>
            <p>
                You add the names, phone numbers and notes of your customers, and often of children and their parents. You must have their permission to keep these details and
                to contact them about fees. Only add what you need.
            </p>

            <h2>Your WhatsApp messages</h2>
            <p>
                Reminders open in your own WhatsApp, and you send them. You&apos;re responsible for what you send and who you send it to. Please be polite and don&apos;t message
                people who&apos;ve asked you to stop.
            </p>

            <h2>We don&apos;t handle money</h2>
            <p>
                Payments go straight from your customers to you, through Easypaisa, JazzCash, your bank or in cash. Kab Doge? never receives, holds or moves money, and can&apos;t
                refund or chase a payment. Check your account before you confirm that someone has paid.
            </p>

            <h2>No guarantees</h2>
            <p>
                We work hard to keep Kab Doge? running and your data safe, but we can&apos;t promise it will always be available or free of mistakes. Keep your own records of
                important payments, and download your data now and then.
            </p>

            <h2>Misuse</h2>
            <p>
                Don&apos;t use Kab Doge? to send spam, to harass anyone, to collect money you&apos;re not owed, or to break the law. If you do, we may close your account.
            </p>

            <h2>Leaving</h2>
            <p>
                You can delete your account at any time in Settings › Account. See our <Link href="/privacy">Privacy policy</Link> for what&apos;s removed.
            </p>

            <h2>Contact</h2>
            <p>
                Kab Doge? is made by {MAKER} ({COMPANY}), Pakistan. Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </p>
        </LegalPage>
    );
}
