/* All languages, with their own names, and in the order of the menu. Each one except
English has a folder next to this file. */
const languages: { [language: string]: string } = {
  de: "Deutsch",
  en: "English",
  es: "Español",
  fr: "Français",
  hr: "Hrvatski",
  it: "Italiano",
  pl: "Polski",
  "pt-BR": "Português (Brasil)",
  tr: "Türkçe",
  ru: "Русский",
  ja: "日本語",
  ko: "한국어",
  "zh-CN": "简体中文",
};

/* The first one that we have, e.g. "de" for "de-AT" */
function findLanguage(wanted: readonly string[]) {
  for (const tag of wanted) {
    // They write Chinese with other characters
    if (/^zh\b.*(TW|HK|MO|Hant)/i.test(tag)) continue;
    const [name] = tag.split("-");
    const found = Object.keys(languages).find((language) => language.split("-")[0] == name);
    if (found) return found;
  }
  return "en";
}
