import Link from "next/link";
import type { ReactNode } from "react";
import { RellyMascot } from "@/components/ui/relly-mascot";

export function RecapCardFrame({
  href,
  opened,
  className,
  testId,
  children,
}: {
  readonly href: string;
  readonly opened: boolean;
  readonly className: string;
  readonly testId?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={opened ? undefined : "pt-14"}>
      <Link href={href} data-testid={testId} className={className}>
        {!opened && (
          <RellyMascot
            pose="peek"
            size="md"
            hideExclamation
            className="absolute -top-[89px] right-4 sm:right-6 z-10"
          />
        )}
        {children}
      </Link>
    </div>
  );
}
