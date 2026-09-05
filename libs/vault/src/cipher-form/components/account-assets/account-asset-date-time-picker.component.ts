import { ChangeDetectionStrategy, Component, forwardRef, input, signal } from "@angular/core";
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from "@angular/forms";
import { BrnFieldImports } from "@spartan-ng/brain/field";
import { BrnInputImports } from "@spartan-ng/brain/input";
import { BrnLabelImports } from "@spartan-ng/brain/label";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { I18nPipe } from "@bitwarden/ui-common";

@Component({
  selector: "vault-account-asset-date-time-picker",
  templateUrl: "./account-asset-date-time-picker.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BrnFieldImports, BrnInputImports, BrnLabelImports, I18nPipe],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => AccountAssetDateTimePickerComponent),
      multi: true,
    },
    {
      provide: NG_VALIDATORS,
      useExisting: forwardRef(() => AccountAssetDateTimePickerComponent),
      multi: true,
    },
  ],
  host: { class: "tw-block tw-min-w-0" },
})
export class AccountAssetDateTimePickerComponent implements ControlValueAccessor, Validator {
  readonly labelKey = input.required<string>();
  readonly testId = input.required<string>();

  protected readonly value = signal("");
  protected readonly disabled = signal(false);

  // Replaced by Angular when this component is connected to a form control.
  // eslint-disable-next-line @bitwarden/components/enforce-readonly-angular-properties
  private onChange: (value: string) => void = () => {};
  // eslint-disable-next-line @bitwarden/components/enforce-readonly-angular-properties
  private onTouched: () => void = () => {};

  constructor(private readonly i18nService: I18nService) {}

  writeValue(value: string | null | undefined): void {
    const raw = value?.trim() ?? "";
    this.value.set(normalizeAccountAssetDateTime(raw) ?? raw);
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected updateValue(event: Event): void {
    const value = (event.target as HTMLInputElement).value.slice(0, 64);
    this.value.set(value);
    this.onChange(value);
  }

  protected normalizeValue(): void {
    const normalized = normalizeAccountAssetDateTime(this.value());
    if (normalized === null) {
      return;
    }

    this.value.set(normalized);
    this.onChange(normalized);
  }

  protected markTouched(): void {
    this.normalizeValue();
    this.onTouched();
  }

  validate(control: AbstractControl): ValidationErrors | null {
    const value = String(control.value ?? "").trim();
    if (!value || normalizeAccountAssetDateTime(value) !== null) {
      return null;
    }

    return { message: this.i18nService.t("dateTimeFormatError") };
  }
}

/**
 * Normalize common copied date/time formats to the format used by account-asset JSON fields.
 *
 * The returned value is local time at minute precision (`YYYY-MM-DDTHH:mm`). A null return
 * means the input was non-empty but could not be parsed as a real calendar date.
 */
export function normalizeAccountAssetDateTime(value: string | null | undefined): string | null {
  const input = value?.trim() ?? "";
  if (!input) {
    return "";
  }

  // Date strings with an explicit timezone are best handled by the platform parser, then
  // rendered in the user's local timezone. The timezone-free forms below are parsed manually
  // to avoid UTC interpretation of a plain `YYYY-MM-DD` value.
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(input)) {
    const parsed = new Date(input);
    return Number.isNaN(parsed.getTime()) ? null : formatLocalDateTime(parsed);
  }

  // Make Chinese date/time separators compatible with the numeric parser below.
  const normalizedSeparators = input
    .replace(/年/g, "-")
    .replace(/月/g, "-")
    .replace(/日/g, " ")
    .replace(/[时点]/g, ":")
    .replace(/[分秒]/g, "")
    .replace(/：/g, ":")
    .trim();

  const ymd = normalizedSeparators.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.\d+)?)?)?$/,
  );
  if (ymd) {
    return formatParts(
      Number(ymd[1]),
      Number(ymd[2]),
      Number(ymd[3]),
      Number(ymd[4] ?? 0),
      Number(ymd[5] ?? 0),
      Number(ymd[6] ?? 0),
    );
  }

  // Also accept the common US-style `MM/DD/YYYY HH:mm` form when copied from another system.
  const mdy = normalizedSeparators.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.\d+)?)?)?$/,
  );
  if (mdy) {
    return formatParts(
      Number(mdy[3]),
      Number(mdy[1]),
      Number(mdy[2]),
      Number(mdy[4] ?? 0),
      Number(mdy[5] ?? 0),
      Number(mdy[6] ?? 0),
    );
  }

  // Keep support for other unambiguous formats understood by the browser (for example,
  // `Sep 1, 2026 14:30`), while still rejecting invalid values.
  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? null : formatLocalDateTime(parsed);
}

function formatParts(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): string | null {
  const date = new Date(year, month - 1, day, hour, minute, second, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute ||
    date.getSeconds() !== second
  ) {
    return null;
  }

  return formatLocalDateTime(date);
}

function formatLocalDateTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}
