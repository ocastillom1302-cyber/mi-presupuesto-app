// Vercel Serverless Function — Sodimac Price Search Proxy
// This function fetches search results from Sodimac.cl and extracts product data.

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { query } = req.query;

  if (!query || query.trim().length < 2) {
    return res.status(400).json({ error: 'Parámetro "query" requerido (mínimo 2 caracteres)' });
  }

  try {
    const searchUrl = `https://www.sodimac.cl/sodimac-cl/buscar?Ntt=${encodeURIComponent(query)}`;

    const response = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-CL,es;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Cache-Control': 'no-cache',
      },
    });

    if (!response.ok) {
      return res.status(502).json({ error: `Sodimac respondió con status ${response.status}` });
    }

    const html = await response.text();

    // Extract product data from the page's embedded JSON state
    const products = extractProducts(html);

    return res.status(200).json({
      query,
      total: products.length,
      products: products.slice(0, 20), // Max 20 results
    });
  } catch (error) {
    console.error('Sodimac search error:', error);
    return res.status(500).json({ error: 'Error al buscar en Sodimac: ' + error.message });
  }
}

function extractProducts(html) {
  const products = [];

  try {
    // Method 1: Try to find __NEXT_DATA__ JSON (Next.js apps embed data here)
    const nextDataMatch = html.match(/<script\s+id="__NEXT_DATA__"\s+type="application\/json">([\s\S]*?)<\/script>/);
    if (nextDataMatch) {
      const nextData = JSON.parse(nextDataMatch[1]);
      const searchResults = findProductsInObject(nextData);
      if (searchResults.length > 0) {
        return searchResults;
      }
    }

    // Method 2: Try to find product data in any embedded JSON
    const jsonScripts = html.match(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g) || [];
    for (const script of jsonScripts) {
      const jsonContent = script.replace(/<script[^>]*>/, '').replace(/<\/script>/, '');
      try {
        const data = JSON.parse(jsonContent);
        const found = findProductsInObject(data);
        if (found.length > 0) return found;
      } catch (e) {
        // Skip invalid JSON
      }
    }

    // Method 3: Try to extract from window.__STATE__ or similar
    const stateMatch = html.match(/window\.__(?:STATE|INITIAL_STATE|PRELOADED_STATE)__\s*=\s*({[\s\S]*?});?\s*<\/script>/);
    if (stateMatch) {
      try {
        const stateData = JSON.parse(stateMatch[1]);
        const found = findProductsInObject(stateData);
        if (found.length > 0) return found;
      } catch (e) {
        // Skip
      }
    }

    // Method 4: Regex fallback — extract individual product blocks from HTML
    // Sodimac product cards typically contain data attributes or structured markup
    const priceRegex = /data-product-price="(\d+)"/g;
    const nameRegex = /data-product-name="([^"]+)"/g;
    const skuRegex = /data-product-sku="([^"]+)"/g;

    let priceMatch, nameMatch, skuMatch;
    const prices = [];
    const names = [];
    const skus = [];

    while ((priceMatch = priceRegex.exec(html)) !== null) prices.push(priceMatch[1]);
    while ((nameMatch = nameRegex.exec(html)) !== null) names.push(nameMatch[1]);
    while ((skuMatch = skuRegex.exec(html)) !== null) skus.push(skuMatch[1]);

    for (let i = 0; i < names.length; i++) {
      products.push({
        name: names[i] || 'Sin nombre',
        price: parseInt(prices[i]) || 0,
        sku: skus[i] || '',
        brand: '',
        image: '',
        url: skus[i] ? `https://www.sodimac.cl/sodimac-cl/product/${skus[i]}` : '',
      });
    }

    // Method 5: Look for structured product info in JSON-LD
    const jsonLdMatches = html.match(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [];
    for (const script of jsonLdMatches) {
      const jsonContent = script.replace(/<script[^>]*>/, '').replace(/<\/script>/, '');
      try {
        const data = JSON.parse(jsonContent);
        if (data['@type'] === 'Product' || (Array.isArray(data) && data[0]?.['@type'] === 'Product')) {
          const items = Array.isArray(data) ? data : [data];
          for (const item of items) {
            if (item['@type'] === 'Product') {
              products.push({
                name: item.name || 'Sin nombre',
                price: item.offers?.price || item.offers?.lowPrice || 0,
                sku: item.sku || '',
                brand: item.brand?.name || '',
                image: item.image || '',
                url: item.url || '',
              });
            }
          }
        }
      } catch (e) {
        // Skip
      }
    }

  } catch (error) {
    console.error('Error extracting products:', error);
  }

  return products;
}

function findProductsInObject(obj, depth = 0) {
  if (depth > 10 || !obj || typeof obj !== 'object') return [];

  const products = [];

  // Check if this object looks like a product
  if (obj.displayName && (obj.prices || obj.price)) {
    products.push({
      name: obj.displayName || obj.name || obj.title || 'Sin nombre',
      price: extractPrice(obj),
      sku: obj.skuId || obj.productId || obj.id || '',
      brand: obj.brand || obj.brandName || '',
      image: obj.mediaUrl || obj.imageUrl || obj.image || '',
      url: obj.url || obj.pdpUrl || '',
    });
    return products;
  }

  // Check if this is an array of products
  if (Array.isArray(obj)) {
    for (const item of obj) {
      if (item && typeof item === 'object' && (item.displayName || item.name) && (item.prices || item.price || item.priceList)) {
        products.push({
          name: item.displayName || item.name || item.title || 'Sin nombre',
          price: extractPrice(item),
          sku: item.skuId || item.productId || item.id || '',
          brand: item.brand || item.brandName || '',
          image: item.mediaUrl || item.imageUrl || item.image || '',
          url: item.url || item.pdpUrl || '',
        });
      }
    }
    if (products.length > 0) return products;
  }

  // Recurse into child objects
  for (const key of Object.keys(obj)) {
    if (['results', 'products', 'items', 'searchResults', 'productList', 'data', 'props', 'pageProps', 'state', 'search'].includes(key)) {
      const found = findProductsInObject(obj[key], depth + 1);
      if (found.length > 0) return found;
    }
  }

  // Broader search
  for (const key of Object.keys(obj)) {
    if (typeof obj[key] === 'object') {
      const found = findProductsInObject(obj[key], depth + 1);
      if (found.length > 0) return found;
    }
  }

  return products;
}

function extractPrice(item) {
  if (typeof item.price === 'number') return item.price;
  if (item.prices) {
    if (Array.isArray(item.prices)) {
      const normalPrice = item.prices.find(p => p.type === 'normalPrice' || p.type === 'internetPrice' || p.label === 'Normal');
      if (normalPrice) return normalPrice.price || normalPrice.value || 0;
      if (item.prices[0]) return item.prices[0].price || item.prices[0].value || 0;
    }
    if (typeof item.prices === 'object') {
      return item.prices.normalPrice || item.prices.internetPrice || item.prices.listPrice || 0;
    }
  }
  if (item.priceList) {
    return item.priceList.normalPrice || item.priceList.price || 0;
  }
  return 0;
}
