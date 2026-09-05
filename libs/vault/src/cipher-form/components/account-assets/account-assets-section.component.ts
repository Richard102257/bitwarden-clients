// FIXME: Update this file to be type safe and remove this and next line
// @ts-strict-ignore
import { CommonModule } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { BrnButtonImports } from "@spartan-ng/brain/button";
import { BrnFieldImports } from "@spartan-ng/brain/field";
import { BrnInputImports } from "@spartan-ng/brain/input";
import { BrnLabelImports } from "@spartan-ng/brain/label";
import { BrnTextareaImports } from "@spartan-ng/brain/textarea";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { CipherType, FieldType } from "@bitwarden/common/vault/enums";
import { FieldView } from "@bitwarden/common/vault/models/view/field.view";
import { FormFieldModule, IconModule, SelectModule, TypographyModule } from "@bitwarden/components";
import { PasswordGenerationServiceAbstraction } from "@bitwarden/generator-legacy";
import { I18nPipe } from "@bitwarden/ui-common";

import { CipherFormContainer } from "../../cipher-form-container";

import {
  AccountAssetDateTimePickerComponent,
  normalizeAccountAssetDateTime,
} from "./account-asset-date-time-picker.component";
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
    FormFieldModule,
    IconModule,
    SelectModule,
    TypographyModule,
    I18nPipe,
    BrnButtonImports,
    BrnFieldImports,
    BrnInputImports,
    BrnLabelImports,
    BrnTextareaImports,
    AccountAssetDateTimePickerComponent,
  ],
})
export class AccountAssetsSectionComponent implements OnInit {
  readonly accountAssetsForm = this.formBuilder.group({
    gpt: this.createServiceForm(),
    claude: this.createServiceForm(),
    ip: this.formBuilder.group({
      address: [""],
      port: [""],
      supplier: [""],
      username: [""],
      password: [""],
      country: [""],
      status: ["normal" as AccountAssetIpStatus],
      purchasedAt: [""],
      validityDays: [""],
      expiresAt: [""],
    }),
    email: this.formBuilder.group({
      year: [""],
      country: [""],
      purchaseChannel: [""],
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
    { value: "abnormal", label: "emailStatusAbnormal" },
  ];

  /** The last password returned by the inline auxiliary-email generator. */
  readonly generatedSecondaryEmailPassword = signal("");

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
    private readonly passwordGenerationService: PasswordGenerationServiceAbstraction,
  ) {
    this.cipherFormContainer.registerChildForm("accountAssets", this.accountAssetsForm);

    for (const serviceName of SERVICE_NAMES) {
      this.setupNumericFilter(this.serviceForm(serviceName).controls.cardNumber, 19);
      this.setupNumericFilter(this.serviceForm(serviceName).controls.cardCvv, 3);
    }
    this.setupNumericFilter(this.accountAssetsForm.controls.ip.controls.validityDays, 6);
    this.setupNumericFilter(this.accountAssetsForm.controls.ip.controls.port, 5);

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
    this.generatedSecondaryEmailPassword.set("");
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

  async generateSecondaryEmailPassword() {
    const [options] = await this.passwordGenerationService.getOptions();
    const password = await this.passwordGenerationService.generatePassword(options);
    if (password) {
      this.generatedSecondaryEmailPassword.set(password);
    }
  }

  /**
   * Accept the common proxy-style shorthand `ip:port:username:password` when
   * it is pasted into the IP address field. Extra colons are kept in the
   * password segment so passwords containing a colon are not truncated.
   */
  onIpAddressPaste(event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData("text")?.trim() ?? "";
    if (!pasted.includes(":")) {
      return;
    }

    event.preventDefault();

    const [address = "", port = "", username = "", ...passwordParts] = pasted.split(":");
    this.accountAssetsForm.controls.ip.patchValue({
      address: address.trim(),
      port: this.normalizeNumericValue(port, 5),
      username: username.trim(),
      password: passwordParts.join(":").trim(),
    });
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
      rechargeChannel: [""],
      cardholderName: [""],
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
          rechargeChannel: service.rechargeChannel ?? "",
          cardholderName: service.cardholderName ?? "",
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
        port: this.normalizeNumericValue(ip.port, 5),
        supplier: ip.supplier ?? "",
        username: ip.username ?? "",
        password: ip.password ?? "",
        // Convert legacy ISO country codes to a localized country name while loading. The
        // resulting text is persisted by buildFields() after the user saves the item.
        country: this.countryNameFromCode(ip.country),
        status: normalizeAccountAssetIpStatus(ip.status),
        purchasedAt: this.toDateTimeLocal(ip.purchasedAt),
        validityDays: this.normalizeNumericValue(ip.validityDays),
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
        // Convert legacy ISO country codes to the localized country name while loading. The
        // resulting text is then persisted by buildFields(), so existing records migrate the
        // next time they are opened or saved.
        country: this.countryNameFromCode(email.country),
        purchaseChannel: email.purchaseChannel ?? "",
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
    // Card details are optional. Keep the account-level payment fields required for an
    // activated account, while allowing the card number, expiry, CVV, and cardholder name
    // to be left blank. Non-empty card values still receive their format validation below.
    const requiredFields = ["plan", "billingType", "expiresAt"];

    for (const fieldName of requiredFields) {
      const control = service.controls[fieldName];
      control.setValidators(isActive ? [Validators.required] : []);
      control.updateValueAndValidity({ emitEvent: false });
    }

    // Keep validating a card field when it is provided, but do not require it.
    const optionalCardValidators: Record<string, [RegExp, string]> = {
      cardNumber: [/^\d{12,19}$/, "cardNumberFormatError"],
      cardExpiry: [/^(0[1-9]|1[0-2])\/\d{2}$/, "cardExpiryFormatError"],
      cardCvv: [/^\d{3}$/, "cardCvvFormatError"],
    };

    for (const [fieldName, [pattern, messageKey]] of Object.entries(optionalCardValidators)) {
      const control = service.controls[fieldName];
      control.setValidators([this.formatValidator(pattern, messageKey)]);
      control.updateValueAndValidity({ emitEvent: false });
    }

    // cardholderName intentionally has no validators and remains optional.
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
      const original = value == null ? "" : String(value);
      const filtered = this.normalizeNumericValue(original, maxLength);
      if (filtered !== original) {
        control.setValue(filtered, { emitEvent: false });
      }
    });
  }

  private normalizeNumericValue(value: unknown, maxLength = 6): string {
    return String(value ?? "")
      .replace(/\D/g, "")
      .slice(0, maxLength);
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
        service.rechargeChannel,
        service.cardholderName,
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
        rechargeChannel: service.rechargeChannel,
        cardholderName: service.cardholderName,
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
    const ipPort = this.normalizeNumericValue(ip.port, 5);
    const ipSupplier = ip.supplier?.trim() ?? "";
    const ipUsername = ip.username?.trim() ?? "";
    const ipPassword = ip.password ?? "";
    const ipCountry = ip.country?.trim() ?? "";
    const ipPurchasedAt = this.fromDateTimeLocal(ip.purchasedAt);
    const ipValidityDays = this.normalizeNumericValue(ip.validityDays);
    const ipExpiresAt = this.fromDateTimeLocal(ip.expiresAt);
    const ipStatus = normalizeAccountAssetIpStatus(ip.status);
    // Do not create an IP asset field merely because the status control defaults to “normal”.
    // This keeps ordinary login items free of empty account-asset columns.
    if (
      ipAddress ||
      ipPort ||
      ipSupplier ||
      ipUsername ||
      ipPassword ||
      ipCountry ||
      ipPurchasedAt ||
      ipValidityDays ||
      ipExpiresAt ||
      ipStatus !== "normal"
    ) {
      addJsonField("ip", {
        address: ipAddress,
        port: ipPort,
        supplier: ipSupplier,
        username: ipUsername,
        password: ipPassword,
        country: ipCountry,
        status: ipStatus,
        purchasedAt: ipPurchasedAt,
        validityDays: ipValidityDays,
        expiresAt: ipExpiresAt,
      });
    }

    const email = raw.email as AccountAssetEmailData;
    const emailYear = email.year?.trim() ?? "";
    const emailCountry = email.country?.trim() ?? "";
    const emailPurchaseChannel = email.purchaseChannel?.trim() ?? "";
    const emailStatus = normalizeAccountAssetEmailStatus(email.status);
    // Avoid creating an empty encrypted field solely because the status defaults to “normal”.
    if (emailYear || emailCountry || emailPurchaseChannel || emailStatus !== "normal") {
      addJsonField("email_asset", {
        year: emailYear,
        country: emailCountry,
        purchaseChannel: emailPurchaseChannel,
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

  private countryNameFromCode(value: unknown): string {
    const country = String(value ?? "").trim();
    if (!country) {
      return "";
    }

    const option = this.emailCountryOptions.find(
      ({ value: code }) => code.toLowerCase() === country.toLowerCase(),
    );
    return option ? this.i18nService.t(option.label) : country;
  }

  private toDateTimeLocal(value: string | null | undefined): string {
    const normalized = normalizeAccountAssetDateTime(value);
    return normalized ?? value?.trim() ?? "";
  }

  private fromDateTimeLocal(value: string | null | undefined): string {
    return value?.trim() ?? "";
  }
}
