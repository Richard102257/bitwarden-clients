import { BehaviorSubject, Observable } from "rxjs";

import { I18nService } from "../../platform/abstractions/i18n.service";
import { LogService } from "../../platform/abstractions/log.service";
import { uuidAsString } from "../../platform/abstractions/sdk/sdk.service";
import { SendView } from "../../tools/send/models/view/send.view";
import { OrganizationId, UserId } from "../../types/guid";
import { SearchService as SearchServiceAbstraction } from "../abstractions/search.service";
import { FieldType } from "../enums/field-type.enum";
import { CipherViewLike, CipherViewLikeUtils } from "../utils/cipher-view-like-utils";

import { LunrSearchService } from "./lunr-search.service";

// Time to wait before performing a search after the user stops typing.
export const SearchTextDebounceInterval = 100; // milliseconds

/**
 * The field scopes understood by the plain-text vault search.
 *
 * The values are deliberately stable, English identifiers so they can be used by a future
 * search-field picker without coupling the search grammar to the active locale. The picker can
 * display localized labels while emitting these identifiers.
 */
export type SearchField =
  "all" | "name" | "username" | "url" | "notes" | "custom" | "attachment" | "id";

type SearchTerm = {
  field: SearchField;
  value: string;
  /** Only used by custom-field searches such as `custom:ip_address=192.168.0.47`. */
  customFieldName?: string;
};

const SEARCH_FIELD_ALIASES: Record<string, SearchField> = {
  all: "all",
  name: "name",
  title: "name",
  username: "username",
  user: "username",
  url: "url",
  uri: "url",
  website: "url",
  notes: "notes",
  note: "notes",
  custom: "custom",
  field: "custom",
  fields: "custom",
  attachment: "attachment",
  attachments: "attachment",
  file: "attachment",
  id: "id",
};

export class SearchService implements SearchServiceAbstraction {
  private readonly immediateSearchLocales: string[] = ["zh-CN", "zh-TW", "ja", "ko", "vi"];
  // Immediately search for CJK characters as they can represent complete search terms, regardless of the active locale.
  private readonly immediateSearchQueryRegex =
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
  private readonly defaultSearchableMinLength: number = 2;
  private searchableMinLength: number = this.defaultSearchableMinLength;

  private _isCipherSearching$ = new BehaviorSubject<boolean>(false);
  isCipherSearching$: Observable<boolean> = this._isCipherSearching$.asObservable();

  private _isSendSearching$ = new BehaviorSubject<boolean>(false);
  isSendSearching$: Observable<boolean> = this._isSendSearching$.asObservable();

  private lunrSearchService: LunrSearchService;

  constructor(
    private logService: LogService,
    private i18nService: I18nService,
  ) {
    this.lunrSearchService = new LunrSearchService(this.logService);
    this.i18nService.locale$.subscribe((locale) => {
      if (this.immediateSearchLocales.indexOf(locale) !== -1) {
        this.searchableMinLength = 1;
      } else {
        this.searchableMinLength = this.defaultSearchableMinLength;
      }
    });
  }

  async isSearchable(query: string | null): Promise<boolean> {
    if (query == null || query.trim() === "") {
      return false;
    }

    query = normalizeSearchQuery(query);

    if (this.immediateSearchQueryRegex.test(query)) {
      return true;
    }

    // Regular queries only require a minimum length
    return query.length >= this.searchableMinLength;
  }

  private isLunrQuery(query: string): boolean {
    return query != null && query.length > 1 && query.indexOf(">") === 0;
  }

  async searchCiphers<C extends CipherViewLike>(
    userId: UserId,
    organizationId: OrganizationId | null,
    query: string,
    ciphers: C[],
  ): Promise<C[]> {
    // Callers may still pass in null even though they are not supposed to per the parameter type
    if (query == null || query.trim() === "") {
      return ciphers;
    }

    this._isCipherSearching$.next(true);
    const searchStartTime = performance.now();
    query = normalizeSearchQuery(query.trim().toLowerCase());
    if (!(await this.isSearchable(query))) {
      this._isCipherSearching$.next(false);
      return ciphers;
    }

    // Important: Only ever route to the lunr service when this is actually a lunr query.
    // Lunr is very performance heavy, and querying it will invoke an index build.
    if (this.isLunrQuery(query)) {
      const lunrResults = await this.lunrSearchService.searchCiphers(
        userId,
        organizationId,
        query,
        ciphers,
      );
      this._isCipherSearching$.next(false);
      return lunrResults;
    } else {
      // Use basic search if the query is not a lunr query
      const basicResults = this.searchCiphersBasic(ciphers, query);
      this.logService.measure(searchStartTime, "Vault", "SearchService", "basic search complete");
      this._isCipherSearching$.next(false);
      return basicResults;
    }
  }

