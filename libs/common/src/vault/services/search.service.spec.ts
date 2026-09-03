import { BehaviorSubject } from "rxjs";

import { I18nService } from "../../platform/abstractions/i18n.service";
import { LogService } from "../../platform/abstractions/log.service";
import { UserId } from "../../types/guid";
import { CipherType, FieldType } from "../enums";
import { CipherView } from "../models/view/cipher.view";
import { FieldView } from "../models/view/field.view";
import { LoginUriView } from "../models/view/login-uri.view";
import { LoginView } from "../models/view/login.view";

import { formatSearchQuery, SearchService } from "./search.service";

function createCipherView(id: string, name: string): CipherView {
  const cipher = new CipherView();
  cipher.id = id;
  cipher.name = name;
  return cipher;
}

function createLoginCipherView(id: string, name: string, uris: string[]): CipherView {
  const cipher = createCipherView(id, name);
  cipher.type = CipherType.Login;
  cipher.login = new LoginView();
  cipher.login.uris = uris.map((uri) => {
    const uriView = new LoginUriView();
    uriView.uri = uri;
    return uriView;
  });
  return cipher;
}

describe("SearchService", () => {
  let service: SearchService;

  const userId = "user-id" as UserId;
  const mockLogService = {
    error: jest.fn(),
    info: jest.fn(),
    measure: jest.fn(),
  };
  const mockLocale$ = new BehaviorSubject<string>("en");
  const mockI18nService = {
    locale$: mockLocale$.asObservable(),
    t: jest.fn(
      (key: string) =>
        (
          ({
            accountStatusUnregistered: "未注册",
            accountStatusRegistered: "已注册",
            accountStatusBanned: "封号",
            accountStatusActive: "已开通",
            accountStatusPreActivationBanned: "开通前封号",
            ipStatusNormal: "正常",
            ipStatusExpired: "已过期",
            ipStatusVoid: "作废",
            ipStatusBanned: "被封",
            emailStatusNormal: "正常",
            emailStatusBanned: "封号",
            gptPlanPlus: "Plus",
            accountBillingMonthly: "月付",
            emailCountryChina: "中国",
            accountAssetExpired: "已过期",
            accountAssetExpiringSoon: "即将过期",
          }) as Record<string, string>
        )[key] ?? key,
    ),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockLocale$.next("en");
    service = new SearchService(
      mockLogService as unknown as LogService,
      mockI18nService as unknown as I18nService,
    );
  });

  describe("isSearchable", () => {
    it("returns false if the query is empty", async () => {
      const result = await service.isSearchable("");
      expect(result).toBe(false);
    });

    it("returns false if the query is null", async () => {
      const result = await service.isSearchable(null as any);
      expect(result).toBe(false);
    });

    it("returns true if the query is longer than searchableMinLength", async () => {
      service["searchableMinLength"] = 3;
      const result = await service.isSearchable("test");
      expect(result).toBe(true);
    });

    it("returns false if the query is shorter than searchableMinLength", async () => {
      service["searchableMinLength"] = 5;
      const result = await service.isSearchable("test");
      expect(result).toBe(false);
    });

    it("returns true if a single-character query contains a CJK character", async () => {
      const result = await service.isSearchable("密");

      expect(result).toBe(true);
    });

    it("returns false if a single-character query does not contain a CJK character", async () => {
      const result = await service.isSearchable("p");

      expect(result).toBe(false);
    });
  });

  describe("searchCiphers", () => {
    it("uses basic search for regular queries", async () => {
      const basicSearchSpy = jest.spyOn(service, "searchCiphersBasic");
      const ciphers = [createCipherView("cipher-1", "Personal Login")];

      const result = await service.searchCiphers(userId, null, "personal", ciphers);

      expect(basicSearchSpy).toHaveBeenCalled();
      expect(result).toHaveLength(1);
    });

    it("returns original ciphers for non-searchable queries", async () => {
      const ciphers = [createCipherView("cipher-1", "Personal Login")];

      const result = await service.searchCiphers(userId, null, "", ciphers);

      expect(result).toEqual(ciphers);
    });

    it("finds ciphers with single-character CJK queries", async () => {
      const ciphers = [createCipherView("cipher-1", "密碼"), createCipherView("cipher-2", "Login")];

      const result = await service.searchCiphers(userId, null, "密", ciphers);

      expect(result).toEqual([ciphers[0]]);
    });

    it("matches ciphers by notes", async () => {
      const cipherWithNotes = createCipherView("cipher-1", "My Login");
      cipherWithNotes.notes = "recovery code: abc123";
      const cipherWithoutNotes = createCipherView("cipher-2", "Other Login");

      const result = await service.searchCiphers(userId, null, "recovery", [
        cipherWithNotes,
        cipherWithoutNotes,
      ]);

      expect(result).toEqual([cipherWithNotes]);
    });

    it("matches custom field names and text values", async () => {
      const cipherWithIp = createCipherView("cipher-1", "Server account");
      cipherWithIp.fields = [
        Object.assign(new FieldView(), { name: "ip_address", value: "192.168.0.47" }),
      ];
      const cipherWithoutIp = createCipherView("cipher-2", "Other account");

      expect(
        await service.searchCiphers(userId, null, "192.168.0.47", [cipherWithIp, cipherWithoutIp]),
      ).toEqual([cipherWithIp]);
      expect(
        await service.searchCiphers(userId, null, "ip_address", [cipherWithIp, cipherWithoutIp]),
      ).toEqual([cipherWithIp]);
    });

    it("supports field-scoped queries", async () => {
      const cipher = createCipherView("cipher-1", "Server account");
      cipher.type = CipherType.Login;
      cipher.login = new LoginView();
      cipher.login.username = "alice@example.com";
      cipher.login.password = "Password-2026";
      cipher.login.totp = "JBSWY3DPEHPK3PXP";
      cipher.login.uris = [
        Object.assign(new LoginUriView(), { uri: "https://server.example.com/admin" }),
      ];
      cipher.notes = "production credentials";
      cipher.fields = [
        Object.assign(new FieldView(), { name: "ip_address", value: "192.168.0.47" }),
      ];

      expect(await service.searchCiphers(userId, null, "username:alice", [cipher])).toEqual([
        cipher,
      ]);
      expect(await service.searchCiphers(userId, null, "password:password-2026", [cipher])).toEqual(
        [cipher],
      );
      expect(await service.searchCiphers(userId, null, "totp:jbswy3", [cipher])).toEqual([cipher]);
      expect(await service.searchCiphers(userId, null, "url:server.example", [cipher])).toEqual([
        cipher,
      ]);
      expect(await service.searchCiphers(userId, null, "notes:production", [cipher])).toEqual([
        cipher,
      ]);
      expect(
        await service.searchCiphers(userId, null, "custom:ip_address=192.168.0.47", [cipher]),
      ).toEqual([cipher]);
      expect(
        await service.searchCiphers(userId, null, "custom:missing=192.168.0.47", [cipher]),
      ).toEqual([]);
    });

    it("searches the complete editable URI", async () => {
      const cipher = createLoginCipherView("cipher-1", "Server account", [
        "https://server.example.com/admin?token=secret-value",
      ]);

      expect(await service.searchCiphers(userId, null, "secret-value", [cipher])).toEqual([cipher]);
      expect(await service.searchCiphers(userId, null, "url:server.example.com", [cipher])).toEqual(
        [cipher],
      );
    });

    it("accepts a full URL in a URL-scoped query", async () => {
      const cipher = createLoginCipherView("cipher-1", "Server account", [
        "https://server.example.com/admin",
      ]);

      expect(
        await service.searchCiphers(userId, null, "url:https://server.example.com/admin", [cipher]),
      ).toEqual([cipher]);
    });

    it("does not match short ID fragments", () => {
      const cipher = createCipherView("12345678-1234-1234-1234-123456789abc", "Server account");

      expect(service.searchCiphersBasic([cipher], "12")).toEqual([]);
      expect(service.searchCiphersBasic([cipher], "12345678")).toEqual([cipher]);
      expect(service.searchCiphersBasic([cipher], "id:12345678")).toEqual([cipher]);
    });

    it("searches hidden custom field values", () => {
      const cipher = createCipherView("cipher-1", "Server account");
      cipher.fields = [
        Object.assign(new FieldView(), {
          name: "secret",
          value: "hidden-value",
          type: FieldType.Hidden,
        }),
      ];

      expect(service.searchCiphersBasic([cipher], "secret")).toEqual([cipher]);
      expect(service.searchCiphersBasic([cipher], "hidden-value")).toEqual([cipher]);
    });

    it("searches structured account assets by section and translated status", async () => {
      const cipher = createCipherView("cipher-1", "Asset account");
      cipher.fields = [
        Object.assign(new FieldView(), {
          name: "gpt",
          value: JSON.stringify({
            status: 3,
            plan: "plus",
            billingType: "monthly",
            cardholderName: "Li Hui",
            cardNumber: "4111111111111111",
            cardCvv: "123",
            registeredAt: "2026-08-01T10:30",
            expiresAt: "2026-10-01T10:30",
          }),
        }),
        Object.assign(new FieldView(), {
          name: "ip",
          value: JSON.stringify({
            address: "192.168.0.30",
            supplier: "Alibaba Cloud",
            country: "CN",
            status: "normal",
          }),
        }),
        Object.assign(new FieldView(), {
          name: "email_asset",
          value: JSON.stringify({ year: "2026", country: "CN", status: "normal" }),
        }),
      ];

      expect(await service.searchCiphers(userId, null, "gpt:已开通", [cipher])).toEqual([cipher]);
      expect(await service.searchCiphers(userId, null, "gpt:4111111111111111", [cipher])).toEqual([
        cipher,
      ]);
      expect(await service.searchCiphers(userId, null, "gpt:123", [cipher])).toEqual([cipher]);
      expect(await service.searchCiphers(userId, null, "ip:alibaba", [cipher])).toEqual([cipher]);
      expect(await service.searchCiphers(userId, null, "ip:中国", [cipher])).toEqual([cipher]);
      expect(await service.searchCiphers(userId, null, "emailasset:中国", [cipher])).toEqual([
        cipher,
      ]);
      expect(await service.searchCiphers(userId, null, "claude:未注册", [cipher])).toEqual([
        cipher,
      ]);
    });

    it("scopes each unquoted token and preserves quoted phrases", () => {
      expect(formatSearchQuery("notes", "production credentials")).toBe(
        "notes:production notes:credentials",
      );
      expect(formatSearchQuery("custom", '"ip address"')).toBe('custom:"ip address"');
    });

    it("handles an empty search query before the user types", () => {
      expect(formatSearchQuery("name", undefined)).toBe("");
      expect(formatSearchQuery("name", null)).toBe("");
    });
  });

  describe("searchCiphersBasic", () => {
    describe("multi-word queries", () => {
      it("matches a cipher when terms appear non-contiguously in the name", () => {
        const ciphers = [createCipherView("cipher-1", "dog.jump vehicle.stream")];

        expect(service.searchCiphersBasic(ciphers, "dog vehicle")).toHaveLength(1);
        expect(service.searchCiphersBasic(ciphers, "jump stream")).toHaveLength(1);
        expect(service.searchCiphersBasic(ciphers, "dog stream")).toHaveLength(1);
      });

      it("requires all terms to match (AND logic)", () => {
        const ciphers = [createCipherView("cipher-1", "dog.jump vehicle.stream")];

        expect(service.searchCiphersBasic(ciphers, "dog foobar")).toHaveLength(0);
        expect(service.searchCiphersBasic(ciphers, "dog.jump foobar")).toHaveLength(0);
      });

      it("returns no results when no term matches", () => {
        const ciphers = [createCipherView("cipher-1", "dog.jump vehicle.stream")];

        expect(service.searchCiphersBasic(ciphers, "foo bar")).toHaveLength(0);
      });
    });

    describe("diacritic normalization", () => {
      it("matches a cipher name containing diacritics when searching without diacritics", () => {
        const ciphers = [createCipherView("cipher-1", "Café Login")];

        expect(service.searchCiphersBasic(ciphers, "cafe")).toHaveLength(1);
      });

      it("matches a cipher name without diacritics when searching with diacritics", () => {
        const ciphers = [createCipherView("cipher-1", "Cafe Login")];

        expect(service.searchCiphersBasic(ciphers, "café")).toHaveLength(1);
      });

      it("matches a cipher name when both name and query contain diacritics", () => {
        const ciphers = [createCipherView("cipher-1", "Ré Login")];

        expect(service.searchCiphersBasic(ciphers, "ré")).toHaveLength(1);
      });
    });

    describe("login URI matching", () => {
      it("matches against the URI hostname", () => {
        const ciphers = [
          createLoginCipherView("cipher-1", "My Login", ["https://example.com/path"]),
        ];

        expect(service.searchCiphersBasic(ciphers, "example.com")).toHaveLength(1);
      });

      it("matches against the complete editable URI", () => {
        const ciphers = [
          createLoginCipherView("cipher-1", "My Login", [
            "https://example.com/secret-path?secretValue=hidden",
          ]),
        ];

        expect(service.searchCiphersBasic(ciphers, "secret-path")).toHaveLength(1);
        expect(service.searchCiphersBasic(ciphers, "secretvalue")).toHaveLength(1);
      });
    });

    describe("custom field matching", () => {
      it("matches a custom field name and text value", () => {
        const cipher = createCipherView("cipher-1", "Server");
        cipher.fields = [
          Object.assign(new FieldView(), { name: "ip_address", value: "192.168.0.47" }),
        ];

        expect(service.searchCiphersBasic([cipher], "ip_address")).toEqual([cipher]);
        expect(service.searchCiphersBasic([cipher], "192.168.0.47")).toEqual([cipher]);
      });

      it("supports a custom field name and value condition", () => {
        const matching = createCipherView("cipher-1", "Matching");
        matching.fields = [
          Object.assign(new FieldView(), { name: "ip_address", value: "192.168.0.47" }),
        ];
        const differentValue = createCipherView("cipher-2", "Different value");
        differentValue.fields = [
          Object.assign(new FieldView(), { name: "ip_address", value: "192.168.0.48" }),
        ];

        expect(
          service.searchCiphersBasic([matching, differentValue], "custom:ip_address=192.168.0.47"),
        ).toEqual([matching]);
      });
    });
  });
});
