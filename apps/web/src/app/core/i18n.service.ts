import { I18nService as BaseI18nService } from "@bitwarden/common/platform/services/i18n.service";
import { GlobalStateProvider } from "@bitwarden/common/platform/state";

import { SupportedTranslationLocales } from "../../translation-constants";
import { replaceBrandName } from "../../utils/brand";

export class I18nService extends BaseI18nService {
  constructor(
    systemLanguage: string,
    localesDirectory: string,
    globalStateProvider: GlobalStateProvider,
  ) {
    super(
      systemLanguage || "en-US",
      localesDirectory,
      async (formattedLocale: string) => {
        const filePath =
          this.localesDirectory +
          "/" +
          formattedLocale +
          "/messages.json?cache=" +
          process.env.CACHE_TAG;
        const localesResult = await fetch(filePath);
        const locales = await localesResult.json();
        // Normalize the downloaded catalog as well as the translate() result. Some
        // components keep translated metadata (for example option labels) instead of
        // requesting it again through the service, so branding must happen at load time.
        for (const entry of Object.values(locales) as Array<{ message?: unknown }>) {
          if (typeof entry?.message === "string") {
            entry.message = replaceBrandName(entry.message);
          }
        }
        return locales;
      },
      globalStateProvider,
    );

    this.supportedTranslationLocales = SupportedTranslationLocales;
  }

  override translate(
    id: string,
    p1?: string | number,
    p2?: string | number,
    p3?: string | number,
  ): string {
    return replaceBrandName(super.translate(id, p1, p2, p3));
  }
}
