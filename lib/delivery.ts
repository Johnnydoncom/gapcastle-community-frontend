import type { PackageSize } from "@/lib/types";

/** Naira, without kobo: ₦3,623. */
export const naira = (amount: number | null | undefined) =>
  amount === null || amount === undefined ? "—" : `₦${Math.round(amount).toLocaleString("en-NG")}`;

/**
 * Packed sizes offered to givers. The courier prices delivery by weight, so each size
 * stands for the top of its weight band. Keep in step with App\Enums\PackageSize.
 */
export const PACKAGE_SIZES: { value: PackageSize; label: string; weight: string; examples: string }[] = [
  { value: "small", label: "Small", weight: "Up to 2 kg", examples: "Books, clothes, phone, shoes" },
  { value: "medium", label: "Medium", weight: "Up to 5 kg", examples: "Small appliance, school bag, toys" },
  { value: "large", label: "Large", weight: "Up to 10 kg", examples: "Microwave, monitor, baby car seat" },
  { value: "xlarge", label: "Extra large", weight: "Up to 25 kg", examples: "Office chair, TV, standing fan" },
];

export const COURIER_NAME = "Redspeed (Red Star Express)";
