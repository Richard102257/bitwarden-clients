import { FieldType } from "@bitwarden/common/vault/enums";
import { CipherType } from "@bitwarden/common/vault/enums/cipher-type";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { FieldView } from "@bitwarden/common/vault/models/view/field.view";
import { LoginUriView } from "@bitwarden/common/vault/models/view/login-uri.view";
import { LoginView } from "@bitwarden/common/vault/models/view/login.view";

import { getVaultItemListDetails } from "./vault-item-list-details";

function loginCipher(): CipherView {
  const cipher = new CipherView();
  cipher.type = CipherType.Login;
  cipher.login = new LoginView();
  return cipher;
}

describe("getVaultItemListDetails", () => {
  it("returns a username, URI host and port, and all safe custom fields", () => {
    const cipher = loginCipher();
    cipher.login.username = "  alice  ";
    cipher.login.uris = [
      Object.assign(new LoginUriView(), {
        uri: "https://server.example.test:8443/admin?token=secret#details",
      }),
    ];
    cipher.fields = [
      Object.assign(new FieldView(), { name: "IP地址", value: "192.168.0.47" }),
      Object.assign(new FieldView(), { name: "环境", value: "staging" }),
      Object.assign(new FieldView(), { name: "负责人", value: "李雷" }),
      Object.assign(new FieldView(), { name: "端口", value: "5432" }),
    ];

    expect(getVaultItemListDetails(cipher)).toMatchObject({
      username: "alice",
      uri: "server.example.test:8443",
      customFields: [
        { name: "IP地址", value: "192.168.0.47" },
        { name: "环境", value: "staging" },
        { name: "负责人", value: "李雷" },
        { name: "端口", value: "5432" },
      ],
      additionalCustomFieldCount: 0,
      hasAccountAssets: false,
    });
  });

  it("parses account asset fields and marks dates that are expiring or expired", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-08-29T12:00:00"));
    try {
      const cipher = loginCipher();
      cipher.fields = [
        Object.assign(new FieldView(), {
          name: "ip",
          value: JSON.stringify({
            address: "192.168.0.47",
            supplier: "Example Networks",
            purchasedAt: "2026-08-20T09:30:00",
            expiresAt: "2026-09-01T12:00:00",
          }),
        }),
        Object.assign(new FieldView(), {
          name: "gpt",
          value: JSON.stringify({
            status: 3,
            registeredAt: "2026-08-21T10:15:00",
            plan: "Pro 5x",
            expiresAt: "2026-08-30T12:00:00",
          }),
        }),
        Object.assign(new FieldView(), {
          name: "claude",
          value: JSON.stringify({ status: 0, expiresAt: "2026-08-20T12:00:00" }),
        }),
      ];

      const details = getVaultItemListDetails(cipher);

      expect(details.hasAccountAssets).toBe(true);
      expect(details.accountAssets).toEqual({
        ip: {
          address: "192.168.0.47",
          supplier: "Example Networks",
          statusKey: "ipStatusNormal",
          purchasedAt: "2026-08-20 09:30",
          expiry: {
            date: "2026-09-01 12:00",
            state: "warning",
            countdown: { days: 3, hours: 0, minutes: 0, seconds: 0 },
          },
        },
        gpt: {
          statusKey: "accountStatusActive",
          registeredAt: "2026-08-21 10:15",
          plan: "pro5x",
          expiry: {
            date: "2026-08-30 12:00",
            state: "warning",
            countdown: { days: 1, hours: 0, minutes: 0, seconds: 0 },
          },
        },
        claude: {
          statusKey: "accountStatusUnregistered",
          expiry: { date: "2026-08-20 12:00", state: "expired" },
        },
        email: {},
        appleId: {},
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it("extracts all Apple ID details for list display", () => {
    const cipher = loginCipher();
    cipher.fields = [
      Object.assign(new FieldView(), {
        name: "appleid",
        value: JSON.stringify({
          appleId: "account@example.com",
          securityInfo: "secret answer",
          source: "seller",
          phoneNumber: "13800000000",
          phoneSource: "personal",
        }),
      }),
    ];

    const details = getVaultItemListDetails(cipher);

    expect(details.hasAccountAssets).toBe(true);
    expect(details.accountAssets.appleId).toEqual({
      value: "account@example.com",
      securityInfo: "secret answer",
      source: "seller",
      phoneNumber: "13800000000",
      phoneSource: "personal",
    });
    expect(details.customFields).toEqual([]);
  });

  it("shows the persisted IP status and defaults structured IP records to normal", () => {
    const cipher = loginCipher();
    cipher.fields = [
      Object.assign(new FieldView(), {
        name: "ip",
        value: JSON.stringify({ address: "192.168.0.48", status: "banned" }),
      }),
    ];

    expect(getVaultItemListDetails(cipher).accountAssets.ip).toMatchObject({
      address: "192.168.0.48",
      statusKey: "ipStatusBanned",
    });
    expect(getVaultItemListDetails(cipher).accountAssets.gpt.statusKey).toBe(
      "accountStatusUnregistered",
    );

    const withoutStatus = loginCipher();
    withoutStatus.fields = [
      Object.assign(new FieldView(), {
        name: "ip",
        value: JSON.stringify({ address: "192.168.0.49" }),
      }),
    ];
    expect(getVaultItemListDetails(withoutStatus).accountAssets.ip.statusKey).toBe(
      "ipStatusNormal",
    );
  });

  it("shows the persisted email status and defaults it to normal", () => {
    const cipher = loginCipher();
    cipher.fields = [
      Object.assign(new FieldView(), {
        name: "email_asset",
        value: JSON.stringify({ year: "2026", status: "banned" }),
      }),
    ];

    expect(getVaultItemListDetails(cipher).accountAssets.email.statusKey).toBe("emailStatusBanned");

    const withoutStatus = loginCipher();
    withoutStatus.fields = [
      Object.assign(new FieldView(), {
        name: "email_asset",
        value: JSON.stringify({ year: "2026" }),
      }),
    ];
    expect(getVaultItemListDetails(withoutStatus).accountAssets.email.statusKey).toBe(
      "emailStatusNormal",
    );

    const abnormal = loginCipher();
    abnormal.fields = [
      Object.assign(new FieldView(), {
        name: "email_asset",
        value: JSON.stringify({ year: "2026", status: "abnormal" }),
      }),
    ];
    expect(getVaultItemListDetails(abnormal).accountAssets.email.statusKey).toBe(
      "emailStatusAbnormal",
    );
  });

  it("shows normal status for legacy mailbox fields without moving them out of custom fields", () => {
    const cipher = loginCipher();
    cipher.fields = [
      Object.assign(new FieldView(), { name: "辅助邮箱", value: "backup@example.test" }),
      Object.assign(new FieldView(), { name: "年份", value: "2021" }),
      Object.assign(new FieldView(), { name: "国家", value: "Canada" }),
    ];

    const details = getVaultItemListDetails(cipher);

    expect(details.accountAssets.email.statusKey).toBe("emailStatusNormal");
    expect(details.customFields).toEqual([
      { name: "辅助邮箱", value: "backup@example.test" },
      { name: "年份", value: "2021" },
      { name: "国家", value: "Canada" },
    ]);
  });

  it.each([
    ["正常", "emailStatusNormal"],
    ["封号", "emailStatusBanned"],
    ["异常", "emailStatusAbnormal"],
  ])("recognizes legacy email status %s", (status, statusKey) => {
    const cipher = loginCipher();
    cipher.fields = [Object.assign(new FieldView(), { name: "邮箱状态", value: status })];

    expect(getVaultItemListDetails(cipher).accountAssets.email.statusKey).toBe(statusKey);
  });

  it("defaults email usernames without structured fields to normal", () => {
    const cipher = loginCipher();
    cipher.login.username = "account@example.test";

    expect(getVaultItemListDetails(cipher).accountAssets.email.statusKey).toBe("emailStatusNormal");
  });

  it("keeps legacy plain-text IP values in ordinary custom fields", () => {
    const cipher = loginCipher();
    cipher.fields = [Object.assign(new FieldView(), { name: "ip", value: "192.168.0.47" })];

    expect(getVaultItemListDetails(cipher).hasAccountAssets).toBe(false);
    expect(getVaultItemListDetails(cipher).customFields).toEqual([
      { name: "ip", value: "192.168.0.47" },
    ]);
    expect(getVaultItemListDetails(cipher).accountAssets.ip).toEqual({
      expiry: { state: "none" },
    });
  });

  it("does not show asset columns for auxiliary account fields alone", () => {
    const cipher = loginCipher();
    cipher.fields = [
      Object.assign(new FieldView(), { name: "info", value: "owned by ops" }),
      Object.assign(new FieldView(), {
        name: "secondary_email_info",
        value: "backup@example.test",
      }),
    ];

    expect(getVaultItemListDetails(cipher).hasAccountAssets).toBe(false);
  });

  it("never exposes hidden or linked custom-field values", () => {
    const cipher = loginCipher();
    cipher.fields = [
      Object.assign(new FieldView(), {
        name: "API 密钥",
        value: "must-not-render",
        type: FieldType.Hidden,
      }),
      Object.assign(new FieldView(), {
        name: "链接密码",
        value: "must-not-render-either",
        type: FieldType.Linked,
      }),
      Object.assign(new FieldView(), {
        name: "启用监控",
        value: "true",
        type: FieldType.Boolean,
      }),
    ];

    expect(getVaultItemListDetails(cipher).customFields).toEqual([
      { name: "启用监控", value: "true" },
    ]);
  });
});
