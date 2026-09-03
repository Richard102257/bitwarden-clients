import { ComponentFixture, TestBed } from "@angular/core/testing";
import { NG_VALUE_ACCESSOR } from "@angular/forms";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";

import {
  AccountAssetDateTimePickerComponent,
  normalizeAccountAssetDateTime,
} from "./account-asset-date-time-picker.component";

describe("AccountAssetDateTimePickerComponent", () => {
  let component: AccountAssetDateTimePickerComponent;
  let fixture: ComponentFixture<AccountAssetDateTimePickerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccountAssetDateTimePickerComponent],
      providers: [
        {
          provide: I18nService,
          useValue: { t: (key: string) => key },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AccountAssetDateTimePickerComponent);
    fixture.componentRef.setInput("labelKey", "accountRegisteredAt");
    fixture.componentRef.setInput("testId", "test-date-time");
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("registers as a form value accessor", () => {
    expect(fixture.debugElement.injector.get(NG_VALUE_ACCESSOR)).toContain(component);
  });

  it("uses one manually editable text input for date and time", () => {
    expect(input().type).toBe("text");
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('input[type="text"]'),
    ).toHaveLength(1);
  });

  it("loads existing values without seconds", () => {
    component.writeValue("2026-08-31T17:45:59");
    fixture.detectChanges();

    expect(input().value).toBe("2026-08-31T17:45");
  });

  it("emits date and time together at minute precision", () => {
    const onChange = jest.fn();
    component.registerOnChange(onChange);

    input().value = "2026/9/1 9:30";
    input().dispatchEvent(new Event("input"));
    fixture.detectChanges();

    expect(onChange).toHaveBeenLastCalledWith("2026/9/1 9:30");

    input().dispatchEvent(new Event("blur"));
    fixture.detectChanges();

    expect(input().value).toBe("2026-09-01T09:30");
    expect(onChange).toHaveBeenLastCalledWith("2026-09-01T09:30");
  });

  it.each([
    ["2026-09-01 14:30:59", "2026-09-01T14:30"],
    ["2026年9月1日 14时30分", "2026-09-01T14:30"],
    ["09/01/2026 14:30", "2026-09-01T14:30"],
    ["2026-09-01", "2026-09-01T00:00"],
  ])("normalizes copied date format %s", (value, expected) => {
    expect(normalizeAccountAssetDateTime(value)).toBe(expected);
  });

  it("normalizes an explicit timezone without changing the represented instant", () => {
    const value = "2026-09-01T14:30:00+08:00";
    const normalized = normalizeAccountAssetDateTime(value);

    expect(normalized).toMatch(/^2026-09-01T\d{2}:\d{2}$/);
    expect(new Date(`${normalized}:00`).getTime()).toBe(new Date(value).getTime());
  });

  it("rejects invalid calendar values", () => {
    expect(normalizeAccountAssetDateTime("2026-02-30 14:30")).toBeNull();
    expect(component.validate({ value: "not-a-date" } as any)).toEqual({
      message: "dateTimeFormatError",
    });
  });

  it("marks the control as touched on blur", () => {
    const onTouched = jest.fn();
    component.registerOnTouched(onTouched);

    input().dispatchEvent(new Event("blur"));

    expect(onTouched).toHaveBeenCalledTimes(1);
  });

  function input(): HTMLInputElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="test-date-time"]',
    )!;
  }
});
