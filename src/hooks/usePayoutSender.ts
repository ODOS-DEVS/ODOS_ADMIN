import { useEffect, useState } from "react";

import { getPayoutSender, type PayoutSender } from "@/api/payoutSenderApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";

/** Who pays withdrawals. Null until it has loaded; the server decides either way. */
export function usePayoutSender() {
  const { token } = useAdminAuth();
  const [sender, setSender] = useState<PayoutSender | null>(null);

  useEffect(() => {
    if (!token) return;
    let isCurrent = true;
    getPayoutSender(token)
      .then((loaded) => isCurrent && setSender(loaded))
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [token]);

  return { sender, setSender };
}
