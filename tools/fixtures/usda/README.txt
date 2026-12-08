Small samples in the shape of USDA FoodData Central's bulk JSON downloads (https://fdc.nal.usda.gov/download-datasets),
for tools/test-food-units.cjs, which runs tools/build-usda-foods.cjs's buildFoods on them.

sr-legacy-sample.json: four foods cut down from FoodData_Central_sr_legacy_food_json_2018-04.json (2026-12-08): only
the nutrients the app reads (208, 203, 204, 205, 291, 268) and the portions, values as published. "Infant formula,
sample" is made up, to test that baby foods are left out.
foundation-sample.json: two foods cut down from FoodData_Central_foundation_food_json_2026-10-29.json, one changed on
purpose: "Egg, whole, raw, frozen, pasteurized" keeps only Atwater energy (958) so the fallback is tested.

USDA FoodData Central data is in the public domain (CC0 1.0).
