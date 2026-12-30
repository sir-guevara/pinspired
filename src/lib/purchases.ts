import { z } from "zod";

export const purchaseSchema = z.object({
  itemId: z.string().uuid(),
  price: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^\d{1,7}(\.\d{1,2})?$/.test(value),
      "Enter a price with up to two decimal places.",
    ),
  shop: z.string().trim().max(200, "Keep the shop name under 200 characters."),
});

export function priceToCents(price: string): number | null {
  if (!price) return null;
  const [whole = "0", fraction = ""] = price.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function money(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function canArchive(total: number, acquired: number): boolean {
  return total > 0 && acquired === total;
}
