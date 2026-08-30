// FIXME: Update this file to be type safe and remove this and next line
// @ts-strict-ignore
import { TranslationService as BaseTranslationService } from "@bitwarden/common/platform/services/translation.service";

import { SupportedTranslationLocales } from "../translation-constants";
import { replaceBrandName } from "../utils/brand";

export class TranslationService extends BaseTranslationService {
  private _translationLocale: string;

  constructor(systemLanguage: string, localesDirectory: string) {
    super(systemLanguage || "en-US", localesDirectory, async (formattedLocale: string) => {
      const filePath =
        this.localesDirectory +
        "/" +
        formattedLocale +
        "/messages.json?cache=" +
        process.env.CACHE_TAG;
      const localesResult = await fetch(filePath);
      const locales = await localesResult.json();
      for (const entry of Object.values(locales) as Array<{ message?: unknown }>) {
        if (typeof entry?.message === "string") {
          entry.message = replaceBrandName(entry.message);
        }
      }
      return locales;
    });

    this.supportedTranslationLocales = SupportedTranslationLocales;
  }

  get translationLocale(): string {
    return this._translationLocale;
  }

  set translationLocale(locale: string) {
    this._translationLocale = locale;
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