  searchCiphersBasic<C extends CipherViewLike>(ciphers: C[], query: string) {
    // Basic search works by splitting the query into parts. Each part must occur somewhere in the vault item.
    // A vault item consists of targets. A target is extracted from the various information in the
    // vault item, such as name, username, URI hostname, notes, and custom fields.
    //
    // For each part in the query, at least one target must contain the part.
    // If all query parts are found in the vault item target, then the vault item matches the search.
    //
    // Example:
    // {
    //    name: "Email Work MyCompany",
    //    username: "alice@mycompany.com",
    //    notes: "Archived",
    //    fields: [{ name: "environment", value: "production" }]
    // }
    //
    // Valid queries:
    // - "email work"
    // - "alice mycompany"
    // - "alice archived"
    // - "work email"
    // - "mycomp mail" (matches on MyCompany and Email)
    // - "production" (matches the custom field value)
    // - "custom:environment=production" (matches a specific custom field)
    //
    // This allows a user to not have to remember the exact order they used when creating the item,
    // leading to a more consistent search experience.
    const terms = parseSearchTerms(query);

    return ciphers.filter((c) => {
      return terms.every((term) => matchesSearchTerm(c, term));
    });
  }

  searchSends(sends: SendView[], query: string) {
    this._isSendSearching$.next(true);
    query = normalizeSearchQuery(query.trim().toLocaleLowerCase());
    if (query === null) {
      this._isSendSearching$.next(false);
      return sends;
    }
    const sendsMatched: SendView[] = [];
    const lowPriorityMatched: SendView[] = [];
    sends.forEach((s) => {
      if (s.name != null && s.name.toLowerCase().indexOf(query) > -1) {
        sendsMatched.push(s);
      } else if (
        query.length >= 8 &&
        (s.id.startsWith(query) ||
          s.accessId.toLocaleLowerCase().startsWith(query) ||
          (s.file?.id != null && s.file.id.startsWith(query)))
      ) {
        lowPriorityMatched.push(s);
      } else if (s.notes != null && s.notes.toLowerCase().indexOf(query) > -1) {
        lowPriorityMatched.push(s);
      } else if (s.text?.text != null && s.text.text.toLowerCase().indexOf(query) > -1) {
        lowPriorityMatched.push(s);
      } else if (s.file?.fileName != null && s.file.fileName.toLowerCase().indexOf(query) > -1) {
        lowPriorityMatched.push(s);
      }
    });
    this._isSendSearching$.next(false);
    return sendsMatched.concat(lowPriorityMatched);
  }
}

