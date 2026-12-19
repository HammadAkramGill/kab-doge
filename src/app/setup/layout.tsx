import { BusinessProvider } from "@/lib/business";

export default function SetupLayout({ children }: { children: React.ReactNode }) {
    return <BusinessProvider>{children}</BusinessProvider>;
}
