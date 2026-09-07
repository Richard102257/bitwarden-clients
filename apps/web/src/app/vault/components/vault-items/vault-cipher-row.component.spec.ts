import { OverlayContainer } from "@angular/cdk/overlay";
import { CommonModule } from "@angular/common";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { RouterModule } from "@angular/router";
import { mock } from "jest-mock-extended";
import { BehaviorSubject, of } from "rxjs";

import { PremiumBadgeComponent } from "@bitwarden/angular/billing/components/premium-badge";
import { JslibModule } from "@bitwarden/angular/jslib.module";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { DomainSettingsService } from "@bitwarden/common/autofill/services/domain-settings.service";
import { BillingAccountProfileStateService } from "@bitwarden/common/billing/abstractions";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { EnvironmentService } from "@bitwarden/common/platform/abstractions/environment.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { PlatformUtilsService } from "@bitwarden/common/platform/abstractions/platform-utils.service";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { PremiumUpgradePromptService } from "@bitwarden/common/vault/abstractions/premium-upgrade-prompt.service";
import { CipherType } from "@bitwarden/common/vault/enums";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { LoginView } from "@bitwarden/common/vault/models/view/login.view";
import { CipherViewLike } from "@bitwarden/common/vault/utils/cipher-view-like-utils";
import { IconButtonModule, MenuModule } from "@bitwarden/components";
import {
  CopyCipherFieldDirective,
  CopyCipherFieldService,
  OrganizationNameBadgeComponent,
  VaultCopyButtonsService,
} from "@bitwarden/vault";

import { VaultCipherRowComponent } from "./vault-cipher-row.component";

// eslint-disable-next-line no-console
const originalError = console.error;

// eslint-disable-next-line no-console
console.error = (...args) => {
  if (
    typeof args[0] === "object" &&
    (args[0] as Error).message.includes("Could not parse CSS stylesheet")
  ) {
    // Opening the overlay container in tests causes stylesheets to be parsed,
    // which can lead to JSDOM unable to parse CSS errors. These can be ignored safely.
    return;
  }
  originalError(...args);
};

