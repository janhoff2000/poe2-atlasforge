export const siteName = "Atlasforge for PoE2";
export const repo = "https://github.com/janhoff2000/poe2-atlasforge";

export const guides = [
  {
    path: "/poe2-build-optimizer/",
    title: "PoE2 build optimizer",
    description:
      "Compare passive paths and support gems against your current Path of Exile 2 build. Review ranked changes in Atlasforge before applying them.",
    image: "/optimize.webp",
    alt: "Atlasforge comparing three upgrade plans for Worldcutter by average hit",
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
      "Preview passive node effects, plan separate weapon sets and compare paths for your Path of Exile 2 character in Atlasforge.",
    image: "/tree.webp",
    alt: "The allocated passive tree of a level 50 Worldcutter Duelist",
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
      "Open PoB saves, links and build codes in Atlasforge for Windows. Keep the Path of Building Community calculation engine and try a different planning workflow.",
    image: "/home.webp",
    alt: "Atlasforge overview of a Duelist’s equipment, skills, key passives and character stats",
    steps: [
      [
        "Bring your existing build",
        "Atlasforge includes the Path of Building Community engine for Path of Exile 2. You can install Atlasforge on 64-bit Windows without a separate PoB installation. Choose Open build and select your save, paste a code or import a link.",
      ],
      [
        "Try an upgrade safely",
        "Atlasforge saves edits separately from the original PoB file. Duplicate your current variant, paste an item from the game and compare the stats. Check that the selected skill, buffs and enemy settings match when comparing with PoB.",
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
      "Connect an MCP-compatible AI assistant to Atlasforge on Windows and ask about your saved Path of Exile 2 build using Path of Building calculations.",
    image: "/home.webp",
    alt: "A saved Worldcutter build with the gear and skill stats you can ask about",
    steps: [
      [
        "Connect your assistant",
        "Atlasforge includes a local Model Context Protocol (MCP) server. Save your character, open AI assistants in Atlasforge and follow the connection instructions for your MCP client. Use a client you trust with your build data.",
      ],
      [
        "Confirm the starting build",
        "Ask “Which saved build and variant are you looking at? Show my main skill, average hit and cold resistance.” Compare the response with Home before asking for changes.",
      ],
      [
        "Ask for a measured comparison",
        "Try “How can I raise cold resistance without losing Worldcutter damage? Compare the current and proposed stats using Atlasforge.” Check the calculated values and item changes in the app before approving a save.",
      ],
    ],
  },
  {
    path: "/poe2-support-gem-optimizer/",
    title: "PoE2 support gem optimizer",
    description:
      "Rank support gem combinations for your PoE2 skill. Lock essential gems, limit tiers and compare proposed swaps in Atlasforge.",
    image: "/optimize.webp",
    alt: "Ranked Worldcutter support gem combinations and their proposed changes",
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
] as const;

export type Guide = (typeof guides)[number];
