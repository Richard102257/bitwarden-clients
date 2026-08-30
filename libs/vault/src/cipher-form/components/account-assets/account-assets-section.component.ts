// FIXME: Update this file to be type safe and remove this and next line
// @ts-strict-ignore
import { CommonModule } from "@angular/common";
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { CipherType, FieldType } from "@bitwarden/common/vault/enums";
import { FieldView } from "@bitwarden/common/vault/models/view/field.view";
import {
  CardComponent,
  FormFieldModule,
  SectionHeaderComponent,
  SelectModule,
  TypographyModule,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import { CipherFormContainer } from "../../cipher-form-container";

import {
  AccountAssetEmailData,
  AccountAssetEmailStatus,
  AccountAssetIpStatus,
  AccountAssetIpData,
  AccountAssetServiceData,
  emptyAccountAssetEmail,
  emptyAccountAssetIp,
  emptyAccountAssetService,
  isAccountAssetField,
  normalizeAccountAssetEmailStatus,
  normalizeAccountAssetIpStatus,
  parseAccountAssetValue,
} from "./account-asset-fields";

type ServiceName = "gpt" | "claude";

const SERVICE_NAMES: ServiceName[] = ["gpt", "claude"];

const EMPTY_EMAIL: AccountAssetEmailData = emptyAccountAssetEmail();
const CURRENT_YEAR = new Date().getFullYear();
const EARLIEST_EMAIL_YEAR = 1990;

/**
 * Structured fields used by the account-assets workflow.
 *
 * They are serialized into the existing encrypted custom-field collection rather than adding
 * new SDK properties. This keeps the data compatible with Vaultwarden and existing exports.
 */
@Component({
  selector: "vault-account-assets-section",
  templateUrl: "./account-assets-section.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    CardComponent,
    FormFieldModule,
    SectionHeaderComponent,
    SelectModule,
    TypographyModule,
    I18nPipe,
  ],
})
export class AccountAssetsSectionComponent implements OnInit {
  readonly accountAssetsForm = this.formBuilder.group({
    gpt: this.createServiceForm(),
    claude: this.createServiceForm(),
    ip: this.formBuilder.group({
      address: [""],
      status: ["normal" as AccountAssetIpStatus],
      purchasedAt: [""],
      expiresAt: [""],
    }),
    email: this.formBuilder.group({
      year: [""],
      country: [""],
      status: ["normal" as AccountAssetEmailStatus],
    }),
    secondaryEmailInfo: [""],
    info: [""],
  });

  readonly emailYearOptions = Array.from(
    { length: CURRENT_YEAR - EARLIEST_EMAIL_YEAR + 1 },
    (_, index) => String(CURRENT_YEAR - index),
  );

  readonly emailCountryOptions = [
    { value: "CN", label: "emailCountryChina" },
    { value: "US", label: "emailCountryUnitedStates" },
    { value: "GB", label: "emailCountryUnitedKingdom" },
    { value: "CA", label: "emailCountryCanada" },
    { value: "AU", label: "emailCountryAustralia" },
    { value: "JP", label: "emailCountryJapan" },
    { value: "SG", label: "emailCountrySingapore" },
    { value: "DE", label: "emailCountryGermany" },
    { value: "FR", label: "emailCountryFrance" },
    { value: "HK", label: "emailCountryHongKong" },
    { value: "TW", label: "emailCountryTaiwan" },
    { value: "KR", label: "emailCountrySouthKorea" },
    { value: "MY", label: "emailCountryMalaysia" },
    { value: "PH", label: "emailCountryPhilippines" },
    { value: "TH", label: "emailCountryThailand" },
    { value: "VN", label: "emailCountryVietnam" },
    { value: "ID", label: "emailCountryIndonesia" },
    { value: "IN", label: "emailCountryIndia" },
    { value: "BR", label: "emailCountryBrazil" },
    { value: "MX", label: "emailCountryMexico" },
    { value: "OTHER", label: "emailCountryOther" },
  ];

  readonly emailStatusOptions: { value: AccountAssetEmailStatus; label: string }[] = [
    { value: "normal", label: "emailStatusNormal" },
    { value: "banned", label: "emailStatusBanned" },
  ];