describe("VaultCipherRowComponent", () => {
  let component: VaultCipherRowComponent<CipherViewLike>;
  let fixture: ComponentFixture<VaultCipherRowComponent<CipherViewLike>>;
  let overlayContainer: OverlayContainer;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [VaultCipherRowComponent],
      imports: [
        CommonModule,
        RouterModule.forRoot([]),
        MenuModule,
        IconButtonModule,
        JslibModule,
        CopyCipherFieldDirective,
        OrganizationNameBadgeComponent,
        PremiumBadgeComponent,
      ],
      providers: [
        { provide: I18nService, useValue: { t: (key: string) => key } },
        {
          provide: EnvironmentService,
          useValue: { environment$: new BehaviorSubject({}).asObservable() },
        },
        {
          provide: DomainSettingsService,
          useValue: { showFavicons$: new BehaviorSubject(false).asObservable() },
        },
        { provide: CopyCipherFieldService, useValue: mock<CopyCipherFieldService>() },
        { provide: AccountService, useValue: mock<AccountService>() },
        { provide: CipherService, useValue: mock<CipherService>() },
        { provide: PremiumUpgradePromptService, useValue: mock<PremiumUpgradePromptService>() },
        {
          provide: ConfigService,
          useValue: { getFeatureFlag$: jest.fn().mockReturnValue(of(false)) },
        },
        {
          provide: BillingAccountProfileStateService,
          useValue: mock<BillingAccountProfileStateService>(),
        },
        {
          provide: PlatformUtilsService,
          useValue: mock<PlatformUtilsService>(),
        },
        {
          provide: VaultCopyButtonsService,
          useValue: { showQuickCopyActions$: new BehaviorSubject(false).asObservable() },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(VaultCipherRowComponent);
    component = fixture.componentInstance;
    overlayContainer = TestBed.inject(OverlayContainer);
  });

  afterEach(() => {
    overlayContainer?.ngOnDestroy();
  });

  afterAll(() => {
    // eslint-disable-next-line no-console
    console.error = originalError;
  });

  describe("copy password visibility", () => {
    let loginCipher: CipherView;

    beforeEach(() => {
      loginCipher = new CipherView();
      loginCipher.id = "cipher-1";
      loginCipher.name = "Test Login";
      loginCipher.type = CipherType.Login;
      loginCipher.login = new LoginView();
      loginCipher.login.password = "test-password";
      loginCipher.organizationId = undefined;
      loginCipher.deletedDate = null;
      loginCipher.archivedDate = null;

      component.cipher = loginCipher;
      component.disabled = false;
    });

    const openMenuAndGetContent = (): string => {
      fixture.detectChanges();

      const menuTrigger = fixture.nativeElement.querySelector(
        'button[biticonbutton="bwi-ellipsis-v"]',
      ) as HTMLButtonElement;
      expect(menuTrigger).toBeTruthy();

      menuTrigger.click();
      fixture.detectChanges();

      return overlayContainer.getContainerElement().innerHTML;
    };

    it("renders copy password button in menu when viewPassword is true", () => {
      component.cipher.viewPassword = true;

      const overlayContent = openMenuAndGetContent();

      expect(overlayContent).toContain('appcopyfield="password"');
      expect(overlayContent).toContain("copyPassword");
    });

    it("does not render copy password button in menu when viewPassword is false", () => {
      component.cipher.viewPassword = false;

      const overlayContent = openMenuAndGetContent();

      expect(overlayContent).not.toContain('appcopyfield="password"');
    });

    it("does not render copy password button in menu when viewPassword is undefined", () => {
      component.cipher.viewPassword = undefined;

      const overlayContent = openMenuAndGetContent();

      expect(overlayContent).not.toContain('appcopyfield="password"');
    });
  });

  describe("compact account asset summaries", () => {
    it("renders IP, ChatGPT, and Claude as compact summaries", () => {
      const assetCipher = new CipherView();
      assetCipher.id = "asset-cipher-1";
      assetCipher.name = "Asset Login";
      assetCipher.type = CipherType.Login;
      assetCipher.login = new LoginView();
      assetCipher.organizationId = undefined;
      assetCipher.deletedDate = null;
      assetCipher.archivedDate = null;
      assetCipher.fields = [
        {
          name: "ip",
          type: 0,
          value: JSON.stringify({
            address: "203.0.113.10",
            status: "normal",
            purchasedAt: "2026-08-30",
            expiresAt: "2099-08-30",
          }),
        },
        {
          name: "gpt",
          type: 0,
          value: JSON.stringify({
            status: "active",
            registeredAt: "2026-08-30",
            expiresAt: "2099-08-30",
          }),
        },
      ] as any;

      component.cipher = assetCipher;
      component.disabled = false;
      component.organizations = [];
      component.collections = [];

      fixture.detectChanges();

      expect(fixture.nativeElement.querySelectorAll(".jin-vault-asset-compact-ip")).toHaveLength(1);
      expect(fixture.nativeElement.querySelectorAll(".jin-vault-asset-compact-gpt")).toHaveLength(
        1,
      );
      expect(
        fixture.nativeElement.querySelectorAll(".jin-vault-asset-compact-claude"),
      ).toHaveLength(1);

      expect(
        fixture.nativeElement.querySelector(
          ".jin-vault-asset-compact-ip .jin-vault-asset-compact-status",
        ).classList,
      ).toContain("jin-vault-status--success");
      expect(
        fixture.nativeElement.querySelector(
          ".jin-vault-asset-compact-gpt .jin-vault-asset-compact-status",
        ).classList,
      ).toContain("jin-vault-status--success");
      expect(
        fixture.nativeElement.querySelector(
          ".jin-vault-asset-compact-claude .jin-vault-asset-compact-status",
        ).classList,
      ).toContain("jin-vault-status--neutral");

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain("203.0.113.10");
      expect(text).toContain("accountStatusActive");
      expect(text).toContain("accountStatusUnregistered");
      expect(text).toContain("assetNotConfigured");
      expect(text).toContain("Claude");
      expect(text).not.toContain("—");
    });

    it("does not render legacy custom-field values in the name column", () => {
      const cipher = new CipherView();
      cipher.id = "legacy-fields-cipher";
      cipher.name = "Legacy account";
      cipher.type = CipherType.Login;
      cipher.login = new LoginView();
      cipher.fields = [
        { name: "国家", type: 0, value: "Canada" },
        { name: "账户年份", type: 0, value: "2024" },
        { name: "备注", type: 0, value: "需要保留的旧字段" },
      ] as any;

      component.cipher = cipher;
      component.disabled = false;
      component.organizations = [];
      component.collections = [];

      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector(".jin-vault-custom-fields")).toBeNull();
      const nameCell = fixture.nativeElement.querySelectorAll("td")[3] as HTMLElement;
      expect(nameCell.textContent).not.toContain("国家:");
      expect(nameCell.textContent).not.toContain("Canada");
      expect(nameCell.textContent).not.toContain("账户年份:");
      expect(nameCell.textContent).not.toContain("2024");
      expect(nameCell.textContent).not.toContain("需要保留的旧字段");
      expect(fixture.nativeElement.querySelector("td.tw-truncate")).toBeNull();
    });

    it("renders the email status before the login email", () => {
      const cipher = new CipherView();
      cipher.id = "email-status-cipher";
      cipher.name = "Email account";
      cipher.type = CipherType.Login;
      cipher.login = new LoginView();
      cipher.login.username = "owner@example.test";
      cipher.fields = [
        {
          name: "email_asset",
          type: 0,
          value: JSON.stringify({ status: "banned" }),
        },
      ] as any;

      component.cipher = cipher;
      component.disabled = false;
      component.organizations = [];
      component.collections = [];

      fixture.detectChanges();

      const usernameRow = fixture.nativeElement.querySelector(
        '[data-testid="jin-vault-email-status"]',
      ) as HTMLElement;
      expect(usernameRow).toBeTruthy();
      expect(usernameRow.textContent).toContain("emailStatusBanned");
      expect(usernameRow.parentElement?.textContent).toContain("owner@example.test");
    });
  });

  describe("hasBankAccountOptions", () => {
    let bankAccountCipher: CipherView;

    beforeEach(() => {
      bankAccountCipher = new CipherView();
      bankAccountCipher.id = "cipher-1";
      bankAccountCipher.name = "Test Bank Account";
      bankAccountCipher.type = CipherType.BankAccount;
      bankAccountCipher.deletedDate = null;

      component.cipher = bankAccountCipher;
      component.disabled = false;
    });

    it("returns true when accountNumber is populated", () => {
      bankAccountCipher.bankAccount.accountNumber = "123456789";
      expect(component["hasBankAccountOptions"]).toBe(true);
    });

    it("returns true when routingNumber is populated", () => {
      bankAccountCipher.bankAccount.routingNumber = "987654321";
      expect(component["hasBankAccountOptions"]).toBe(true);
    });

    it("returns true when pin is populated", () => {
      bankAccountCipher.bankAccount.pin = "1234";
      expect(component["hasBankAccountOptions"]).toBe(true);
    });

    it("returns true when iban is populated", () => {
      bankAccountCipher.bankAccount.iban = "GB29NWBK60161331926819";
      expect(component["hasBankAccountOptions"]).toBe(true);
    });

    it("returns false when no bank account fields are populated", () => {
      expect(component["hasBankAccountOptions"]).toBe(false);
    });

    it("returns false when cipher is not a bank account type", () => {
      bankAccountCipher.type = CipherType.Login;
      expect(component["hasBankAccountOptions"]).toBe(false);
    });

    it("returns false when cipher is deleted", () => {
      bankAccountCipher.bankAccount.accountNumber = "123456789";
      bankAccountCipher.deletedDate = new Date();
      expect(component["hasBankAccountOptions"]).toBe(false);
    });
  });

  describe("showAssignToCollections", () => {
    let archivedCipher: CipherView;

    beforeEach(() => {
      archivedCipher = new CipherView();
      archivedCipher.id = "cipher-1";
      archivedCipher.name = "Test Cipher";
      archivedCipher.type = CipherType.Login;
      archivedCipher.organizationId = "org-1";
      archivedCipher.deletedDate = null;
      archivedCipher.archivedDate = new Date();

      component.cipher = archivedCipher;
      component.organizations = [{ id: "org-1" } as any];
      component.canAssignCollections = true;
      component.disabled = false;
    });

    it("returns true when cipher is archived and conditions are met", () => {
      expect(component["showAssignToCollections"]).toBe(true);
    });

    it("returns false when cipher is deleted", () => {
      archivedCipher.deletedDate = new Date();

      expect(component["showAssignToCollections"]).toBe(false);
    });

    it("returns false when user cannot assign collections", () => {
      component.canAssignCollections = false;

      expect(component["showAssignToCollections"]).toBe(false);
    });

    it("returns false when there are no organizations", () => {
      component.organizations = [];

      expect(component["showAssignToCollections"]).toBeFalsy();
    });
  });
});
