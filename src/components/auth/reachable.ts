import { UNREACHABLE } from "@/lib/api/client";

/** The auth client throws when the network fails; turn that into an ordinary error result. */
export async function reachable<T>(call: Promise<T>) {
  try {
    return await call;
  } catch {
    return { error: { message: UNREACHABLE, code: "UNREACHABLE" } };
  }
}
