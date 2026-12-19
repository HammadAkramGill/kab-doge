import { BusinessProvider } from "@/lib/business";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
    return <BusinessProvider>{children}</BusinessProvider>;
}
