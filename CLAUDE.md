# Kab Doge? — brief for Claude Code

Follow this on every task. Also read AGENTS.md:

@AGENTS.md

## Product

"Kab Doge?" is monthly fee collection for small businesses in Pakistan: tuitions, gyms, school vans, milk walas.

- **Owner app:** the screens in `src/app/(app)`.
- **Public bill page:** parents and customers open `/b/[token]`. No login.

Built for the Banao Express buildathon. **Judges read the commit history**, so commit small, with a clear message, after each working feature.

## Stack

- Next.js 16 App Router, TypeScript.
- Tailwind v4. Design tokens live in the `@theme` block of `src/app/globals.css`.
- Supabase through `src/lib/supabase.ts` (browser client).
- Icons: lucide-react.
- **No new UI libraries.**
- Database schema: see [supabase/schema.md](supabase/schema.md).

## Design

- White background, ink `#0B0B0B`, Inter.
- Pastel tiles: `sky`, `mint`, `butter`, `coral`, `mist`.
- Black pill buttons. Cards `rounded-[22px]` to `rounded-[30px]`.
- Status colours (labels start with a capital letter):

  | status | classes                 |
  |--------|-------------------------|
  | Paid   | `bg-mint text-paid`     |
  | Due    | `bg-butter text-due`    |
  | Late   | `bg-coral text-late`    |

- Reuse the shared classes `.press` `.in` `.well` `.row` `.grow-bar` `.no-scrollbar`.
- Hovers only inside `@media (hover: hover) and (pointer: fine)`. Hover means a pressed-in inset shadow, never a lift.
- It must not look like a generic template.

## Layout

- Mobile first.
- Screens in `src/app/(app)` get the bottom TabBar on mobile and the Sidebar on `lg` and up.
- Pages handle their own padding (`px-5` on mobile). The layout wrapper adds none on mobile.
- Every screen must look right at **390px** and **1440px**.

## Money

Whole rupees, shown as `Rs 3,000`, with `tabular-nums`.

## Before each commit

`npm run build` must pass.
