// Original examples preserved from the PlateLens replay at 5d28be6.
export const scenarios = {
  vegan: {
    mode: "recipe",
    stations: [
      {
        name: "Ingredient Detection Agent",
        role: "Vision LLM reads the fridge photo",
        tool: "ExtractIngredientsTool → llama-3-2-90b-vision",
        out: {
          type: "chips",
          items: [
            "tomatoes",
            "spinach",
            "chickpeas",
            "red onion",
            "garlic",
            "lemon",
            "olive oil",
            "bell pepper",
            "carrots",
            "cucumber",
            "tofu",
            "basil",
          ],
        },
      },
      {
        name: "Dietary Filter Agent",
        role: "Removes anything not vegan-safe",
        tool: "DietaryFilterTool → granite-4-h-small",
        out: {
          type: "filter",
          kept: [
            "tomatoes",
            "spinach",
            "chickpeas",
            "red onion",
            "garlic",
            "lemon",
            "olive oil",
            "bell pepper",
            "carrots",
            "cucumber",
            "tofu",
            "basil",
          ],
          removed: [],
        },
      },
      {
        name: "Recipe Suggestion Agent",
        role: "Builds recipes from what survived the filter",
        tool: "output_pydantic = RecipeSuggestionOutput",
        out: {
          type: "note",
          text: "Generated 3 vegan recipes with calorie estimates →",
        },
      },
    ],
    recipes: [
      {
        cal: "410 kcal",
        name: "Chickpea & Spinach Stew",
        ings: [
          "chickpeas",
          "spinach",
          "tomatoes",
          "red onion",
          "garlic",
          "olive oil",
        ],
        steps:
          "Sauté onion and garlic, add tomatoes and chickpeas, simmer 15 min, fold in spinach.",
      },
      {
        cal: "320 kcal",
        name: "Crisp Tofu Garden Bowl",
        ings: ["tofu", "cucumber", "carrots", "bell pepper", "lemon", "basil"],
        steps:
          "Pan-crisp tofu, toss raw veg with lemon and basil, combine and dress with olive oil.",
      },
      {
        cal: "260 kcal",
        name: "Roasted Pepper & Carrot Medley",
        ings: ["bell pepper", "carrots", "red onion", "garlic", "olive oil"],
        steps:
          "Toss vegetables in oil and garlic, roast at 200°C for 25 min until caramelized.",
      },
    ],
  },
  keto: {
    mode: "recipe",
    stations: [
      {
        name: "Ingredient Detection Agent",
        role: "Vision LLM reads the fridge photo",
        tool: "ExtractIngredientsTool → llama-3-2-90b-vision",
        out: {
          type: "chips",
          items: [
            "eggs",
            "avocado",
            "spinach",
            "chicken breast",
            "cheddar",
            "tomatoes",
            "bread",
            "rice",
            "olive oil",
            "butter",
            "bell pepper",
          ],
        },
      },
      {
        name: "Dietary Filter Agent",
        role: "Removes high-carb items for keto",
        tool: "DietaryFilterTool → granite-4-h-small",
        out: {
          type: "filter",
          kept: [
            "eggs",
            "avocado",
            "spinach",
            "chicken breast",
            "cheddar",
            "tomatoes",
            "olive oil",
            "butter",
            "bell pepper",
          ],
          removed: ["bread", "rice"],
        },
      },
      {
        name: "Recipe Suggestion Agent",
        role: "Builds keto recipes from what survived",
        tool: "output_pydantic = RecipeSuggestionOutput",
        out: {
          type: "note",
          text: "Generated 3 keto recipes with calorie estimates →",
        },
      },
    ],
    recipes: [
      {
        cal: "480 kcal",
        name: "Avocado Baked Eggs",
        ings: ["avocado", "eggs", "cheddar", "olive oil"],
        steps:
          "Halve avocado, crack an egg into each, top with cheddar, bake 15 min at 200°C.",
      },
      {
        cal: "520 kcal",
        name: "Pan-Seared Chicken & Greens",
        ings: ["chicken breast", "spinach", "butter", "garlic"],
        steps:
          "Sear chicken in butter, rest, wilt spinach in the same pan with garlic.",
      },
      {
        cal: "300 kcal",
        name: "Cheese & Pepper Egg Cups",
        ings: ["eggs", "bell pepper", "cheddar", "tomatoes"],
        steps:
          "Whisk eggs with diced pepper and tomato, pour into muffin tin, top with cheese, bake 18 min.",
      },
    ],
  },
  analysis: {
    mode: "analysis",
    stations: [
      {
        name: "Nutrient Analysis Agent",
        role: "Vision LLM identifies the dish and estimates nutrition",
        tool: "NutrientAnalysisTool → llama-3-2-90b-vision",
        out: {
          type: "note",
          text: "Identified grilled salmon with asparagus and quinoa →",
        },
      },
    ],
    analysis: {
      dish: "Grilled Salmon with Asparagus & Quinoa",
      portion: "Approx. 1 plate · 380g",
      calories: 620,
      macros: [
        { v: "42g", l: "Protein" },
        { v: "38g", l: "Carbs" },
        { v: "28g", l: "Fats" },
      ],
      vitamins: [
        ["Vitamin D", "85% DV"],
        ["Vitamin B12", "120% DV"],
        ["Vitamin C", "22% DV"],
      ],
      minerals: [
        ["Omega-3", "2.1 g"],
        ["Iron", "15% DV"],
        ["Potassium", "980 mg"],
      ],
      health:
        "A well-balanced, nutrient-dense plate. High-quality protein and omega-3 from the salmon support muscle and heart health, while quinoa adds complete protein and fiber. Sodium looks moderate — keep added salt light to keep this in the healthy range.",
    },
  },
};
