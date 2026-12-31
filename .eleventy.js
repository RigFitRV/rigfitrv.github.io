module.exports = function(eleventyConfig) {
  // Pass static assets & Cloudflare _redirects straight through to _site
  eleventyConfig.addPassthroughCopy("_redirects");
  eleventyConfig.addPassthroughCopy("style.css");
  eleventyConfig.addPassthroughCopy("favicon.ico");
  eleventyConfig.addPassthroughCopy("favicon-16x16.png");
  eleventyConfig.addPassthroughCopy("favicon-32x32.png");
  eleventyConfig.addPassthroughCopy("favicon-48x48.png");
  eleventyConfig.addPassthroughCopy("favicon-96x96.png");
  eleventyConfig.addPassthroughCopy("robots.txt");
  eleventyConfig.addPassthroughCopy("manifest.webmanifest");
  eleventyConfig.addPassthroughCopy("sw.js");
  eleventyConfig.addPassthroughCopy("images");
  eleventyConfig.addPassthroughCopy("js");
  eleventyConfig.addPassthroughCopy("data");
  eleventyConfig.addPassthroughCopy("4e8b9c1a2f7d4039b6e5a1d8c3f20947.txt");



  // Ignore backend server files
  eleventyConfig.ignores.add("server.js");
  eleventyConfig.ignores.add("sever.js");

  // Look up product details by gearKey
  eleventyConfig.addFilter("getProduct", function(products, gearKey) {
    if (!products || !gearKey) return null;
    return products[gearKey] || null;
  });

  // Look up campground by id
  eleventyConfig.addFilter("findCampground", function(campgrounds, id) {
    if (!Array.isArray(campgrounds) || !id) return null;
    return campgrounds.find(c => c.id === id) || null;
  });

  // Unique states filter
  eleventyConfig.addFilter("uniqueStates", function(campgrounds) {
    if (!Array.isArray(campgrounds)) return [];
    const states = [...new Set(campgrounds.map(c => c.state).filter(Boolean))];
    return states.sort();
  });

  // Filter campgrounds by state
  eleventyConfig.addFilter("byState", function(campgrounds, stateCode) {
    if (!Array.isArray(campgrounds)) return [];
    return campgrounds.filter(c => c.state === stateCode);
  });

  // Lowercase string helper
  eleventyConfig.addFilter("lower", function(str) {
    return str ? String(str).toLowerCase() : "";
  });

  // Filter campgrounds by Haversine distance (whole miles)
  eleventyConfig.addFilter("nearbyCamps", function(campgrounds, currentCamp, limit = 2) {
    if (!Array.isArray(campgrounds) || !currentCamp || !currentCamp.lat || !currentCamp.lng) {
      return [];
    }
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 3958.8; // Earth radius in miles

    return campgrounds
      .filter((c) => c.id !== currentCamp.id && c.lat && c.lng)
      .map((c) => {
        const dLat = toRad(c.lat - currentCamp.lat);
        const dLng = toRad(c.lng - currentCamp.lng);
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(toRad(currentCamp.lat)) *
            Math.cos(toRad(c.lat)) *
            Math.sin(dLng / 2) *
            Math.sin(dLng / 2);
        const distanceMiles = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return { ...c, distanceMiles: Math.round(distanceMiles) };
      })
      .sort((a, b) => a.distanceMiles - b.distanceMiles)
      .slice(0, limit);
  });

  // Find regional hub guides featuring a specific campground ID
  eleventyConfig.addFilter("guidesForCamp", function(guides, campId) {
    if (!Array.isArray(guides) || !campId) return [];
    return guides.filter((g) => {
      const lists = [
        g.featuredCampgroundIds,
        g.featuredCampgrounds,
        g.campgrounds,
        g.campgroundIds,
        g.stops,
        g.featured
      ].filter(Array.isArray);

      return lists.some((arr) =>
        arr.some((item) => {
          if (typeof item === "string") return item === campId;
          if (item && typeof item === "object") {
            return item.id === campId || item.campgroundId === campId || item.slug === campId;
          }
          return false;
        })
      );
    });
  });

  // Sort campgrounds by updatedDate (or addedDate fallback), newest first
  eleventyConfig.addFilter("sortByRecency", function(campgrounds) {
    if (!Array.isArray(campgrounds)) return [];
    return [...campgrounds].sort((a, b) => {
      const dateA = new Date(a.updatedDate || a.addedDate || "1970-01-01");
      const dateB = new Date(b.updatedDate || b.addedDate || "1970-01-01");
      return dateB - dateA; // Newest added or updated first
    });
  });

  // Collection sorted by recency (updatedDate || addedDate)
  eleventyConfig.addCollection("campgroundsByRecency", function(collectionApi) {
    const campgrounds = collectionApi.getAll()[0]?.data?.campgrounds || [];
    return [...campgrounds].sort((a, b) => {
      const dateA = new Date(a.updatedDate || a.addedDate || "1970-01-01");
      const dateB = new Date(b.updatedDate || b.addedDate || "1970-01-01");
      return dateB - dateA;
    });
  });

  // Format YYYY-MM-DD as "Nov 2026" for the Updated freshness pill
  eleventyConfig.addFilter("shortMonthYear", function(dateStr) {
    if (!dateStr) return "";
    const [year, month] = dateStr.split("-");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${months[parseInt(month, 10) - 1]} ${year}`;
  });

  // Randomly shuffle an array
  eleventyConfig.addFilter("shuffle", function(array) {
    if (!Array.isArray(array)) return [];
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  });

  // Randomly select N products from products.json, optionally excluding already-pinned keys
  eleventyConfig.addFilter("randomProducts", function(products, count = 4, excludeKeys = []) {
    if (!products || typeof products !== "object") return [];
    const excluded = new Set(Array.isArray(excludeKeys) ? excludeKeys : []);
    const pool = Object.entries(products)
      .filter(([key, item]) => item && !excluded.has(key))
      .map(([key, item]) => ({ key, ...item }));

    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, count);
  });

    // Filter products by category (string or array of strings), shuffle, and limit
  eleventyConfig.addFilter("productsByCategory", function(products, category, limit = 1, excludeKeys = []) {
    if (!products || typeof products !== "object" || !category) return [];
    const targetCats = Array.isArray(category) ? category : [category];
    const excluded = new Set(Array.isArray(excludeKeys) ? excludeKeys : []);

    const matches = Object.entries(products)
      .filter(([key, item]) => {
        if (!item || excluded.has(key)) return false;
        const itemCats = Array.isArray(item.category) ? item.category : [item.category];
        return itemCats.some(c => targetCats.includes(c));
      })
      .map(([key, item]) => ({ key, ...item }));

    // Shuffle matches
    for (let i = matches.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [matches[i], matches[j]] = [matches[j], matches[i]];
    }

    return limit ? matches.slice(0, limit) : matches;
  });


  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "../data",
      output: "_site"
    },
    templateFormats: ["njk", "html", "md"],
    htmlTemplateEngine: "njk"
  };
};
