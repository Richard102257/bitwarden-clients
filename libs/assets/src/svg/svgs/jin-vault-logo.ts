import { svg } from "../svg";

/**
 * JinVault branding for the custom self-hosted account asset vault.
 *
 * The mark combines an opened treasure box, a keyhole, and three rays of
 * light. The box represents protected assets while the light suggests that
 * authorized people can quickly find what the organization has stored.
 */
const JinVaultLogo = svg`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 49" fill="none">
    <g
      class="tw-stroke-fg-nav"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path
        d="M24 2.5v4M12.5 5.8l3 3.2M35.5 5.8l-3 3.2"
        class="jin-vault-accent-stroke"
        stroke-width="2.2"
      />
      <path d="m8.5 18.5 6.4-10.8h18.2l6.4 10.8H8.5Z" stroke-width="2.2" />
      <path
        d="M7 19.5h34v18.2a5.3 5.3 0 0 1-5.3 5.3H12.3A5.3 5.3 0 0 1 7 37.7V19.5Z"
        stroke-width="2.2"
      />
      <path d="M7.5 25h33" stroke-width="1.7" opacity="0.58" />
      <circle cx="24" cy="30.7" r="2.6" class="jin-vault-accent" stroke="none" />
      <path
        d="m21.7 38 1.15-5.5h2.3L26.3 38Z"
        class="jin-vault-accent"
        stroke="none"
      />
    </g>
    <text
      x="53"
      y="31"
      class="tw-fill-fg-nav"
      font-family="system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"
      font-size="27"
      font-weight="760"
      letter-spacing="1.4"
    >锦匣</text>
    <text
      x="116"
      y="18"
      class="tw-fill-fg-nav"
      fill-opacity="0.9"
      font-family="system-ui, -apple-system, sans-serif"
      font-size="8.5"
      font-weight="750"
      letter-spacing="1.05"
    >JINVAULT</text>
    <text
      x="116"
      y="33"
      class="tw-fill-fg-nav"
      fill-opacity="0.7"
      font-family="system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"
      font-size="7.5"
      font-weight="550"
      letter-spacing="1"
    >账号资产库</text>
  </svg>
`;

const JinVaultCompactLogo = svg`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 153 24" fill="none">
    <g
      class="tw-stroke-fg-nav"
      stroke-linecap="round"
      stroke-linejoin="round"
      transform="scale(.5)"
    >
      <path
        d="M24 2.5v4M12.5 5.8l3 3.2M35.5 5.8l-3 3.2"
        class="jin-vault-accent-stroke"
        stroke-width="2.2"
      />
      <path d="m8.5 18.5 6.4-10.8h18.2l6.4 10.8H8.5Z" stroke-width="2.2" />
      <path
        d="M7 19.5h34v18.2a5.3 5.3 0 0 1-5.3 5.3H12.3A5.3 5.3 0 0 1 7 37.7V19.5Z"
        stroke-width="2.2"
      />
      <path d="M7.5 25h33" stroke-width="1.7" opacity="0.58" />
      <circle cx="24" cy="30.7" r="2.6" class="jin-vault-accent" stroke="none" />
      <path
        d="m21.7 38 1.15-5.5h2.3L26.3 38Z"
        class="jin-vault-accent"
        stroke="none"
      />
    </g>
    <text
      x="28"
      y="17"
      class="tw-fill-fg-nav"
      font-family="system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"
      font-size="16"
      font-weight="760"
      letter-spacing="0.8"
    >锦匣</text>
    <text
      x="68"
      y="10"
      class="tw-fill-fg-nav"
      fill-opacity="0.9"
      font-family="system-ui, -apple-system, sans-serif"
      font-size="6.5"
      font-weight="750"
      letter-spacing="0.9"
    >JINVAULT</text>
    <text
      x="68"
      y="19"
      class="tw-fill-fg-nav"
      fill-opacity="0.68"
      font-family="system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"
      font-size="6.3"
      font-weight="550"
      letter-spacing="0.75"
    >账号资产库</text>
  </svg>
`;

const JinVaultMark = svg`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
    <g
      class="tw-stroke-fg-nav"
      stroke-linecap="round"
      stroke-linejoin="round"
      transform="translate(1 1) scale(.625)"
    >
      <path
        d="M24 2.5v4M12.5 5.8l3 3.2M35.5 5.8l-3 3.2"
        class="jin-vault-accent-stroke"
        stroke-width="2.2"
      />
      <path d="m8.5 18.5 6.4-10.8h18.2l6.4 10.8H8.5Z" stroke-width="2.2" />
      <path
        d="M7 19.5h34v18.2a5.3 5.3 0 0 1-5.3 5.3H12.3A5.3 5.3 0 0 1 7 37.7V19.5Z"
        stroke-width="2.2"
      />
      <path d="M7.5 25h33" stroke-width="1.7" opacity="0.58" />
      <circle cx="24" cy="30.7" r="2.6" class="jin-vault-accent" stroke="none" />
      <path
        d="m21.7 38 1.15-5.5h2.3L26.3 38Z"
        class="jin-vault-accent"
        stroke="none"
      />
    </g>
  </svg>
`;

const JinVaultAuthLogo = svg`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 48" fill="none">
    <title>锦匣账号资产库</title>
    <g
      class="tw-stroke-marketing-logo"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path
        d="M24 2.5v4M12.5 5.8l3 3.2M35.5 5.8l-3 3.2"
        class="jin-vault-accent-stroke"
        stroke-width="2.2"
      />
      <path d="m8.5 18.5 6.4-10.8h18.2l6.4 10.8H8.5Z" stroke-width="2.2" />
      <path
        d="M7 19.5h34v18.2a5.3 5.3 0 0 1-5.3 5.3H12.3A5.3 5.3 0 0 1 7 37.7V19.5Z"
        stroke-width="2.2"
      />
      <path d="M7.5 25h33" stroke-width="1.7" opacity="0.58" />
      <circle cx="24" cy="30.7" r="2.6" class="jin-vault-accent" stroke="none" />
      <path
        d="m21.7 38 1.15-5.5h2.3L26.3 38Z"
        class="jin-vault-accent"
        stroke="none"
      />
    </g>
    <text
      x="54"
      y="30.5"
      class="tw-fill-marketing-logo"
      font-family="system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"
      font-size="27"
      font-weight="760"
      letter-spacing="1.4"
    >锦匣</text>
    <text
      x="117"
      y="18"
      class="tw-fill-marketing-logo"
      fill-opacity="0.82"
      font-family="system-ui, -apple-system, sans-serif"
      font-size="8.5"
      font-weight="750"
      letter-spacing="1.05"
    >JINVAULT</text>
    <text
      x="117"
      y="33"
      class="tw-fill-marketing-logo"
      fill-opacity="0.68"
      font-family="system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"
      font-size="7.8"
      font-weight="550"
      letter-spacing="1"
    >账号资产库</text>
  </svg>
`;

export { JinVaultAuthLogo, JinVaultCompactLogo, JinVaultLogo, JinVaultMark };
