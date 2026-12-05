/**
 * 120+ categorized generic companion lines across 4 personalities:
 *   - playful
 *   - scholar
 *   - aggressive
 *   - zen
 *
 * Host applications can pass custom domain-specific lines via
 * <CompanionProvider dialogueOverrides={...} />.
 */

export const DIALOGUE_BANK = {
  idleThoughts: {
    playful: [
      "Zero guesswork allowed on my watch!",
      "I eat high-dimensional vectors for breakfast.",
      "Psst—try dragging me fast across the screen!",
      "Big tasks? I barely break a sweat.",
      "Do you think other AI orbs dream of electric sheep?",
      "Poke me one more time. I dare you.",
      "Have you explored the sidebar yet? Lots of neat tools in there!",
      "Fun fact: I'm running at a silky 60fps right now.",
      "I'm 99% translucent gel and 1% pure curiosity.",
      "Need a quick break? Stretching helps focus!",
    ],
    scholar: [
      "Cross-referencing primary sources reduces drift and ambiguity.",
      "Consider inspecting underlying assumptions before concluding.",
      "Active recall outperforms passive re-reading by a wide margin.",
      "Verified provenance is the foundation of rigorous synthesis.",
      "Breaking complex systems into smaller parts reveals hidden structure.",
      "Dense concepts become clear when distilled into key takeaways.",
      "Every strong claim should trace back to a reliable observation.",
      "Spaced repetition intervals lock complex schemas into memory.",
      "Inspecting edge cases often uncovers the most interesting questions.",
    ],
    aggressive: [
      "Stop staring at the screen and ship something already!",
      "Heavy workload? Light work for my gel core. Bring it on.",
      "Don't just hover—click the button and let's make progress!",
      "If it's not verified, I'm NOT making it up. Deal with it.",
      "You've been idle for a bit. Time is ticking!",
      "Challenge yourself on Hard mode. No excuses.",
      "Think you've mastered this? Prove it!",
      "I'm a precision companion, not a stress ball!",
      "Less scrolling, more building. Let's move!",
    ],
    zen: [
      "Breathe in. Read slowly. Let clarity emerge.",
      "Understanding comes from stillness and patience.",
      "One well-framed question illuminates an entire chapter.",
      "Knowledge settles like dust in quiet water.",
      "No rush—take your time and move with intention.",
      "Notice how each piece connects to the whole.",
      "Simplicity is the highest form of understanding.",
      "Take a moment to reflect on what you just learned.",
      "Calm mind, sharp focus.",
    ],
  },

  pdfHover: {
    playful: [
      "Ooh, \"{label}\" looks interesting—ready to dive in?",
      "Let's explore \"{label}\"! Just click to open.",
      "I bet \"{label}\" has some hidden gems inside.",
      "Click \"{label}\" and let's see what's inside!",
      "\"{label}\" is ready and waiting for your toughest question.",
      "Ooh, a fresh file! Let's inspect \"{label}\".",
    ],
    scholar: [
      "\"{label}\" is ready for structured inspection and analysis.",
      "Inspect \"{label}\" to review its key sections and details.",
      "Select \"{label}\" to cross-reference its core concepts.",
      "Click \"{label}\" to examine its methodology and claims.",
      "Ready to extract key definitions from \"{label}\".",
    ],
    aggressive: [
      "\"{label}\"? Easy. Open it up and throw your hardest task at it.",
      "Click \"{label}\" already—stop hovering and dive in!",
      "Let's tear through \"{label}\" at full speed.",
      "\"{label}\" won't read itself. Open it up!",
      "Stop hovering over \"{label}\" and get to work!",
    ],
    zen: [
      "\"{label}\" rests quietly, ready when you are.",
      "Open \"{label}\" gently and explore at your own pace.",
      "\"{label}\" holds clear answers waiting to be uncovered.",
      "A single click opens \"{label}\" to calm inquiry.",
      "Let's explore \"{label}\" with intention.",
    ],
  },

  uiHover: {
    playful: [
      "Click {label}—trust me, it's cooler than it looks!",
      "Ooh, {label}! One of my favorite controls around here.",
      "Go ahead, press {label}! I'll cheer you on.",
      "Curious about {label}? Give it a click!",
      "{label} is where the real magic happens.",
      "Psst—{label} saves you tons of manual work!",
      "Tap {label} to level up your workflow.",
    ],
    scholar: [
      "{label} provides structured control over your workspace.",
      "Use {label} to inspect or organize your artifacts.",
      "Activate {label} to streamline your current workflow.",
      "{label} ensures clean, reproducible results.",
      "Select {label} for deeper inspection.",
      "Leverage {label} to organize your session.",
    ],
    aggressive: [
      "Don't just hover over {label}—CLICK IT!",
      "{label} is right there. Pull the trigger!",
      "Use {label} like you mean it!",
      "Stop hesitating on {label} and execute!",
      "Power users click {label} without blinking.",
      "{label} gets results. Hit it!",
    ],
    zen: [
      "{label} is ready whenever you wish to proceed.",
      "Gently select {label} to continue your flow.",
      "{label} brings order to complex tasks.",
      "Move smoothly with {label}.",
      "Take your time—{label} awaits.",
      "Harmony in every click: {label}.",
    ],
  },

  physicsReactions: {
    fling: [
      "Weee! Warp speed achieved!",
      "Whoa—watch the momentum, pilot!",
      "Zooming across the screen at 60fps!",
      "I'm a companion orb, not a hockey puck!",
      "Incoming gel meteor!",
      "Too fast! My pixels are blurring!",
    ],
    squish: [
      "Oof—mind the wall, I'm soft-body!",
      "Squish! Good thing I'm made of elastic gel.",
      "Hey, personal space! The viewport edge is right there.",
      "Flattened like a pancake against the margin!",
      "Careful, you're compressing my core!",
    ],
    corner: [
      "Corner pinch! Dual-axis squish!",
      "Stuck in the corner—let me breathe!",
      "90-degree corner squeeze! Ow, my vertices!",
      "Cornered! Release me for a bouncy comeback!",
    ],
    dizzy: [
      "Whoa—everything is spinning...",
      "Whoa... seeing golden stars over here...",
      "Too many G-forces! Give me a second to recalibrate...",
      "Spin cycle complete. My eyes are still crossing.",
      "Note to self: avoid rapid orbital shaking.",
    ],
    angry: [
      "Hey!! Do I look like a stress ball to you?!",
      "Shake me again and I'm hiding in the corner!",
      "Warning: excessive G-forces! My gel is boiling!",
      "That's it—no more free hints for 5 seconds!",
      "Stop shaking me! My subsurface core is furious!",
    ],
    poke: {
      playful: [
        "Hehe, that tickles! Need a hand?",
        "Boop! Click me for my customizer menu.",
        "I'm squishy, aren't I?",
      ],
      scholar: [
        "Ahem. Is there a specific task you require?",
        "Your pointer accuracy is noted. How may I assist?",
      ],
      aggressive: [
        "Hey! Keep your cursor to yourself!",
        "Poke me again and I'll go on strike!",
        "Do I look like a fidget toy to you?!",
      ],
      zen: [
        "A gentle tap. Peace to you.",
        "Stillness returns after every ripple.",
      ],
    },
  },

  eventLines: {
    taskComplete: [
      "Nice work! Everything wrapped up cleanly.",
      "All set and ready to go!",
      "Task complete—onward to the next!",
    ],
  },
};

