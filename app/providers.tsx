"use client";

import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react";
import { ReactNode, useMemo } from "react";

export function Providers({ children }: { children: ReactNode }) {
  const client = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_CONVEX_URL;
    return url ? new ConvexReactClient(url) : null;
  }, []);

  if (!client) {
    return (
      <div className="neo-container py-20">
        <div className="neo-card p-6">
          <h2 className="text-xl">Backend not configured</h2>
          <p className="mt-2 font-body">
            Set <code>NEXT_PUBLIC_CONVEX_URL</code> in <code>.env.local</code> and restart.
          </p>
        </div>
      </div>
    );
  }
  return <ConvexAuthProvider client={client}>{children}</ConvexAuthProvider>;
}
