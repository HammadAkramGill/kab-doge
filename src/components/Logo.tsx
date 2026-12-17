export default function Logo({ size = 30 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
            <path d="M14 10v44" stroke="#0B0B0B" strokeWidth="7" strokeLinecap="square" fill="none" />
            <path d="M15 38L33 22M22 32l12 22" stroke="#0B0B0B" strokeWidth="7" strokeLinecap="square" fill="none" />
            <path d="M38 20a8 8 0 1 1 12 7c-2.6 1.5-4 3-4 6" stroke="#1E8A4C" strokeWidth="5.5" strokeLinecap="square" fill="none" />
            <path d="M42.5 46h7v7h-7z" fill="#1E8A4C" />
        </svg>
    );
}