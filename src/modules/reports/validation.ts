import { z } from "zod";

const date = z.iso
  .date("Use the format YYYY-MM-DD")
  .refine((value) => value >= "2000-01-01" && value <= "2100-12-31", "Date is out of range");

export const periodQuerySchema = z.strictObject({
  from: date.optional().describe("Defaults to the first of the end date's month"),
  to: date.optional().describe("Defaults to today"),
});
