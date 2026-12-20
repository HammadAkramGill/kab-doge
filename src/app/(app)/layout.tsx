import AuthGate from "@/components/AuthGate";
import DemoBanner from "@/components/DemoBanner";
import InstallHint from "@/components/InstallHint";
import Sidebar from "@/components/Sidebar";
import TabBar from "@/components/TabBar";
import { BusinessProvider } from "@/lib/business";
import { LiveProvider } from "@/lib/live";

export default function AppLayout({ children }: { children: React.ReactNode }) {
    return (
        <BusinessProvider>
        <AuthGate>
            <LiveProvider>
            <Sidebar />
            <div className="lg:pl-64">
                <DemoBanner />
                <div className="mx-auto w-full max-w-md lg:max-w-5xl min-h-dvh lg:px-5 pb-40 lg:pb-12 route">
                    {children}
                </div>
            </div>
            <TabBar />
            <InstallHint />
            </LiveProvider>
        </AuthGate>
        </BusinessProvider>
    );
}
