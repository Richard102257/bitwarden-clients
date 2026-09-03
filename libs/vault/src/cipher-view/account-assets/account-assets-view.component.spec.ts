import { ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { FieldView } from "@bitwarden/common/vault/models/view/field.view";

import { AccountAssetsViewComponent } from "./account-assets-view.component";

describe("AccountAssetsViewComponent", () => {
  let fixture: ComponentFixture<AccountAssetsViewComponent>;
  let component: AccountAssetsViewComponent;

  const field = (name: string, value: unknown) =>
    Object.assign(new FieldView(), {
      name,
      value: typeof value === "string" ? value : JSON.stringify(value),
    });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        {
          provide: I18nService,
          useValue: {
            translationLocale: "zh-CN",
            t: (key: string) => key,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AccountAssetsViewComponent);
    component = fixture.componentInstance;
  });

  it("shows the default unregistered state when GPT and Claude data is absent", () => {
    fixture.componentRef.setInput("cipher", { fields: [] } as unknown as CipherView);
    fixture.detectChanges();

    const statuses = fixture.debugElement.queryAll(
      By.css("[data-testid='gpt-view-status'], [data-testid='claude-view-status']"),
    );

    expect(statuses.map((status) => status.nativeElement.textContent.trim())).toEqual([
      "accountStatusUnregistered",
      "accountStatusUnregistered",
    ]);
  });

  it("parses and renders every structured account-asset group", () => {
    const cipher = {
      fields: [
        field("gpt", {
          status: 3,
          registeredAt: "2026-08-01T09:30",
          plan: "plus",
          billingType: "monthly",
          cardholderName: "Li Hui",
          cardNumber: "4111111111111111",
          cardExpiry: "08/29",
          cardCvv: "123",
          expiresAt: "2026-09-01T09:30",
        }),
        field("claude", { status: 1, registeredAt: "2026-08-02T10:30" }),
        field("ip", {
          address: "203.0.113.10",
          supplier: "Example ISP",
          username: "ip-user",
          password: "ip-password",
          country: "CN",
          status: "normal",
          purchasedAt: "2026-08-01T08:00",
          expiresAt: "2026-10-01T08:00",
        }),
        field("email_asset", { year: "2026", country: "CN", status: "normal" }),
        field("secondary_email_info", "backup@example.com"),
        field("info", "Profile details"),
      ],
    } as unknown as CipherView;

    fixture.componentRef.setInput("cipher", cipher);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain("accountStatusActive");
    expect(text).toContain("gptPlanPlus");
    expect(text).toContain("4111 1111 1111 1111");
    expect(text).toContain("123");
    expect(text).toContain("203.0.113.10");
    expect(text).toContain("Example ISP");
    expect(text).toContain("ip-user");
    expect(text).toContain("ip-password");
    expect(text).toContain("emailCountryChina");
    expect(text).toContain("backup@example.com");
    expect(text).toContain("Profile details");
  });

  it("keeps legacy plain-text fields out of the structured account-asset view", () => {
    fixture.componentRef.setInput("cipher", {
      fields: [field("ip", "legacy 198.51.100.4")],
    } as unknown as CipherView);
    fixture.detectChanges();

    expect(component.accountAssets().ip.address).toBe("");
    expect(fixture.nativeElement.textContent).not.toContain("legacy 198.51.100.4");
  });
});
