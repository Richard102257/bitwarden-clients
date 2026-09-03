import { FieldType } from "@bitwarden/common/vault/enums";
import {
  CipherViewLike,
  CipherViewLikeUtils,
} from "@bitwarden/common/vault/utils/cipher-view-like-utils";

import {
  ACCOUNT_ASSET_IP_STATUS_I18N_KEYS,
  ACCOUNT_ASSET_EMAIL_STATUS_I18N_KEYS,
  AccountAssetEmailData,
  emptyAccountAssetEmail,
  isAccountAssetField,
  normalizeAccountAssetEmailStatus,
  normalizeAccountAssetIpStatus,
  parseAccountAssetValue,
  AccountAssetIpData,
  AccountAssetServiceData,
} from "../../cipher-form/components/account-assets/account-asset-fields";

export type VaultItemListCustomField = {
  name: string;
  value: string;
};

export type VaultItemExpiryState = "none" | "active" | "warning" | "expired";

export type VaultItemExpiry = {
  date?: string;
  state: VaultItemExpiryState;
  /** Remaining time while the item is in the three-day warning window. */
  countdown?: {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  };
};

export type VaultItemListServiceDetails = {
  statusKey?: string;
  registeredAt?: string;
  expiry: VaultItemExpiry;
};

export type VaultItemListAccountAssets = {
  ip: {
    address?: string;
    port?: string;
    supplier?: string;
    statusKey?: string;
    purchasedAt?: string;
    expiry: VaultItemExpiry;
  };
  gpt: VaultItemListServiceDetails;
  claude: VaultItemListServiceDetails;
  email: {
    statusKey?: string;
  };
};

export type VaultItemListDetails = {
  username?: string;
  uri?: string;
  customFields: VaultItemListCustomField[];
  additionalCustomFieldCount: number;
  hasAccountAssets: boolean;
  accountAssets: VaultItemListAccountAssets;
};

const ACCOUNT_STATUS_I18N_KEYS: Record<string, string> = {
  "0": "accountStatusUnregistered",
  "1": "accountStatusRegistered",
  "2": "accountStatusBanned",
  "3": "accountStatusActive",
  "4": "accountStatusPreActivationBanned",
  unregistered: "accountStatusUnregistered",
  registered: "accountStatusRegistered",
  banned: "accountStatusBanned",
  active: "accountStatusActive",
  activated: "accountStatusActive",
  pre_activation_banned: "accountStatusPreActivationBanned",
  "pre-activation-banned": "accountStatusPreActivationBanned",
};

const EXPIRY_WARNING_MS = 3 * 24 * 60 * 60 * 1000;
const ACCOUNT_ASSET_LIST_FIELD_NAMES = new Set(["gpt", "claude", "ip"]);

/**
 * Build the compact, safe-to-scan metadata shown in a vault list row.
 *
 * Passwords, TOTP values, hidden fields, linked fields, URI paths, query strings, and fragments
 * are deliberately excluded. A user has to open the item to see those values.
 */
