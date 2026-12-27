import type { z } from "zod";

/** One definition drives both the running endpoint and its Swagger documentation. */
type Schema = z.ZodType | undefined;

export type Contract<
  Body extends Schema = Schema,
  Params extends Schema = Schema,
  Query extends Schema = Schema,
> = {
  method: "get" | "post" | "patch" | "put" | "delete";
  path: `/api/v1/${string}`;
  tag: string;
  summary: string;
  description?: string;
  body?: Body;
  /** Path parameters, written `{id}` in `path`. A value that does not match is a 404. */
  params?: Params;
  query?: Query;
  /** Omit only with status 204. */
  response?: z.ZodType;
  status?: 200 | 201 | 204;
  /** Extra error statuses beyond those every endpoint can return. */
  errors?: Record<number, string>;
};

export function defineContract<
  Body extends Schema = undefined,
  Params extends Schema = undefined,
  Query extends Schema = undefined,
>(contract: Contract<Body, Params, Query>) {
  return contract;
}
