import Logo from "./Logo";

/** Full-screen loading state: the k? logo breathing softly. No spinner. */
export default function Splash() {
    return (
        <div className="min-h-dvh flex items-center justify-center" role="status" aria-label="Loading">
            <span className="pulse size-16 rounded-full bg-mist flex items-center justify-center">
                <Logo size={36} />
            </span>
        </div>
    );
}
