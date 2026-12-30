// The texts of all pages. English is collected from the HTML and the code into
// src/languages/en/, which is what the other languages get translated from. Its format is
// in src/languages/README.md. The build uses this, and tests/languages.mjs checks it.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { changes } from "./build-firefox.mjs";

const source = "src/languages";
const pages = {
  popup: { html: "popup/popup.html", scripts: ["popup/popup", "popup/share", "share", "sounds/own-sound"], hasSounds: true },
  // Also has a copy of the popup, and loads its texts too
  welcome: { html: "index.html", scripts: ["welcome/welcome"] },
  "updated-2.0": {
    html: "updated/2.0/updated.html",
    scripts: ["updated/2.0/updated", "updated/2.0/scenes", "share", "updated/versions"],
    hasSounds: true,
  },
  "updated-2.1": { html: "updated/2.1/updated.html", scripts: ["updated/versions"] },
  donate: { html: "donate/index.html", scripts: ["donate/donate", "donate/methods"] },
};
const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const readJSON = (path) => (existsSync(path) ? JSON.parse(read(path)) : {});
const write = (path, text) => {
  if (!existsSync(path) || read(path) != text) writeFileSync(path, text);
};

/* { popup: { key: text }, ... } */
export function getEnglish() {
  const english = {};
  for (const [page, { html, scripts, hasSounds }] of Object.entries(pages)) {
    const texts = {};
    const add = (key, text) => {
      if (page != "popup" && html == "index.html" && key in english.popup) {
        if (english.popup[key] != text) throw new Error(`Another text in the popup: ${key}`);
      } else if ((texts[key] ??= text) != text) throw new Error(`Two texts for "${key}" in ${page}`);
    };
    const code = read("src/" + html);
    const found = readHTML(code);
    for (const [key, text] of found) add(key, text);
    for (const script of scripts)
      for (const [key, text] of readScript(read(`src/${script}.ts`), script)) add(key, text);
    if (hasSounds)
      for (const [, id, name] of read("src/sounds/sounds.ts").matchAll(/ (\w+): \{\n\s+name: "(\w+)"/g))
        add("sound-" + id, name);
    // The ones that are different in Firefox
    const own = changes[html] ? readHTML(changes[html](code)) : [];
    const all = Object.fromEntries(found);
    for (const [key, text] of own) if (all[key] != text) add(key + "-firefox", text);
    english[page] = texts;
  }
  return english;
}
export function writeEnglish() {
  mkdirSync(source + "/en", { recursive: true });
  for (const [page, texts] of Object.entries(getEnglish()))
    write(`${source}/en/${page}.json`, JSON.stringify(texts, null, 2) + "\n");
}
/* Puts all languages into dist/, with English for what is missing */
export function packLanguages() {
  const hash = createHash("sha1");
  for (const language of getLanguages())
    for (const page of Object.keys(pages)) {
      const english = readJSON(`${source}/en/${page}.json`);
      const text = JSON.stringify({ ...english, ...readJSON(`${source}/${language}/${page}.json`) });
      hash.update(text);
      mkdirSync("dist/languages/" + language, { recursive: true });
      write(`dist/languages/${language}/${page}.json`, text);
    }
  // The pages keep a copy of their texts until this changes
  const script = "dist/languages/texts.js";
  if (!existsSync(script)) return; // Not compiled yet
  const version = hash.digest("hex").slice(0, 8);
  write(script, read(script).replace(/version = ".*?"/, `version = "${version}"`));
}
export function getLanguages() {
  const folders = readdirSync(source, { withFileTypes: true });
  return folders.filter((folder) => folder.isDirectory()).map(({ name }) => name);
}
/* What is wrong with the files of a language */
export function getProblems(language) {
  const problems = [];
  for (const [page, english] of Object.entries(getEnglish())) {
    const texts = readJSON(`${source}/${language}/${page}.json`);
    const add = (key, problem) => problems.push(`${language}/${page}.json, ${key}: ${problem}`);
    for (const key of Object.keys(texts)) if (!(key in english)) add(key, "unknown");
    for (const [key, text] of Object.entries(english)) {
      if (!texts[key]) add(key, "missing");
      else if (getPlaceholders(texts[key]) != getPlaceholders(text)) add(key, "other placeholders");
      else if (!isNested(texts[key])) add(key, "tags in the wrong order");
    }
  }
  return problems;
}
function getPlaceholders(text) {
  return (text.match(/<[^>]*>|\{\w*\}/g) || []).sort().join();
}
function isNested(text) {
  const open = [];
  for (const [, end, number, isEmpty] of text.matchAll(/<(\/?)(\d+)(\/?)>/g))
    if (end) {
      if (open.pop() != number) return false;
    } else if (!isEmpty) open.push(number);
  return !open.length;
}

/* getText("key", "English") */
function readScript(code, name) {
  const texts = [...code.matchAll(/getText\(\s*"([\w-]+)",\s*"((?:[^"\\]|\\.)*)"/g)];
  const all = code.match(/getText\((?!"sound-" \+)/g) || [];
  if (texts.length != all.length) throw new Error("A text can't be found in " + name);
  return texts.map(([, key, text]) => [key, JSON.parse(`"${text}"`)]);
}
/* data-text="key" is for what's inside of an element, and data-text-title="key" for its
title, and so on */
function readHTML(html) {
  const texts = [];
  for (const el of parse(html)) {
    const { "data-text": key } = el.attributes;
    if (key) texts.push([key, getContent(el)]);
    for (const [name, key] of Object.entries(el.attributes))
      if (name.startsWith("data-text-")) texts.push([key, el.attributes[name.slice(10)]]);
  }
  return texts;
}
/* With numbers for the elements inside, in the same way as in texts.ts */
function getContent(el) {
  let count = 0;
  const getInner = ({ children }) =>
    children.map((child) => {
      if (typeof child == "string") return child;
      const { name, attributes } = child;
      const number = count++;
      const isOpaque = "data-text" in attributes || attributes.translate == "no" || /^(svg|select)$/.test(name);
      return isOpaque || !child.children.length
        ? `<${number}/>`
        : `<${number}>${getInner(child)}</${number}>`;
    }).join("");
  return getInner(el).replace(/\s+/g, " ").trim();
}
/* Enough for our own pages. Returns all elements. */
function parse(html) {
  const elements = [];
  const open = [{ children: [] }];
  const pattern = /<!--[^]*?-->|<!DOCTYPE.*?>|<(\/?)([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|[^<]+/g;
  for (const [text, end, name, attributes, isEmpty] of html.matchAll(pattern)) {
    if (/&\w+;/.test(text)) throw new Error("Not supported: " + text.trim());
    if (end) {
      if (open.pop().name != name) throw new Error("Wrong order at " + text);
    } else if (name) {
      const pairs = [...attributes.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)];
      const el = {
        name,
        attributes: Object.fromEntries(pairs.map(([, key, value = ""]) => [key, value])),
        children: [],
      };
      elements.push(el);
      open.at(-1).children.push(el);
      if (!isEmpty) open.push(el);
    } else if (!text.startsWith("<!")) open.at(-1).children.push(text);
  }
  return elements;
}
