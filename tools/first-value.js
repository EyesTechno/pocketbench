// The value that a field has before anyone changes it.
export function firstValue(field) {
  if (field.value !== undefined) return field.value;
  if (field.type === "checkbox") return false;
  return field.options ? Object.keys(field.options)[0] : "";
}
