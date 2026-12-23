"use client";

import { useState } from "react";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";

export interface PersonValues {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  status: string;
}

export function emptyPerson(): PersonValues {
  return { id: "", fullName: "", email: "", mobile: "", status: "ACTIVE" };
}

/** Client-side checks mirror the server (Contact validators); the server remains authoritative. */
export function validatePerson(v: PersonValues, idLabel: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!v.id.trim()) e.id = `Enter the ${idLabel.toLowerCase()}.`;
  else if (!/^[A-Za-z0-9][A-Za-z0-9_.\/-]{0,31}$/.test(v.id.trim())) e.id = "Use up to 32 letters, numbers, dots, dashes, underscores or slashes.";
  if (!v.fullName.trim()) e.fullName = "Enter the full name.";
  if (v.email.trim() && !/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) e.email = "Enter a valid email address, or leave it empty.";
  if (v.mobile.trim() && !/^\+?[0-9][0-9 ()-]{5,22}$/.test(v.mobile.trim())) e.mobile = "Enter a valid phone number, or leave it empty.";
  return e;
}

export function PersonFields({
  values,
  onChange,
  errors,
  idLabel,
  idHint,
  showStatus = true,
}: {
  values: PersonValues;
  onChange: (v: PersonValues) => void;
  errors: Record<string, string>;
  idLabel: string;
  idHint?: string;
  showStatus?: boolean;
}) {
  const set = (k: keyof PersonValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...values, [k]: e.target.value });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={idLabel} required error={errors.id} hint={idHint}>
        <Input value={values.id} onChange={set("id")} autoComplete="off" spellCheck={false} maxLength={32} />
      </Field>
      <Field label="Full name" required error={errors.fullName}>
        <Input value={values.fullName} onChange={set("fullName")} autoComplete="off" maxLength={150} />
      </Field>
      <Field label="Email" error={errors.email} hint="Optional">
        <Input type="email" value={values.email} onChange={set("email")} autoComplete="off" maxLength={254} />
      </Field>
      <Field label="Mobile" error={errors.mobile} hint="Optional">
        <Input type="tel" value={values.mobile} onChange={set("mobile")} autoComplete="off" maxLength={24} />
      </Field>
      {showStatus && (
        <Field label="Status" error={errors.status}>
          <Select value={values.status} onChange={set("status")}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>
        </Field>
      )}
    </div>
  );
}

/** Maps server field names to form names. */
export function mapServerFields(fields: Record<string, string>, idField: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) out[k === idField ? "id" : k] = v;
  return out;
}

export function useFormState<T>(initial: T) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  return { values, setValues, errors, setErrors };
}
