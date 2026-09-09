/**
 * Custom-field names used by the account-assets section.
 *
 * The values are stored in the normal encrypted cipher fields so they continue to work with
 * Vaultwarden's existing sync and export format. The dedicated account-assets form owns their
 * shape and the generic custom-field editor must not render them a second time. Legacy plain-text
 * fields with the same names remain ordinary custom fields until the user removes them.
 */
export const ACCOUNT_ASSET_FIELD_NAMES = new Set([
  "gpt",
  "claude",
  "ip",
  "email_asset",
  "secondary_email_info",
  "info",
  "appleid",
]);

const STRUCTURED_ACCOUNT_ASSET_FIELD_NAMES = new Set([
  "gpt",
  "claude",
  "ip",
  "email_asset",
  "appleid",
]);
const PLAIN_TEXT_ACCOUNT_ASSET_FIELD_NAMES = new Set(["secondary_email_info", "info"]);

export function isAccountAssetField(
  name: string | null | undefined,
  value: string | null | undefined,
): boolean {
  if (name == null) {
    return false;
  }

  const normalizedName = name.trim().toLowerCase();
  return (
    PLAIN_TEXT_ACCOUNT_ASSET_FIELD_NAMES.has(normalizedName) ||
    (STRUCTURED_ACCOUNT_ASSET_FIELD_NAMES.has(normalizedName) &&
      isStructuredAccountAssetValue(value))
  );
}

export function isStructuredAccountAssetValue(value: string | null | undefined): boolean {
  if (!value) {
    return false;
  }

  try {
    const parsed = JSON.parse(value);
    return parsed != null && typeof parsed === "object" && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

export const ACCOUNT_ASSET_FIELD_ORDER = [
  "gpt",
  "claude",
  "ip",
  "email_asset",
  "secondary_email_info",
  "info",
  "appleid",
] as const;

export type AccountAssetFieldName = (typeof ACCOUNT_ASSET_FIELD_ORDER)[number];

export type AccountAssetServiceData = {
  status: number | null;
  registeredAt: string;
  plan: string;
  billingType: string;
  rechargeChannel: string;
  cardholderName: string;
  cardNumber: string;
  cardExpiry: string;
  cardCvv: string;
  expiresAt: string;
};

export type AccountAssetIpData = {
  address: string;
  port: string;
  supplier: string;
  username: string;
  password: string;
  country: string;
  status: AccountAssetIpStatus;
  purchasedAt: string;
  validityDays: string;
  expiresAt: string;
};

export type AccountAssetIpStatus = "normal" | "expired" | "void" | "banned";

export type AccountAssetEmailData = {
  year: string;
  country: string;
  purchaseChannel: string;
  status: AccountAssetEmailStatus;
};

export type AccountAssetEmailStatus = "normal" | "banned" | "abnormal";

export type AccountAssetAppleIdData = {
  appleId: string;
  securityInfo: string;
  source: string;
  phoneNumber: string;
  phoneSource: string;
};

export function emptyAccountAssetAppleId(): AccountAssetAppleIdData {
  return {
    appleId: "",
    securityInfo: "",
    source: "",
    phoneNumber: "",
    phoneSource: "",
  };
}

export const ACCOUNT_ASSET_EMAIL_STATUS_I18N_KEYS: Record<AccountAssetEmailStatus, string> = {
  normal: "emailStatusNormal",
  banned: "emailStatusBanned",
  abnormal: "emailStatusAbnormal",
};

export const ACCOUNT_ASSET_IP_STATUS_I18N_KEYS: Record<AccountAssetIpStatus, string> = {
  normal: "ipStatusNormal",
  expired: "ipStatusExpired",
  void: "ipStatusVoid",
  banned: "ipStatusBanned",
};

export const ACCOUNT_ASSET_IP_STATUS_VALUES = Object.keys(
  ACCOUNT_ASSET_IP_STATUS_I18N_KEYS,
) as AccountAssetIpStatus[];

export const ACCOUNT_ASSET_EMAIL_STATUS_VALUES: AccountAssetEmailStatus[] = [
  "normal",
  "banned",
  "abnormal",
];

export function normalizeAccountAssetIpStatus(status: unknown): AccountAssetIpStatus {
  const normalized = String(status ?? "")
    .trim()
    .toLowerCase();

  if (ACCOUNT_ASSET_IP_STATUS_VALUES.includes(normalized as AccountAssetIpStatus)) {
    return normalized as AccountAssetIpStatus;
  }

  // Older structured IP fields did not persist a status. Treat them as healthy by default.
  return "normal";
}

export function normalizeAccountAssetEmailStatus(status: unknown): AccountAssetEmailStatus {
  const normalized = String(status ?? "")
    .trim()
    .toLowerCase();

  return ACCOUNT_ASSET_EMAIL_STATUS_VALUES.includes(normalized as AccountAssetEmailStatus)
    ? (normalized as AccountAssetEmailStatus)
    : "normal";
}

export function emptyAccountAssetService(): AccountAssetServiceData {
  return {
    status: null,
    registeredAt: "",
    plan: "",
    billingType: "",
    rechargeChannel: "",
    cardholderName: "",
    cardNumber: "",
    cardExpiry: "",
    cardCvv: "",
    expiresAt: "",
  };
}

export function emptyAccountAssetIp(): AccountAssetIpData {
  return {
    address: "",
    port: "",
    supplier: "",
    username: "",
    password: "",
    country: "",
    status: "normal",
    purchasedAt: "",
    validityDays: "",
    expiresAt: "",
  };
}

export function emptyAccountAssetEmail(): AccountAssetEmailData {
  return {
    year: "",
    country: "",
    purchaseChannel: "",
    status: "normal",
  };
}

export function parseAccountAssetValue<T>(value: string | null | undefined, fallback: T): T {
  if (!value) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(value) as T;
    return parsed ?? fallback;
  } catch {
    // Values created before the structured account-assets form are left untouched by the editor.
    return fallback;
  }
}
