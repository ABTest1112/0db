import { handle } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth/session";

export const GET = handle(async () => {
  const user = await getCurrentUser();
  return Response.json(
    { user: user ? { id: user.id, email: user.email, name: user.name, plan: user.plan } : null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
});
