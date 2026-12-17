import Sidebar from "@/components/Sidebar";
import TabBar from "@/components/TabBar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            <Sidebar />
            <div className="lg:pl-64">
                <div className="mx-auto w-full max-w-md lg:max-w-5xl min-h-dvh px-5 lg:px-10 pt-6 lg:pt-10 pb-40 lg:pb-12">
                    {children}
                </div>
            </div>
            <TabBar />
        </>
    );
}