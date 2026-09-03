import { CommonModule } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import {
  CardComponent,
  IconModule,
  SectionHeaderComponent,
  TypographyModule,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import {
  AccountAssetEmailData,
  ACCOUNT_ASSET_EMAIL_STATUS_I18N_KEYS,
  AccountAssetIpData,
  AccountAssetServiceData,
  emptyAccountAssetEmail,
  emptyAccountAssetIp,
  emptyAccountAssetService,
  isAccountAssetField,
  normalizeAccountAssetEmailStatus,
  normalizeAccountAssetIpStatus,
  parseAccountAssetValue,
} from "../../cipher-form/components/account-assets/account-asset-fields";

type AccountAssetServiceName = "gpt" | "claude";

type AccountAssetsViewData = {
  gpt: AccountAssetServiceData;
  claude: AccountAssetServiceData;
  ip: AccountAssetIpData;
  email: AccountAssetEmailData;
  secondaryEmailInfo: string;
  info: string;
};

const SERVICE_STATUS_I18N_KEYS: Record<number, string> = {
  0: "accountStatusUnregistered",
  1: "accountStatusRegistered",
  2: "accountStatusBanned",
  3: "accountStatusActive",
  4: "accountStatusPreActivationBanned",
};

const GPT_PLAN_I18N_KEYS: Record<string, string> = {
  free: "gptPlanFree",
  plus: "gptPlanPlus",
  pro5x: "gptPlanPro5x",
  pro20x: "gptPlanPro20x",
};

const CLAUDE_PLAN_I18N_KEYS: Record<string, string> = {
  free: "claudePlanFree",
  pro: "claudePlanPro",
  max5x: "claudePlanMax5x",
  max20x: "claudePlanMax20x",
};

const BILLING_TYPE_I18N_KEYS: Record<string, string> = {
  monthly: "accountBillingMonthly",
  yearly: "accountBillingYearly",
};

const EMAIL_COUNTRY_I18N_KEYS: Record<string, string> = {
  CN: "emailCountryChina",
  US: "emailCountryUnitedStates",
  GB: "emailCountryUnitedKingdom",
  CA: "emailCountryCanada",
  AU: "emailCountryAustralia",
  JP: "emailCountryJapan",
  SG: "emailCountrySingapore",
  DE: "emailCountryGermany",
  FR: "emailCountryFrance",
  HK: "emailCountryHongKong",
  TW: "emailCountryTaiwan",
  KR: "emailCountrySouthKorea",
  MY: "emailCountryMalaysia",
  PH: "emailCountryPhilippines",
  TH: "emailCountryThailand",
  VN: "emailCountryVietnam",
  ID: "emailCountryIndonesia",
  IN: "emailCountryIndia",
  BR: "emailCountryBrazil",
  MX: "emailCountryMexico",
  OTHER: "emailCountryOther",
};

/** Read-only presentation of the structured account-asset fields used by JinVault login items. */
@Component({
  selector: "app-account-assets-view",
  templateUrl: "./account-assets-view.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    CardComponent,
    IconModule,
    SectionHeaderComponent,
    TypographyModule,
    I18nPipe,
  ],
})
export class AccountAssetsViewComponent {
  readonly cipher = input.required<CipherView>();

  readonly accountAssets = computed<AccountAssetsViewData>(() => {
    const values = new Map(
      (this.cipher().fields ?? [])
        .filter((field) => isAccountAssetField(field.name, field.value))
        .map((field) => [field.name?.trim().toLowerCase(), field.value ?? ""]),
    );

    const gpt = {
      ...emptyAccountAssetService(),
      ...parseAccountAssetValue<Partial<AccountAssetServiceData>>(values.get("gpt"), {}),
    };
    const claude = {
      ...emptyAccountAssetService(),
      ...parseAccountAssetValue<Partial<AccountAssetServiceData>>(values.get("claude"), {}),
    };
    const ip = {
      ...emptyAccountAssetIp(),
      ...parseAccountAssetValue<Partial<AccountAssetIpData>>(values.get("ip"), {}),
    };
    const email = {
      ...emptyAccountAssetEmail(),
      ...parseAccountAssetValue<Partial<AccountAssetEmailData>>(values.get("email_asset"), {}),
    };

    return {
      gpt: { ...gpt, status: this.normalizeServiceStatus(gpt.status) },
      claude: { ...claude, status: this.normalizeServiceStatus(claude.status) },
      ip: { ...ip, status: normalizeAccountAssetIpStatus(ip.status) },
      email: { ...email, status: normalizeAccountAssetEmailStatus(email.status) },
      secondaryEmailInfo: values.get("secondary_email_info") ?? "",
      info: values.get("info") ?? "",
    };
  });

