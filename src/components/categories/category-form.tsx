"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useApiMutation } from "@/lib/api/hooks";
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  type CategoryColor,
  type CategoryIcon,
  type CategoryKind,
} from "@/modules/categories/types";
import { createCategorySchema } from "@/modules/categories/validation";
import { COLOR_CLASSES, ICONS } from "./appearance";

const schema = createCategorySchema.pick({ name: true }).loose();

type Values = {
  name: string;
  /** Empty for a top-level category. */
  parentId: string;
  icon: CategoryIcon;
  color: CategoryColor;
};

const words = (value: string) => value.replace(/-\d+$/, "").replaceAll("-", " ");

const choice =
  "flex size-10 cursor-pointer items-center justify-center rounded-control border border-border has-checked:border-primary has-checked:ring-2 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-primary";

export function CategoryForm(props: {
  kind: CategoryKind;
  defaults: Values;
  /** Top-level categories this one may sit under. */
  parents: { id: string; name: string }[];
  /** Present when editing. */
  categoryId?: string;
  /** A category with subcategories has to stay at the top level. */
  hasChildren?: boolean;
}) {
  const router = useRouter();
  const { mutateAsync } = useApiMutation();
  const [error, setError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema as unknown as z.ZodType<Values, Values>),
    defaultValues: props.defaults,
  });
  const { errors, isSubmitting } = form.formState;
  const list = `/settings/categories?kind=${props.kind}`;

  const submit = form.handleSubmit(async ({ parentId, name, icon, color }) => {
    setError(undefined);
    const body = { name: name.trim(), icon, color, parentId: parentId || null };
    const result = await mutateAsync(
      props.categoryId
        ? { method: "PATCH", path: `/api/v1/categories/${props.categoryId}`, body }
        : { method: "POST", path: "/api/v1/categories", body: { ...body, kind: props.kind } },
    );
    if (result.ok) {
      toast.success(props.categoryId ? "Category saved" : "Category added");
      router.push(list);
      router.refresh();
      return;
    }
    const fields = result.fields ?? {};
    if (fields.name) form.setError("name", { message: fields.name });
    if (fields.parentId) form.setError("parentId", { message: fields.parentId });
    if (!fields.name && !fields.parentId) setError(result.message);
  });

  return (
    <form method="post" onSubmit={submit} noValidate>
      <ReadyFieldset className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}
        <Input label="Category name" error={errors.name?.message} {...form.register("name")} />
        <Select
          label="Inside"
          disabled={props.hasChildren}
          hint={
            props.hasChildren ? "It has subcategories, so it stays at the top level" : undefined
          }
          error={errors.parentId?.message}
          // `disabled` on the element only: React Hook Form would otherwise drop the value.
          {...form.register("parentId")}
        >
          <option value="">Nothing (top level)</option>
          {props.parents.map((parent) => (
            <option key={parent.id} value={parent.id}>
              {parent.name}
            </option>
          ))}
        </Select>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Icon</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_ICONS.map((value) => {
              const Icon = ICONS[value];
              return (
                <label key={value} title={words(value)} className={choice}>
                  <input
                    type="radio"
                    value={value}
                    className="sr-only"
                    {...form.register("icon")}
                  />
                  <Icon aria-hidden className="size-5" />
                  <span className="sr-only">{words(value)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLORS.map((value) => (
              <label key={value} title={value} className={`group ${choice}`}>
                <input type="radio" value={value} className="sr-only" {...form.register("color")} />
                <span
                  className={`flex size-6 items-center justify-center rounded-full ${COLOR_CLASSES[value].fill}`}
                >
                  {/* The tick marks the choice without relying on colour. */}
                  <Check
                    aria-hidden
                    className="hidden size-4 text-surface group-has-checked:block"
                  />
                </span>
                <span className="sr-only">{value}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2">
          <Link href={list} className={buttonClass("secondary")}>
            Cancel
          </Link>
          <Button type="submit" disabled={isSubmitting}>
            {props.categoryId ? "Save changes" : "Add category"}
          </Button>
        </div>
      </ReadyFieldset>
    </form>
  );
}