  readonly statusOptions = [
    { value: 0, label: "accountStatusUnregistered" },
    { value: 1, label: "accountStatusRegistered" },
    // Keep the existing values for the persisted "banned" and "active" states so
    // existing encrypted custom fields remain compatible. The new state is appended
    // numerically but presented between registered and activated in the UI.
    { value: 4, label: "accountStatusPreActivationBanned" },
    { value: 3, label: "accountStatusActive" },
    { value: 2, label: "accountStatusBanned" },
  ];

  readonly billingTypeOptions = [
    { value: "monthly", label: "accountBillingMonthly" },
    { value: "yearly", label: "accountBillingYearly" },
  ];

  readonly gptPlanOptions = [
    { value: "free", label: "gptPlanFree" },
    { value: "plus", label: "gptPlanPlus" },
    { value: "pro5x", label: "gptPlanPro5x" },
    { value: "pro20x", label: "gptPlanPro20x" },
  ];

  readonly claudePlanOptions = [
    { value: "free", label: "claudePlanFree" },
    { value: "pro", label: "claudePlanPro" },
    { value: "max5x", label: "claudePlanMax5x" },
    { value: "max20x", label: "claudePlanMax20x" },
  ];

  readonly ipStatusOptions: { value: AccountAssetIpStatus; label: string }[] = [
    { value: "normal", label: "ipStatusNormal" },
    { value: "expired", label: "ipStatusExpired" },
    { value: "void", label: "ipStatusVoid" },
    { value: "banned", label: "ipStatusBanned" },
  ];

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly cipherFormContainer: CipherFormContainer,
    private readonly formBuilder: FormBuilder,
    private readonly i18nService: I18nService,
  ) {
    this.cipherFormContainer.registerChildForm("accountAssets", this.accountAssetsForm);

    for (const serviceName of SERVICE_NAMES) {
      this.setupNumericFilter(this.serviceForm(serviceName).controls.cardNumber, 19);
      this.setupNumericFilter(this.serviceForm(serviceName).controls.cardCvv, 3);
    }

    this.accountAssetsForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.updateCipher());

    for (const serviceName of SERVICE_NAMES) {
      this.serviceForm(serviceName)
        .controls.status.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.updateServiceValidators(this.serviceForm(serviceName)));
    }
  }

  ngOnInit() {
    const prefillCipher = this.cipherFormContainer.getInitialCipherView();
    if (prefillCipher && prefillCipher.type !== CipherType.Login) {
      return;
    }

    this.setInitialValues(prefillCipher.fields ?? []);
    this.updateCipher();

    if (this.cipherFormContainer.config.mode === "partial-edit") {
      this.accountAssetsForm.disable();
    }

    this.cipherFormContainer.formStatusChange$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((status) => {
        if (status === "disabled" || this.cipherFormContainer.config.mode === "partial-edit") {
          this.accountAssetsForm.disable();
        } else {
          this.accountAssetsForm.enable();
        }
      });
  }

  serviceForm(serviceName: ServiceName): FormGroup {
    return this.accountAssetsForm.controls[serviceName] as FormGroup;
  }

  /**
   * Payment details are relevant only after the account has been paid for. A banned
   * account can still have payment details, while an account banned before activation
   * must not show them.
   */
  isPaymentDetailsVisible(serviceName: ServiceName): boolean {
    const status = Number(this.serviceForm(serviceName).controls.status.value);
    return status === 2 || status === 3;
  }

  private createServiceForm() {
    return this.formBuilder.group({
      status: [0 as number | null],
      registeredAt: [""],
      plan: [""],
      billingType: [""],
      cardNumber: [""],
      cardExpiry: [""],
      cardCvv: [""],
      expiresAt: [""],
    });
  }

  private setInitialValues(fields: FieldView[]) {
    const valueByName = new Map(
      fields
        .filter((field) => isAccountAssetField(field.name, field.value))
        .map((field) => [field.name.trim().toLowerCase(), field.value]),
    );

    for (const serviceName of SERVICE_NAMES) {
      const service = parseAccountAssetValue<AccountAssetServiceData>(
        valueByName.get(serviceName),
        emptyAccountAssetService(),
      );

      this.serviceForm(serviceName).patchValue(
        {
          // New and legacy account-asset records default to "未注册".
          status: this.normalizeStatus(service.status) ?? 0,
          registeredAt: this.toDateTimeLocal(service.registeredAt),
          plan: service.plan ?? "",
          billingType: service.billingType ?? "",
          cardNumber: service.cardNumber ?? "",
          cardExpiry: service.cardExpiry ?? "",
          cardCvv: service.cardCvv ?? "",
          expiresAt: this.toDateTimeLocal(service.expiresAt),
        },
        { emitEvent: false },
      );
      this.updateServiceValidators(this.serviceForm(serviceName));
    }

    const ip = parseAccountAssetValue<AccountAssetIpData>(
      valueByName.get("ip"),
      emptyAccountAssetIp(),
    );
    this.accountAssetsForm.controls.ip.patchValue(
      {
        address: ip.address ?? "",
        status: normalizeAccountAssetIpStatus(ip.status),
        purchasedAt: this.toDateTimeLocal(ip.purchasedAt),
        expiresAt: this.toDateTimeLocal(ip.expiresAt),
      },
      { emitEvent: false },
    );

    const email = parseAccountAssetValue<AccountAssetEmailData>(
      valueByName.get("email_asset"),
      EMPTY_EMAIL,
    );
    this.accountAssetsForm.controls.email.patchValue(
      {
        year: String(email.year ?? ""),
        country: String(email.country ?? "")
          .trim()
          .toUpperCase(),
        status: normalizeAccountAssetEmailStatus(email.status),
      },
      { emitEvent: false },
    );

    this.accountAssetsForm.patchValue(
      {
        secondaryEmailInfo: valueByName.get("secondary_email_info") ?? "",
        info: valueByName.get("info") ?? "",
      },
      { emitEvent: false },
    );
  }

  private updateServiceValidators(service: FormGroup) {
    const isActive = Number(service.controls.status.value) === 3;
    const requiredFields = [
      "plan",
      "billingType",
      "cardNumber",
      "cardExpiry",
      "cardCvv",
      "expiresAt",
    ];

    for (const fieldName of requiredFields) {
      const control = service.controls[fieldName];
      const validators = isActive ? [Validators.required] : [];

      if (fieldName === "cardNumber") {
        validators.push(this.formatValidator(/^\d{12,19}$/, "cardNumberFormatError"));
      }
      if (fieldName === "cardExpiry") {
        validators.push(this.formatValidator(/^(0[1-9]|1[0-2])\/\d{2}$/, "cardExpiryFormatError"));
      }
      if (fieldName === "cardCvv") {
        validators.push(this.formatValidator(/^\d{3}$/, "cardCvvFormatError"));
      }

      control.setValidators(validators);
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  private formatValidator(pattern: RegExp, messageKey: string) {
    return (control: AbstractControl) => {
      if (!control.value) {
        return null;
      }

      return pattern.test(control.value) ? null : { message: this.i18nService.t(messageKey) };
    };
  }

  private setupNumericFilter(control: AbstractControl, maxLength: number) {
    control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value: string) => {
      const filtered = (value ?? "").replace(/\D/g, "").slice(0, maxLength);
      if (filtered !== value) {
        control.setValue(filtered, { emitEvent: false });
      }
    });
  }

  private updateCipher() {
    const fields = this.buildFields();

    this.cipherFormContainer.patchCipher((cipher) => {
      // Replace only current structured account-asset fields. Legacy plain-text fields with names
      // such as `ip`, `gpt`, or `claude` stay in the ordinary custom-field editor until the user
      // explicitly edits or deletes them.
      const preservedFields = (cipher.fields ?? []).filter(
        (field) => !isAccountAssetField(field.name, field.value),
      );
      cipher.fields = [...preservedFields, ...fields];
      return cipher;
    });
  }

  private buildFields(): FieldView[] {
    const fields: FieldView[] = [];
    const raw = this.accountAssetsForm.getRawValue();

    const addJsonField = (name: string, value: object) => {
      if (!this.hasValues(value)) {
        return;
      }

      const field = new FieldView();
      field.type = FieldType.Text;
      field.name = name;
      field.value = JSON.stringify(value);
      fields.push(field);
    };

    const addServiceField = (name: ServiceName, service: AccountAssetServiceData) => {
      const status = Number(service.status);
      const hasAdditionalValues = [
        service.registeredAt,
        service.plan,
        service.billingType,
        service.cardNumber,
        service.cardExpiry,
        service.cardCvv,
        service.expiresAt,
      ].some((value) => value !== null && value !== undefined && value !== "");

      // Do not create empty GPT/Claude fields just because their UI defaults to
      // "未注册". This also keeps legacy, manually-created fields from being duplicated.
      if (status === 0 && !hasAdditionalValues) {
        return;
      }

      // Hide payment details for non-paid statuses, but keep their values in the
      // encrypted record so changing the status does not silently destroy data.
      addJsonField(name, {
        status: service.status,
        registeredAt: this.fromDateTimeLocal(service.registeredAt),
        plan: service.plan,
        billingType: service.billingType,
        cardNumber: service.cardNumber,
        cardExpiry: service.cardExpiry,
        cardCvv: service.cardCvv,
        expiresAt: this.fromDateTimeLocal(service.expiresAt),
      });
    };

    addServiceField("gpt", raw.gpt as AccountAssetServiceData);
    addServiceField("claude", raw.claude as AccountAssetServiceData);
    const ip = raw.ip as AccountAssetIpData;
    const ipAddress = ip.address?.trim() ?? "";
    const ipPurchasedAt = this.fromDateTimeLocal(ip.purchasedAt);
    const ipExpiresAt = this.fromDateTimeLocal(ip.expiresAt);
    const ipStatus = normalizeAccountAssetIpStatus(ip.status);
    // Do not create an IP asset field merely because the status control defaults to “normal”.
    // This keeps ordinary login items free of empty account-asset columns.
    if (ipAddress || ipPurchasedAt || ipExpiresAt || ipStatus !== "normal") {
      addJsonField("ip", {
        address: ipAddress,
        status: ipStatus,
        purchasedAt: ipPurchasedAt,
        expiresAt: ipExpiresAt,
      });
    }

    const email = raw.email as AccountAssetEmailData;
    const emailYear = email.year?.trim() ?? "";
    const emailCountry = email.country?.trim() ?? "";
    const emailStatus = normalizeAccountAssetEmailStatus(email.status);
    // Avoid creating an empty encrypted field solely because the status defaults to “normal”.
    if (emailYear || emailCountry || emailStatus !== "normal") {
      addJsonField("email_asset", {
        year: emailYear,
        country: emailCountry,
        status: emailStatus,
      });
    }

    if (raw.secondaryEmailInfo?.trim()) {
      const field = new FieldView();
      field.type = FieldType.Text;
      field.name = "secondary_email_info";
      field.value = raw.secondaryEmailInfo;
      fields.push(field);
    }

    if (raw.info?.trim()) {
      const field = new FieldView();
      field.type = FieldType.Text;
      field.name = "info";
      field.value = raw.info;
      fields.push(field);
    }

    return fields;
  }

  private hasValues(value: object): boolean {
    return Object.values(value).some((item) => item !== null && item !== undefined && item !== "");
  }

  private normalizeStatus(status: number | string | null | undefined): number | null {
    if (status === null || status === undefined || status === "") {
      return null;
    }

    const numericStatus = Number(status);
    return [0, 1, 2, 3, 4].includes(numericStatus) ? numericStatus : null;
  }

  private toDateTimeLocal(value: string | null | undefined): string {
    if (!value) {
      return "";
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value.length >= 16 ? value.slice(0, 19) : value;
    }

    const pad = (part: number) => String(part).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
      date.getHours(),
    )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  private fromDateTimeLocal(value: string | null | undefined): string {
    return value?.trim() ?? "";
  }
}