  constructor(private readonly i18nService: I18nService) {}

  serviceStatus(service: AccountAssetServiceData): string {
    return this.translate(
      SERVICE_STATUS_I18N_KEYS[Number(service.status)] ?? "accountStatusUnregistered",
    );
  }

  serviceStatusClass(service: AccountAssetServiceData): string {
    switch (Number(service.status)) {
      case 3:
        return "jin-vault-view-status-success";
      case 2:
      case 4:
        return "jin-vault-view-status-danger";
      case 1:
        return "jin-vault-view-status-info";
      default:
        return "jin-vault-view-status-neutral";
    }
  }

  servicePlan(serviceName: AccountAssetServiceName, value: string): string {
    if (!value) {
      return "—";
    }

    const keys = serviceName === "gpt" ? GPT_PLAN_I18N_KEYS : CLAUDE_PLAN_I18N_KEYS;
    return keys[value] ? this.translate(keys[value]) : value;
  }

  billingType(value: string): string {
    if (!value) {
      return "—";
    }
    return BILLING_TYPE_I18N_KEYS[value] ? this.translate(BILLING_TYPE_I18N_KEYS[value]) : value;
  }

  ipStatus(value: AccountAssetIpData["status"]): string {
    return this.translate(`ipStatus${this.capitalize(normalizeAccountAssetIpStatus(value))}`);
  }

  ipStatusClass(value: AccountAssetIpData["status"]): string {
    return normalizeAccountAssetIpStatus(value) === "normal"
      ? "jin-vault-view-status-success"
      : "jin-vault-view-status-danger";
  }

  emailStatus(value: AccountAssetEmailData["status"]): string {
    return this.translate(
      ACCOUNT_ASSET_EMAIL_STATUS_I18N_KEYS[normalizeAccountAssetEmailStatus(value)],
    );
  }

  emailStatusClass(value: AccountAssetEmailData["status"]): string {
    switch (normalizeAccountAssetEmailStatus(value)) {
      case "normal":
        return "jin-vault-view-status-success";
      case "abnormal":
        return "jin-vault-view-status-warning";
      default:
        return "jin-vault-view-status-danger";
    }
  }

  emailCountry(value: string): string {
    if (!value) {
      return "—";
    }

    const normalized = value.trim().toUpperCase();
    return EMAIL_COUNTRY_I18N_KEYS[normalized]
      ? this.translate(EMAIL_COUNTRY_I18N_KEYS[normalized])
      : value;
  }

  showPaymentDetails(service: AccountAssetServiceData): boolean {
    return (
      [2, 3].includes(Number(service.status)) ||
      [
        service.plan,
        service.billingType,
        service.cardholderName,
        service.cardNumber,
        service.cardExpiry,
        service.cardCvv,
        service.expiresAt,
      ].some((value) => Boolean(value))
    );
  }

  displayDateTime(value: string): string {
    if (!value) {
      return "—";
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return new Intl.DateTimeFormat(this.i18nService.translationLocale || "zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  }

  displayValue(value: string | null | undefined): string {
    return value || "—";
  }

  formatCardNumber(value: string): string {
    if (!value) {
      return "—";
    }
    return value
      .replace(/\s+/g, "")
      .replace(/(.{4})/g, "$1 ")
      .trim();
  }

  private normalizeServiceStatus(value: number | string | null | undefined): number {
    const status = Number(value);
    return [0, 1, 2, 3, 4].includes(status) ? status : 0;
  }

  private translate(key: string): string {
    return this.i18nService.t(key);
  }

  private capitalize(value: string): string {
    return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
  }
}
