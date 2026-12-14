import type { User } from "@cucbong/core";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, setUnauthorizedHandler } from "../api/client";
import { Button } from "../components/ui/button";
import { strings } from "../strings";
import { SignInPage } from "./SignInPage";

interface Auth {
  user: User;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

// Forgets every cached answer except "who am I" (the gate is watching that one; clear() would detach it).
function forgetSession(queryClient: QueryClient): void {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
  queryClient.setQueryData(["me"], null);
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthGate");
  return auth;
}

// Shows the app only to a signed-in person. When the server says the session ended (401 on any call),
// it clears every cached answer and goes back to the sign-in page, on the same address.
export function AuthGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: api.me });
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setExpired(true);
      forgetSession(queryClient);
    });
    return () => setUnauthorizedHandler(undefined);
  }, [queryClient]);

  if (me.isPending) return <p className="p-6">{strings.loading}</p>;
  if (me.isError) {
    return (
      <div className="flex flex-col items-start gap-3 p-6">
        <p className="text-danger">{strings.error(me.error.message)}</p>
        <Button onClick={() => void me.refetch()}>{strings.retry}</Button>
      </div>
    );
  }
  const user = me.data;
  if (!user) {
    return <SignInPage expired={expired} onSignedIn={(signedIn) => { setExpired(false); queryClient.setQueryData(["me"], signedIn); }} />;
  }

  async function signOut() {
    try {
      await api.signOut();
    } finally {
      setExpired(false);
      forgetSession(queryClient);
    }
  }

  return <AuthContext value={{ user, signOut }}>{children}</AuthContext>;
}
