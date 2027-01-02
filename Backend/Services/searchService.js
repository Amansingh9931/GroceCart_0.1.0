import { cacheGet } from "./cacheService.js";

export const CATALOGUE_CACHE_KEY = "catalogue:mongodb-products:v1";

const SYNONYMS = {
  atta: ["wheat flour", "gehu ka atta"],
  "wheat flour": ["atta", "gehu ka atta"],
  "gehu ka atta": ["atta", "wheat flour"],
  curd: ["yogurt", "dahi"],
  yogurt: ["curd", "dahi"],
  dahi: ["curd", "yogurt"],
  flour: ["atta", "wheat flour"],
};

export const normalizeSearchTerm = (value = "") =>
  String(value).toLowerCase().trim()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const phraseVariants = (query) => {
  const normalized = normalizeSearchTerm(query);
  if (!normalized) return [];
  const variants = [normalized];
  for (const [phrase, alternatives] of Object.entries(SYNONYMS)) {
    if (normalized === phrase) variants.push(...alternatives);
  }
  return [...new Set(variants)];
};

export const expandSearchTerms = (query) => {
  const normalized = normalizeSearchTerm(query);
  if (!normalized) return [];
  return [
    ...new Set(normalized.split(/\s+/).flatMap((term) => [term, ...(SYNONYMS[term] || [])])),
  ];
};

export const buildMongoSearchFilters = (params = {}) => {
  const query = {};
  const category = String(params.category || "").trim();
  const minPrice = String(params.minPrice ?? "").trim();
  const maxPrice = String(params.maxPrice ?? "").trim();
  const inStock = String(params.inStock ?? "true").toLowerCase() !== "false";
  if (category) query.category = new RegExp(`^${escapeRegex(category)}$`, "i");
  if (inStock) query.stock = { $gt: 0 };
  const price = {};
  if (minPrice !== "" && Number.isFinite(Number(minPrice)) && Number(minPrice) >= 0) price.$gte = Number(minPrice);
  if (maxPrice !== "" && Number.isFinite(Number(maxPrice)) && Number(maxPrice) >= 0) price.$lte = Number(maxPrice);
  if (Object.keys(price).length) query.price = price;
  return query;
};

export const editDistance = (left, right) => {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1)
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
};

const typoAllowance = (word) => {
  if (word.length <= 4) return 0;
  if (word.length <= 7) return 1;
  return 2;
};

const words = (value) => normalizeSearchTerm(value).split(/\s+/).filter(Boolean);

const wordMatch = (term, haystack) => {
  const termWords = words(term);
  const haystackWords = words(haystack);
  return termWords.every((termWord) =>
    haystackWords.some((candidate) => {
      if (candidate === termWord) return true;
      if (termWord.length >= 3 && candidate.startsWith(termWord)) return true;
      const allowed = typoAllowance(termWord);
      return allowed > 0 && editDistance(termWord, candidate) <= allowed;
    })
  );
};

const fuzzyMatch = (term, haystack) => {
  const termWords = words(term);
  const haystackWords = words(haystack);
  let typoFound = false;
  const allMatch = termWords.every((termWord) => {
    const exact = haystackWords.some((candidate) => candidate === termWord || candidate.startsWith(termWord));
    if (exact) return true;
    const typo = haystackWords.some((candidate) =>
      typoAllowance(termWord) > 0 &&
      editDistance(termWord, candidate) <= typoAllowance(termWord)
    );
    if (typo) typoFound = true;
    return typo;
  });
  return allMatch && typoFound;
};

const rankProduct = (query, product) => {
  const normalizedQuery = normalizeSearchTerm(query);
  const name = normalizeSearchTerm(product.name);
  const description = normalizeSearchTerm(product.description);
  const category = normalizeSearchTerm([product.category, product.subCategory].filter(Boolean).join(" "));
  const keywords = normalizeSearchTerm((product.searchKeywords || []).join(" "));
  if (!normalizedQuery) return 0;

  const variants = phraseVariants(normalizedQuery);
  const exactName = variants.some((variant) => name === variant);
  const prefixName = variants.some((variant) => name.startsWith(variant));
  const synonym = variants.some((variant) => variant !== normalizedQuery && wordMatch(variant, name));
  const typo = variants.some((variant) => fuzzyMatch(variant, name));
  const categoryMatch = variants.some((variant) => wordMatch(variant, category));
  const descriptionMatch = variants.some((variant) => wordMatch(variant, `${description} ${keywords}`));
  if (exactName) return 100;
  if (prefixName) return 80;
  if (synonym) return 70;
  if (typo) return 60;
  if (categoryMatch) return 40;
  if (descriptionMatch) return 20;
  return 0;
};

const matchesAllQueryWords = (query, product) => {
  const normalizedQuery = normalizeSearchTerm(query);
  if (!normalizedQuery) return true;
  const queryWords = normalizedQuery.split(/\s+/);
  const searchable = normalizeSearchTerm([
    product.name,
    product.description,
    product.category,
    product.subCategory,
    ...(product.searchKeywords || []),
  ].join(" "));
  const variants = phraseVariants(normalizedQuery);
  if (variants.some((variant) => wordMatch(variant, searchable))) return true;
  return queryWords.every((term) =>
    wordMatch(term, searchable) || (SYNONYMS[term] || []).some((variant) => wordMatch(variant, searchable))
  );
};

export const fuzzyScore = (query, product) => rankProduct(query, product);

export const searchCachedCatalogue = async ({ query = "", filters = {}, page = 1, limit = 24, sortBy = "featured", catalogue: providedCatalogue }) => {
  const catalogue = providedCatalogue || await cacheGet(CATALOGUE_CACHE_KEY);
  if (!catalogue) return null;
  const normalizedQuery = normalizeSearchTerm(query);
  const filtered = catalogue.filter((product) => {
    if (String(filters.inStock ?? "true").toLowerCase() === "true" && !(Number(product.stock) > 0)) return false;
    if (filters.category && normalizeSearchTerm(product.category) !== normalizeSearchTerm(filters.category)) return false;
    if (filters.minPrice !== undefined && filters.minPrice !== "" && Number(product.price) < Number(filters.minPrice)) return false;
    if (filters.maxPrice !== undefined && filters.maxPrice !== "" && Number(product.price) > Number(filters.maxPrice)) return false;
    return !normalizedQuery || matchesAllQueryWords(normalizedQuery, product);
  });
  const sorters = {
    "price-low": (a, b) => Number(a.price) - Number(b.price),
    "price-high": (a, b) => Number(b.price) - Number(a.price),
    name: (a, b) => String(a.name).localeCompare(String(b.name)),
  };
  const sorted = normalizedQuery && sortBy === "featured"
    ? filtered.sort((a, b) => rankProduct(normalizedQuery, b) - rankProduct(normalizedQuery, a))
    : filtered.sort(sorters[sortBy] || ((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
  const total = sorted.length;
  return {
    products: sorted.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  };
};
