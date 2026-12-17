export const siteName = "Wraeforge for PoE2";
export const repo = "https://github.com/janhoff2000/wraeforge";

export const guides = [
  {
    path: "/poe2-build-optimizer/",
    title: "PoE2 build optimizer",
    description:
      "Compare passive paths and support gems against your current Path of Exile 2 build. Review ranked changes in Wraeforge before applying them.",
    image: "/optimize.webp",
    alt: "Wraeforge’s support gem optimizer configured for Parry",
    steps: [
      [
        "Set a baseline",
        "Open your PoB build and duplicate the current variant. In Configuration, set the buffs and encounter conditions you expect to have. Keep those settings the same while comparing plans.",
      ],
      [
        "Pick one goal",
        "In Optimize, choose the skill and stat you want to improve. For example, use average hit for Worldcutter. Compare the ranked support plans with your current setup, then check what you could gain by changing your passive path instead.",
      ],
      [
        "Check the trade-offs",
        "Review the proposed changes before applying a plan to the copy. A higher average hit can come with lower attack speed. Compare total damage and defences with your starting variant before spending currency.",
      ],
    ],
  },
  {
    path: "/poe2-passive-tree-planner/",
    title: "PoE2 passive tree planner",
    description:
      "Preview passive node effects, plan separate weapon sets and compare paths for your Path of Exile 2 character in Wraeforge.",
    image: "/tree.webp",
    alt: "The allocated passive tree of a level 61 Duelist",
    steps: [
      [
        "Start from your character",
        "Open a build code or save and choose Tree. Select the weapon set you want to plan for. Search for a passive by name and hover over the node to preview its effect on your character.",
      ],
      [
        "Compare the whole route",
        "If you have three points to spend, try a nearby damage cluster first. Record the change to your main skill, undo the allocations and try a route toward a larger notable. Count the connecting nodes in both paths.",
      ],
      [
        "Keep a leveling plan",
        "Save the route you prefer in a variant. Duplicate it for your next leveling milestone so you can plan future points without losing the tree you use today.",
      ],
    ],
  },
  {
    path: "/path-of-building-alternative/",
    title: "A Path of Building alternative for PoE2",
    description:
      "Open PoB saves, links and build codes in Wraeforge for Windows. Keep the Path of Building Community calculation engine and try a different planning workflow.",
    image: "/home.webp",
    alt: "Wraeforge overview of a Duelist’s equipment, skills, key passives and character stats",
    steps: [
      [
        "Bring your existing build",
        "Wraeforge includes the Path of Building Community engine for Path of Exile 2. You can install Wraeforge on 64-bit Windows without a separate PoB installation. Choose Open build and select your save, paste a code or import a link.",
      ],
      [
        "Try an upgrade safely",
        "Wraeforge saves edits separately from the original PoB file. Duplicate your current variant, paste an item from the game and compare the stats. Check that the selected skill, buffs and enemy settings match when comparing with PoB.",
      ],
      [
        "Share the result",
        "Use Export build to share a PoB code or link. For a leveling guide, assign level ranges to compatible variants and export a .build file to the PoE2 planner folder.",
      ],
    ],
  },
  {
    path: "/poe2-mcp-server/",
    title: "PoE2 MCP server for AI assistants",
    description:
      "Connect an MCP-compatible AI assistant to Wraeforge on Windows and ask about your saved Path of Exile 2 build using Path of Building calculations.",
    image: "/home.webp",
    alt: "A level 61 Duelist build with the gear and skill stats you can ask about",
    steps: [
      [
        "Connect your assistant",
        "Wraeforge includes a local Model Context Protocol (MCP) server. Save your character, open AI assistants in Wraeforge and follow the connection instructions for your MCP client. Use a client you trust with your build data.",
      ],
      [
        "Confirm the starting build",
        "Ask “Which saved build and variant are you looking at? Show my main skill, average hit and cold resistance.” Compare the response with Home before asking for changes.",
      ],
      [
        "Ask for a measured comparison",
        "Try “How can I raise cold resistance without losing Worldcutter damage? Compare the current and proposed stats using Wraeforge.” Check the calculated values and item changes in the app before approving a save.",
      ],
    ],
  },
  {
    path: "/poe2-support-gem-optimizer/",
    title: "PoE2 support gem optimizer",
    description:
      "Rank support gem combinations for your PoE2 skill. Lock essential gems, limit tiers and compare proposed swaps in Wraeforge.",
    image: "/optimize.webp",
    alt: "Support gem search options including socket limits and gem tiers",
    steps: [
      [
        "Choose the skill you actually use",
        "Open Optimize and select your main skill. For a Worldcutter build, start with average hit to see how individual hits change across support combinations.",
      ],
      [
        "Limit the search to usable gems",
        "Lock any support you need for the way the skill plays. Limit tiers to gems you can obtain and include Lineage gems only if you want to consider them.",
      ],
      [
        "Review each swap",
        "Compare the ranked plans with your equipped supports. If a plan replaces a gem you rely on, lock it and run the comparison again. Try your preferred combination in a duplicate variant and check resource costs before switching.",
      ],
    ],
  },
  {
    path: "/poe2-trade-search/",
    title: "How to find similar items on PoE2 Trade",
    description:
      "Start with an item in your build or another player’s gear. Wraeforge turns its stats into a search on the official Path of Exile 2 Trade site.",
    image: "/poe2-trade-search-filters.webp",
    alt: "Buy similar showing equipped helmet modifiers alongside search minimums and maximums, with a 10 Exalted Orb price cap",
    steps: [
      [
        "Pick an item and your league",
        "In Items, select a piece of equipped gear and click Buy similar. If you’re following another build, use Buy similar on the right side of Compare. Enter your league and choose which listings to include.",
      ],
      [
        "Choose how closely the gear should match",
        "Exact keeps the base and matches supported rolls, but allows extra modifiers. Similar allows other bases and lowers minimum rolls by 25%. It looks for at least two selected modifiers, or one if you select only one. For a unique item, Similar starts with its name.",
      ],
      [
        "Find a helmet within your budget",
        "Budget lowers minimum rolls by 40% and matches any one selected modifier. To find a helmet with at least 100 maximum Life, select only that modifier and set its minimum to 100. Adjust the 10 Exalted Orb cap, then choose Open trade search to view listings in your browser or Copy trade URL to share the search.",
      ],
    ],
  },
] as const;

export type Guide = (typeof guides)[number];
