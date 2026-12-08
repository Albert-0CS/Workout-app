Answers from Open Food Facts, for tools/test-food-search.cjs (2e). Never fetched by a test.

Captured from the live service on 2026-12-05 with a few manual requests, then trimmed to the nutrients the app reads:
- v2-product-nutella.json: GET /api/v2/product/3017620422003.json?fields=... (an EU label, per 100 g, no serving).
- v2-product-cheerios.json: GET /api/v2/product/0016000275287.json?fields=... (a US label entered per 39 g serving;
  its carbohydrates include the fibre: 140 kcal against 4 x 5 + 4 x 29 + 9 x 2.5 = 158.5 counted with fibre at 4).
- v36-product-cheerios.json: the same product from /api/v3.6/product/..., where nutriments is empty and the values are
  in nutrition.aggregated_set.nutrients.<name>.value.
- search-oat-milk.json: GET /cgi/search.pl?search_terms=oat%20milk&...&page_size=4 (the first 3 products kept). Drinks
  with an empty product_quantity_unit: the base unit comes from serving_size ("100 ml").

Written from the spec ("Nutrition - Food Database and Barcode", verified there on 2026-12-02), not captured:
- v2-not-found.json: the body of the HTTP 404 an unknown code gets.
- v2-product-carbs-total.json: a US product with both "carbohydrates" (net, without fibre) and "carbohydrates-total"
  (fibre included), the shape the 2026-12-08 review described (D135). Made up: two live requests for a real one got 503.
  Its numbers fit only with the fibre apart: 4 x 10 + 4 x 50 + 2 x 25 + 9 x 2.5 = 312.5 kcal against 325.

The data is from Open Food Facts (openfoodfacts.org), available under the Open Database License.