// Remove accents/diacritics characters from text. This regex is equivalent to the Diacritic unicode property escape, i.e. it will match all diacritic characters.
export function normalizeSearchQuery(query: string): string {
  return query?.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Parse the user-facing field condition syntax.
 *
 * Examples:
 * - `ip_address` searches every searchable field (the default).
 * - `username:alice` searches only usernames.
 * - `url:example.com` searches the URL hostname and port (not paths or query parameters).
 * - `custom:ip_address=192.168.0.47` searches one custom field by name and value.
 *
 * Unknown prefixes are treated as ordinary text, except a full URL such as
 * `https://example.com`, which is reduced to its hostname for URL matching.
 */
export function parseSearchTerms(query: string): SearchTerm[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .match(/[^\s"]+:"[^"]*"|[^\s"]+|"[^"]*"/g)
    ?.map((token) => token.replace(/^"|"$/g, ""))
    .filter(Boolean);

  return (tokens ?? []).map((token): SearchTerm => {
    const separator = token.indexOf(":");
    if (separator <= 0) {
      return { field: "all", value: normalizeSearchQuery(token) };
    }

    const alias = SEARCH_FIELD_ALIASES[token.substring(0, separator)];
    if (!alias) {
      if (/^[a-z][a-z\d+.-]*:\/\//i.test(token)) {
        return { field: "url", value: normalizeUrlSearchValue(token) };
      }
      return { field: "all", value: normalizeSearchQuery(token) };
    }

    const scopedValue = token.substring(separator + 1).replace(/^"|"$/g, "");
    if (alias === "custom") {
      const equals = scopedValue.indexOf("=");
      if (equals > 0) {
        return {
          field: alias,
          customFieldName: normalizeSearchQuery(scopedValue.substring(0, equals)),
          value: normalizeSearchQuery(scopedValue.substring(equals + 1)),
        };
      }
    }

    return {
      field: alias,
      value:
        alias === "url" ? normalizeUrlSearchValue(scopedValue) : normalizeSearchQuery(scopedValue),
    };
  });
}

/**
 * Add a field scope to a query while keeping the visible input human-readable.
 *
 * The search box can use this helper when a field picker is present. Each unquoted token gets the
 * selected scope so the existing AND semantics are preserved, while an explicitly quoted phrase
 * remains one scoped term.
 */
export function formatSearchQuery(field: SearchField, query?: string | null): string {
  // The vault route emits `undefined` while no search query is present. Keep that initial state
  // valid so the item stream can render the vault before the user types anything.
  const rawQuery = query ?? "";
  const trimmed = rawQuery.trim();
  if (!trimmed || field === "all") {
    return rawQuery;
  }

  const tokens = trimmed.match(/"[^"]*"|\S+/g) ?? [];
  return tokens
    .map((token) => {
      const value = token.startsWith('"') && token.endsWith('"') ? token : token.replace(/"/g, "");
      return `${field}:${value}`;
    })
    .join(" ");
}

function matchesSearchTerm(cipher: CipherViewLike, term: SearchTerm): boolean {
  if (term.value.length === 0) {
    return false;
  }

  // Keep the established ID behavior: only an eight-or-more-character prefix is searchable.
  // This avoids short terms unexpectedly matching arbitrary fragments of UUIDs.
  const id = uuidAsString(cipher.id).toLowerCase();
  if (term.value.length >= 8 && id.startsWith(term.value)) {
    if (term.field === "all" || term.field === "id") {
      return true;
    }
  }
  if (term.field === "id") {
    return false;
  }

  const targets = getSearchTargets(cipher, term);
  return targets.some((target) => target.indexOf(term.value) > -1);
}

function getSearchTargets(cipher: CipherViewLike, term: SearchTerm): string[] {
  const name = normalizeSearchQuery(cipher.name?.toLowerCase() ?? "");
  const subtitle = normalizeSearchQuery(CipherViewLikeUtils.subtitle(cipher)?.toLowerCase() ?? "");
  const username = normalizeSearchQuery(
    CipherViewLikeUtils.getLogin(cipher)?.username?.toLowerCase() ?? "",
  );
  const urls = getSearchUrls(cipher);
  const notes = normalizeSearchQuery(CipherViewLikeUtils.getNotes(cipher)?.toLowerCase() ?? "");
  const customFields = getSearchCustomFields(cipher);
  const attachments = (CipherViewLikeUtils.getAttachmentNames(cipher) ?? [])
    .filter(Boolean)
    .map((name) => normalizeSearchQuery(name.toLowerCase()));

  switch (term.field) {
    case "name":
      return [name];
    case "username":
      return [username];
    case "url":
      return urls;
    case "notes":
      return [notes];
    case "custom": {
      if (term.customFieldName) {
        return customFields
          .filter(([fieldName]) => fieldName === term.customFieldName)
          .map(([, fieldValue]) => fieldValue);
      }
      return customFields.flat();
    }
    case "attachment":
      return attachments;
    case "id":
      return [];
    case "all":
    default:
      return [name, subtitle, username, ...urls, notes, ...customFields.flat(), ...attachments];
  }
}

function normalizeUrlSearchValue(value: string): string {
  const normalized = normalizeSearchQuery(value.toLowerCase());
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(normalized)) {
    return normalized;
  }

  try {
    return new URL(normalized).host;
  } catch {
    return normalized;
  }
}

function getSearchUrls(cipher: CipherViewLike): string[] {
  const login = CipherViewLikeUtils.getLogin(cipher);
  if (!login?.uris?.length) {
    return [];
  }

  return login.uris.flatMap((loginUri) => {
    if (!loginUri?.uri) {
      return [];
    }

    const hostname = CipherViewLikeUtils.getUriHostname(loginUri);
    if (!hostname) {
      return [];
    }

    const portMatch = loginUri.uri.match(/:(\d+)(?:[/?#]|$)/);
    const normalizedHostname = normalizeSearchQuery(hostname.toLowerCase());
    const port = portMatch?.[1];
    return port
      ? [normalizedHostname, `${normalizedHostname}:${port}`, port]
      : [normalizedHostname];
  });
}

/** Return lower-cased custom-field name/value pairs; hidden values remain excluded from search. */
function getSearchCustomFields(cipher: CipherViewLike): [string, string][] {
  return (CipherViewLikeUtils.getFields(cipher) ?? []).flatMap((field) => {
    const name = normalizeSearchQuery(field.name?.toLowerCase() ?? "");
    const fieldType = (field as { type?: FieldType }).type;
    const value =
      fieldType === undefined || fieldType === FieldType.Text
        ? normalizeSearchQuery(field.value?.toLowerCase() ?? "")
        : "";
    if (!name && !value) {
      return [];
    }
    // Names are useful even when a field is empty (for example, a template's `ip_address` field).
    return [[name, value] as [string, string]];
  });
}
