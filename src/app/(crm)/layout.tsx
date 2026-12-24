import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/modules/auth/actions";
import { ROLE_LABELS } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { Avatar } from "@/ui/Avatar";
import { LiveRefresh } from "./LiveRefresh";
import { NavLinks, NavList } from "./NavLinks";

export default function CrmLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen lg:flex">
      <aside className="bg-sidebar lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col">
        <div className="flex items-center justify-between px-5 py-4 lg:block lg:py-6">
          <Link href="/leads" aria-label="Leads">
            <Image src="/logo.png" alt="Soft Water Pros" width={600} height={354} priority className="h-10 w-auto lg:h-16" />
          </Link>
        </div>
        <Suspense fallback={<NavList pathname={null} />}>
          <NavLinks />
        </Suspense>
        <div className="hidden lg:mt-auto lg:block">
          <Suspense>
            <SignedInAs />
          </Suspense>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">{children}</main>
      <LiveRefresh />
    </div>
  );
}

async function SignedInAs() {
  const viewer = await requireViewer();
  return (
    <div className="border-t border-sidebar-hover px-5 py-4">
      <div className="flex items-center gap-3">
        <Avatar path={viewer.imagePath} name={viewer.name} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{viewer.name}</p>
          <p className="text-xs text-sidebar-text">{ROLE_LABELS[viewer.role]}</p>
        </div>
      </div>
      <form action={signOut}>
        <button type="submit" className="mt-2 text-xs text-sidebar-text underline hover:text-white">
          Sign out
        </button>
      </form>
    </div>
  );
}
