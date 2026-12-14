import type { ReactNode } from "react";
import { ServerBanner } from "../components/ServerBanner";
import { Card, CardBody } from "../components/ui/card";
import { strings } from "../strings";

// The frame of the pages shown before anyone is signed in.
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-4 py-10">
      <div className="flex items-center justify-center gap-2.5">
        <img src="/logo.png" alt="" className="size-10 rounded-full" />
        <span className="text-lg font-bold">{strings.appName}</span>
      </div>
      <ServerBanner />
      <Card>
        <CardBody className="flex flex-col gap-4">
          <h1 className="text-lg font-semibold">{title}</h1>
          {children}
        </CardBody>
      </Card>
    </main>
  );
}
