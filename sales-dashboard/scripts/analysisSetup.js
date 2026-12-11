(function attachAnalysisSetup(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.SalesPulseAnalysisSetup = api;
})(typeof window !== "undefined" ? window : globalThis, function createAnalysisSetupApi() {
  "use strict";

  const DOMAIN_SIGNALS = Object.freeze({
    sales: {
      label: "Sales",
      signals: {
        revenue: ["revenue", "sales", "amount", "pendapatan", "penjualan", "omzet"],
        orders: ["order", "transaction", "invoice", "transaksi", "pesanan"],
        product: ["product", "sku", "item", "produk", "kategori"],
        territory: ["region", "territory", "wilayah", "salesperson", "sales_rep"],
      },
      metricRoles: ["revenue", "sales", "amount", "transactions", "orders", "quantity", "qty", "profit"],
      metricLabels: { revenue: "Revenue", sales: "Sales", amount: "Sales amount", transactions: "Transactions", orders: "Orders", quantity: "Quantity", qty: "Quantity", profit: "Profit" },
      kpis: ["Revenue", "Transactions", "Average order value (when a valid transaction count exists)"],
    },
    marketing: {
      label: "Marketing",
      signals: {
        campaign: ["campaign", "ad_group", "advertising", "kampanye"],
        reach: ["impression", "reach", "jangkauan"],
        engagement: ["click", "ctr", "cpc", "cpm", "engagement"],
        conversion: ["conversion", "lead", "acquisition", "konversi"],
        spend: ["ad_spend", "spend", "media_cost", "budget", "biaya_iklan"],
      },
      metricRoles: ["impressions", "impression", "reach", "clicks", "click", "conversions", "conversion", "leads", "spend", "cost", "budget"],
      metricLabels: { impressions: "Impressions", impression: "Impressions", reach: "Reach", clicks: "Clicks", click: "Clicks", conversions: "Conversions", conversion: "Conversions", leads: "Leads", spend: "Ad spend", cost: "Cost", budget: "Budget" },
      kpis: ["Impressions", "Clicks", "Conversions", "Spend", "Click-through rate (when clicks and impressions exist)"],
    },
    content: {
      label: "Content",
      signals: {
        content: ["content", "title", "headline", "article", "post", "artikel", "konten"],
        reach: ["view", "reach", "impression", "tayangan"],
        engagement: ["like", "comment", "share", "engagement", "interaksi"],
        channel: ["platform", "channel", "publisher", "platform_name"],
      },
      metricRoles: ["views", "view", "reach", "impressions", "likes", "comments", "shares", "engagement"],
      metricLabels: { views: "Views", view: "Views", reach: "Reach", impressions: "Impressions", likes: "Likes", comments: "Comments", shares: "Shares", engagement: "Engagement" },
      kpis: ["Views or reach", "Engagement", "Engagement rate (when views and interactions exist)"],
    },
  });

  const DATE_NAMES = ["date", "day", "month", "year", "published_at", "publication_date", "tanggal", "waktu", "time"];
  const DOMAIN_NAMES = Object.keys(DOMAIN_SIGNALS);

  function normalize(value) {
    return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  }

  function getSchema(model) {
    return Array.isArray(model?.schema) ? model.schema : [];
  }

  function fieldsFor(model) {
    const schema = getSchema(model);
    const dates = schema.filter(column => column.dataType === "date" || DATE_NAMES.some(name => normalize(column.originalName).includes(name)));
    const measures = schema.filter(column => column.dataType === "integer" || column.dataType === "decimal");
    const dimensions = schema.filter(column => column.dataType === "string" && !dates.includes(column));
    return { schema, dates, measures, dimensions };
  }

  function scoreDomain(model, domain) {
    const names = getSchema(model).map(column => normalize(column.originalName));
    const signalGroups = DOMAIN_SIGNALS[domain].signals;
    let score = 0;
    const matched = [];
    for (const [role, aliases] of Object.entries(signalGroups)) {
      const column = names.find(name => aliases.some(alias => name === alias || name.includes(alias)));
      if (column) {
        score += role === "revenue" || role === "campaign" || role === "content" ? 3 : 1;
        matched.push(role);
      }
    }
    return { score, matched };
  }

  function bestColumn(schema, aliases, allowed = () => true) {
    for (const alias of aliases) {
      const found = schema.find(column => allowed(column) && normalize(column.originalName) === alias);
      if (found) return found.originalName;
    }
    for (const alias of aliases) {
      const found = schema.find(column => allowed(column) && normalize(column.originalName).includes(alias));
      if (found) return found.originalName;
    }
    return "";
  }

  function detectDomain(model) {
    const scores = DOMAIN_NAMES.map(domain => ({ domain, ...scoreDomain(model, domain) }))
      .sort((a, b) => b.score - a.score);
    const first = scores[0];
    const second = scores[1];
    const domain = first?.score ? first.domain : "general";
    const confidence = !first?.score ? "low" : first.score >= 4 && first.score - second.score >= 2 ? "high" : first.score >= 2 ? "medium" : "low";
    return {
      domain,
      label: DOMAIN_SIGNALS[domain]?.label || "General",
      confidence,
      scores: Object.fromEntries(scores.map(item => [item.domain, item.score])),
      matchedSignals: first?.matched || [],
    };
  }

  function metricCandidates(schema, domain) {
    const config = DOMAIN_SIGNALS[domain];
    if (!config) return [];
    const measures = schema.filter(column => column.dataType === "integer" || column.dataType === "decimal");
    const ranked = measures.map((column, index) => {
      const normalized = normalize(column.originalName);
      const roleIndex = config.metricRoles.findIndex(role => normalized === role || normalized.includes(role));
      return { name: column.originalName, label: roleIndex >= 0 ? config.metricLabels[config.metricRoles[roleIndex]] : column.originalName, rank: roleIndex < 0 ? 1000 + index : roleIndex };
    }).sort((a, b) => a.rank - b.rank);
    return ranked.map(({ name, label }) => ({ name, label }));
  }

  function suggestProfile(model, domainOverride = null) {
    const detected = detectDomain(model);
    const domain = DOMAIN_NAMES.includes(domainOverride) ? domainOverride : detected.domain;
    const config = DOMAIN_SIGNALS[domain] || null;
    const { schema, dates, dimensions } = fieldsFor(model);
    const metrics = config ? metricCandidates(schema, domain) : [];
    const dateAliases = domain === "content" ? ["published_at", "publication_date", "date", "tanggal"] : DATE_NAMES;
    return {
      domain,
      label: config?.label || "General",
      detectedDomain: detected.domain,
      confidence: detected.confidence,
      matchedSignals: domain === detected.domain ? detected.matchedSignals : scoreDomain(model, domain).matched,
      metrics,
      suggestedMetric: metrics[0]?.name || "",
      dates: dates.map(column => column.originalName),
      suggestedDate: bestColumn(schema, dateAliases, column => dates.includes(column)),
      dimensions: dimensions.map(column => column.originalName),
      suggestedDimension: dimensions[0]?.originalName || "",
      suggestedKpis: config?.kpis || [],
      requiresSalesRevenue: domain === "sales",
    };
  }

  function createAnalysisSetup(model, options = {}) {
    const mode = options.mode === "guided" ? "guided" : "automatic";
    const requestedDomain = options.domain;
    const domain = mode === "guided" && DOMAIN_NAMES.includes(requestedDomain)
      ? requestedDomain
      : suggestProfile(model).domain;
    const profile = suggestProfile(model, domain);
    const metricColumn = mode === "guided" ? String(options.metricColumn || "") : profile.suggestedMetric;
    const dateColumn = mode === "guided" ? String(options.dateColumn || "") : profile.suggestedDate;
    const breakdownColumn = mode === "guided" ? String(options.breakdownColumn || "") : profile.suggestedDimension;
    const schemaNames = new Set(profile.metrics.map(item => item.name));
    const errors = [];
    if (mode === "guided" && !DOMAIN_NAMES.includes(requestedDomain)) errors.push({ code: "INVALID_DOMAIN", message: "Choose Sales, Marketing, or Content for guided setup." });
    if (mode === "automatic" && domain === "general") errors.push({ code: "NO_DOMAIN_MATCH", message: "Automatic setup could not identify Sales, Marketing, or Content. Switch to Guided and choose a domain." });
    if (!profile.metrics.length) errors.push({ code: "NO_NUMERIC_MEASURE", message: "No numeric measure is available for this domain. Add or map a numeric column before saving setup." });
    if (metricColumn && !schemaNames.has(metricColumn)) errors.push({ code: "INVALID_METRIC", message: "Choose a numeric column available in this dataset." });
    if (mode === "guided" && !metricColumn) errors.push({ code: "MISSING_METRIC", message: "Choose a numeric measure to continue." });
    if (dateColumn && !profile.dates.includes(dateColumn)) errors.push({ code: "INVALID_DATE", message: "Choose a date-like column available in this dataset." });
    if (breakdownColumn && !profile.dimensions.includes(breakdownColumn)) errors.push({ code: "INVALID_DIMENSION", message: "Choose a text column available in this dataset." });
    return {
      mode,
      domain,
      domainLabel: profile.label,
      confidence: profile.confidence,
      metricColumn,
      dateColumn,
      breakdownColumn,
      suggestedKpis: profile.suggestedKpis,
      matchedSignals: profile.matchedSignals,
      errors,
      valid: errors.length === 0,
      datasetId: model?.datasetId || null,
    };
  }

  return { DOMAIN_NAMES, DOMAIN_SIGNALS, normalize, fieldsFor, detectDomain, suggestProfile, createAnalysisSetup };
});
