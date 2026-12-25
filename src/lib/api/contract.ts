import type { z } from "zod";

/** One definition drives both the running endpoint and its Swagger documentation. */
export type Contract<Body extends z.ZodType | undefined = z.ZodType | undefined> = {
  method: "get" | "post" | "patch" | "put" | "delete";
  path: `/api/v1/${string}`;
  tag: string;
  summary: string;
  description?: string;
  body?: Body;
  response: z.ZodType;
  status?: 200 | 201;
  /** Extra error statuses beyond those every endpoint can return. */
  errors?: Record<number, string>;
};

export function defineContract<Body extends z.ZodType | undefined = undefined>(
  contract: Contract<Body>,
) {
  return contract;
}