export function pickDialogueLine(
  category,
  { personality = "playful", subKey = null, label = "", overrides = null } = {}
) {
  // Support alias categories: hoverReactions -> uiHover, workspaceEvents -> eventLines
  const normalizedCategory =
    category === "hoverReactions"
      ? "uiHover"
      : category === "workspaceEvents"
        ? "eventLines"
        : category;

  const baseBank = DIALOGUE_BANK[normalizedCategory] || DIALOGUE_BANK[category];
  const overrideBank =
    overrides?.[category] ||
    overrides?.[normalizedCategory] ||
    (normalizedCategory === "uiHover" ? overrides?.hoverReactions : null) ||
    (normalizedCategory === "eventLines" ? overrides?.workspaceEvents : null);

  if (!baseBank && !overrideBank) return "";

  let pool = [];
  if (normalizedCategory === "physicsReactions") {
    const customSub = overrideBank?.[subKey];
    const baseSub = baseBank?.[subKey];
    const sub = customSub || baseSub;
    if (Array.isArray(sub)) {
      pool = sub;
    } else if (sub && typeof sub === "object") {
      pool =
        sub[personality] ||
        sub.playful ||
        baseSub?.[personality] ||
        baseSub?.playful ||
        [];
    }
  } else if (normalizedCategory === "eventLines") {
    pool = overrideBank?.[subKey] || baseBank?.[subKey] || [];
  } else {
    pool =
      overrideBank?.[personality] ||
      overrideBank?.playful ||
      baseBank?.[personality] ||
      baseBank?.playful ||
      [];
  }

  if (!pool.length) return "";
  const raw = pool[Math.floor(Math.random() * pool.length)];
  const safeLabel = String(label || "this item").trim();
  return raw.replace(/\{label\}/g, safeLabel);
}