export function getVaultItemListDetails(
  cipher: CipherViewLike,
  maxCustomFields = Number.MAX_SAFE_INTEGER,
  now = Date.now(),
): VaultItemListDetails {
  const login = CipherViewLikeUtils.getLogin(cipher);
  const username = clean(login?.username);
  const uri = login?.uris
    ?.map((loginUri) => {
      const hostname = CipherViewLikeUtils.getUriHostname(loginUri);
      if (!hostname) {
        return undefined;
      }

      const port = loginUri.uri?.match(/:(\d+)(?:[/?#]|$)/)?.[1];
      return port ? `${hostname}:${port}` : hostname;
    })
    .find((value): value is string => value != null);

  const fields = CipherViewLikeUtils.getFields(cipher) ?? [];
  const accountAssets = parseAccountAssets(fields, now);
  const allCustomFields = fields.flatMap((field) => {
    if (isAccountAssetField(field.name, field.value)) {
      return [];
    }

    const fieldType = (field as { type?: FieldType }).type;
    // Older list-view payloads may omit the type for text fields. Treat only that case and the
    // explicit Text/Boolean types as list-safe; Hidden and Linked values must stay concealed.
    if (
      fieldType !== undefined &&
      fieldType !== FieldType.Text &&
      fieldType !== FieldType.Boolean
    ) {
      return [];
    }

    const name = clean(field.name);
    const value = clean(field.value);
    return name && value ? [{ name, value }] : [];
  });

  const visibleCustomFields = allCustomFields.slice(0, Math.max(0, maxCustomFields));

  return {
    username,
    uri,
    customFields: visibleCustomFields,
    additionalCustomFieldCount: allCustomFields.length - visibleCustomFields.length,
    // Only the columns represented in the list make the asset columns relevant. Auxiliary
    // fields such as `info` and `secondary_email_info` belong to the editor but should not make
    // otherwise ordinary rows grow three empty columns.
    hasAccountAssets: fields.some(
      (field) =>
        ACCOUNT_ASSET_LIST_FIELD_NAMES.has(field.name?.trim().toLowerCase() ?? "") &&
        isAccountAssetField(field.name, field.value),
    ),
    accountAssets,
  };
}

function parseAccountAssets(
  fields: { name?: string | null; value?: string | undefined }[],
  now = Date.now(),
): VaultItemListAccountAssets {
  const values = new Map(
    fields
      .filter((field) => isAccountAssetField(field.name, field.value))
      .map((field) => [field.name!.trim().toLowerCase(), field.value]),
  );

  const rawIp = values.get("ip");
  const rawEmail = values.get("email_asset");
  const hasIpField = Boolean(clean(rawIp));
  const hasEmailField = Boolean(clean(rawEmail));
  const ip = parseAccountAssetValue<AccountAssetIpData>(rawIp, {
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
  });
  const ipSupplier = clean(ip.supplier);
  const ipPurchasedAt = parseAssetDate(ip.purchasedAt);
  const email = parseAccountAssetValue<AccountAssetEmailData>(rawEmail, emptyAccountAssetEmail());
  const emailStatus = normalizeAccountAssetEmailStatus(email.status);

  return {
    ip: {
      address: clean(ip.address),
      ...(clean(ip.port) ? { port: clean(ip.port) } : {}),
      ...(ipSupplier ? { supplier: ipSupplier } : {}),
      ...(hasIpField
        ? { statusKey: ACCOUNT_ASSET_IP_STATUS_I18N_KEYS[normalizeAccountAssetIpStatus(ip.status)] }
        : {}),
      ...(ipPurchasedAt ? { purchasedAt: ipPurchasedAt } : {}),
      expiry: parseExpiry(ip.expiresAt, now),
    },
    gpt: parseService(values.get("gpt"), now),
    claude: parseService(values.get("claude"), now),
    email: hasEmailField
      ? {
          statusKey: ACCOUNT_ASSET_EMAIL_STATUS_I18N_KEYS[emailStatus],
        }
      : {},
  };
}

function parseService(value?: string, now = Date.now()): VaultItemListServiceDetails {
  const service = parseAccountAssetValue<AccountAssetServiceData>(value, {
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
  });

  const normalizedStatus = String(service.status ?? "")
    .trim()
    .toLowerCase();
  const statusKey =
    ACCOUNT_STATUS_I18N_KEYS[normalizedStatus || "0"] ?? "accountStatusUnregistered";
  const registeredAt = parseAssetDate(service.registeredAt);
  return {
    // A missing GPT/Claude field represents the editor's default “未注册” state.
    // Keep that state visible in the list instead of rendering an ambiguous dash placeholder.
    statusKey,
    ...(registeredAt ? { registeredAt } : {}),
    expiry: parseExpiry(service.expiresAt, now),
  };
}

function parseAssetDate(value?: string | null): string | undefined {
  const normalized = clean(value);
  if (!normalized) {
    return undefined;
  }

  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? formatDate(timestamp) : normalized;
}

function parseExpiry(value?: string | null, now = Date.now()): VaultItemExpiry {
  const normalized = clean(value);
  if (!normalized) {
    return { state: "none" };
  }

  const timestamp = Date.parse(normalized);
  if (!Number.isFinite(timestamp)) {
    // Keep an entered value visible, but don't mark an unparseable legacy value as expired.
    return { date: normalized, state: "active" };
  }

  const remaining = timestamp - now;
  const state = remaining <= 0 ? "expired" : remaining <= EXPIRY_WARNING_MS ? "warning" : "active";
  return {
    date: formatDate(timestamp),
    state,
    ...(state === "warning" ? { countdown: formatCountdown(remaining) } : {}),
  };
}

function formatCountdown(remaining: number): NonNullable<VaultItemExpiry["countdown"]> {
  const totalSeconds = Math.max(1, Math.ceil(remaining / 1000));
  return {
    days: Math.floor(totalSeconds / (24 * 60 * 60)),
    hours: Math.floor((totalSeconds % (24 * 60 * 60)) / (60 * 60)),
    minutes: Math.floor((totalSeconds % (60 * 60)) / 60),
    seconds: totalSeconds % 60,
  };
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function clean(value?: string | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
