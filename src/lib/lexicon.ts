// Word lists, decision checklists and sample requests used by the review engine.
// Everything here is plain data so it can be read, tested and extended without touching the engine.

export type ProjectType = "website" | "app" | "design" | "writing" | "video" | "other";

export const PROJECT_TYPES: { id: ProjectType; label: string }[] = [
  { id: "website", label: "Website" },
  { id: "app", label: "App or software" },
  { id: "design", label: "Design" },
  { id: "writing", label: "Writing" },
  { id: "video", label: "Video" },
  { id: "other", label: "Other" },
];

/** Things a client can ask for. The first matching term, longest first, becomes a Deliverable. */
export const DELIVERABLES: Record<Exclude<ProjectType, "other">, string[]> = {
  website: [
    "e-commerce website", "ecommerce website", "e-commerce site", "online store", "online shop", "web store",
    "portfolio website", "portfolio site", "business website", "landing page", "website redesign",
    "web site", "webpage", "website",
  ],
  app: [
    "mobile application", "mobile app", "android app", "ios app", "iphone app", "web application", "web app",
    "chatbot", "chat bot", "dashboard", "browser extension", "plugin", "saas", "game", "software", "application", "app",
  ],
  design: [
    "brand identity", "brand kit", "business card", "social media post", "social media graphic", "pitch deck",
    "presentation", "packaging", "infographic", "illustration", "brochure", "flyer", "poster", "banner",
    "thumbnail", "branding", "logo", "ui design", "ux design", "menu design",
  ],
  writing: [
    "blog post", "article", "copywriting", "ebook", "e-book", "whitepaper", "white paper", "newsletter",
    "press release", "case study", "product description", "essay",
  ],
  video: [
    "explainer video", "promo video", "promotional video", "youtube video", "short video", "motion graphics",
    "animation", "trailer", "video", "reel",
  ],
};

/** Features the client may name. `re` is a regex fragment; `settles` lists decisions the feature answers. */
export const FEATURES: { re: string; name: string; settles?: string[] }[] = [
  { re: "contact\\s+form", name: "Contact form" },
  { re: "(?:user|customer|member|client)\\s+accounts?|log[- ]?in|sign[- ]?in|sign[- ]?up|user\\s+registration|registration", name: "User accounts and login", settles: ["accounts"] },
  { re: "online\\s+payments?|pay(?:ing)?\\s+online|payment\\s+gateway|payments?|checkout|shopping\\s+cart|add[- ]to[- ]cart|cart", name: "Online payments or checkout" },
  { re: "search(?:\\s+(?:bar|box|function(?:ality)?))?", name: "Search" },
  { re: "filters?|filtering", name: "Filters" },
  { re: "(?:online\\s+)?(?:bookings?|appointments?|reservations?|scheduling)(?:\\s+system)?", name: "Booking or appointments" },
  { re: "online\\s+ordering|order(?:ing)?\\s+system|order\\s+tracking", name: "Online ordering" },
  { re: "newsletter(?:\\s+sign[- ]?up)?|email\\s+subscriptions?|subscriptions?", name: "Newsletter or subscriptions" },
  { re: "blog", name: "Blog" },
  { re: "(?:photo\\s+|image\\s+)?gallery", name: "Gallery" },
  { re: "testimonials?", name: "Testimonials" },
  { re: "(?:customer\\s+)?(?:reviews?|ratings?)", name: "Reviews or ratings" },
  { re: "faqs?|faq\\s+section", name: "FAQ" },
  { re: "live\\s+chat|chat\\s+(?:feature|support|widget)|messaging", name: "Chat or messaging" },
  { re: "admin\\s+(?:panel|dashboard|area|login)|cms|content\\s+management(?:\\s+system)?", name: "Admin area or CMS" },
  { re: "(?:google\\s+)?maps?|location\\s+map", name: "Map" },
  { re: "whatsapp\\s+(?:button|chat|integration)", name: "WhatsApp button" },
  { re: "social\\s+(?:media\\s+)?(?:links?|icons?|sharing|integration)", name: "Social media links" },
  { re: "multi[- ]?language|multilingual|language\\s+switcher", name: "Multiple languages" },
  { re: "dark\\s+mode", name: "Dark mode" },
  { re: "(?:push\\s+|email\\s+)?notifications?", name: "Notifications" },
  { re: "analytics", name: "Analytics" },
  { re: "seo", name: "Search engine optimisation (SEO)" },
  { re: "product\\s+(?:catalog(?:ue)?|listings?)", name: "Product catalogue" },
  { re: "user\\s+profiles?", name: "User profiles" },
  { re: "comment\\s+(?:section|system)|comments", name: "Comments" },
  { re: "file\\s+uploads?|upload\\s+(?:files?|photos?|images?)", name: "File upload" },
  { re: "(?:pdf|csv|excel)\\s+(?:export|download)|export\\s+(?:to\\s+)?(?:pdf|csv|excel)", name: "Export" },
  { re: "invoic(?:e|es|ing)", name: "Invoicing" },
  { re: "coupons?|discount\\s+codes?", name: "Coupons or discount codes" },
  { re: "wishlist", name: "Wishlist" },
  { re: "inventory(?:\\s+management)?", name: "Inventory management" },
  { re: "calendar", name: "Calendar" },
  { re: "mobile[- ]friendly|responsive(?:\\s+(?:design|layout))?|works?\\s+on\\s+(?:mobile|phones?)", name: "Mobile-friendly layout" },
];

/** Platforms the app should run on (answers "which platforms?"). */
export const APP_PLATFORMS = [
  "android", "ios", "iphone", "ipad", "windows", "macos", "linux", "desktop", "cross[- ]platform",
  "web\\s+version", "progressive\\s+web\\s+app", "pwa",
];

/** Named tools, platforms and technologies. */
export const TOOLS = [
  "wordpress", "woocommerce", "shopify", "wix", "squarespace", "webflow", "react\\s+native", "react", "next\\.?js",
  "vue", "angular", "node\\.?js", "django", "flask", "laravel", "php", "python", "java", "javascript", "typescript",
  "kotlin", "swift", "flutter", "firebase", "mongodb", "mysql", "postgres(?:ql)?", "figma", "canva", "photoshop",
  "illustrator", "premiere", "after\\s+effects", "aws", "azure", "razorpay", "stripe", "paypal", "paytm", "upi",
  "google\\s+sheets", "notion", "airtable", "zapier", "mailchimp",
];

export const LANGUAGES = [
  "hindi", "english", "gujarati", "marathi", "tamil", "telugu", "bengali", "spanish", "french", "german",
  "arabic", "urdu", "punjabi", "kannada", "malayalam",
];

/** Vague wording. Each group maps to the decision it leaves open and to a specific question. */
export interface VagueGroup {
  words: string[]; // regex fragments
  key: string; // decision key the wording leaves open
  priority: 1 | 2 | 3;
  reason: string; // {term} is replaced by the matched word
  question: string; // {term} is replaced by the matched word(s)
}

export const VAGUE: VagueGroup[] = [
  {
    key: "design", priority: 2,
    words: [
      "modern", "contemporary", "trendy", "sleek", "clean", "minimali(?:st|stic)", "minimal", "stylish", "elegant",
      "attractive", "beautiful", "nice", "good[- ]looking", "eye[- ]catching", "fancy", "cool", "creative", "unique",
      "premium", "professional", "polished", "awesome", "amazing", "great", "best",
    ],
    reason: "“{term}” is a matter of taste and means different things to different people.",
    question: "What look and feel do you want? You wrote {term}. Please share two or three examples you like, and any you dislike.",
  },
  {
    key: "scope", priority: 2,
    words: ["simple", "simply", "basic", "standard", "normal", "regular", "typical", "usual"],
    reason: "“{term}” does not say what is included and what is left out.",
    question: "You wrote {term}. What exactly should be included, and what should be left out?",
  },
  {
    key: "usability", priority: 3,
    words: ["easily", "easy", "user[- ]friendly", "intuitive", "convenient", "smooth", "seamless", "straightforward"],
    reason: "“{term}” is not measurable on its own.",
    question: "You wrote {term}. Who will use it, and what must they be able to do quickly?",
  },
  {
    key: "deadline", priority: 1,
    words: [
      "as\\s+soon\\s+as\\s+possible", "asap", "urgently", "urgent", "quickly", "quick\\s+turnaround", "fast\\s+turnaround",
      "tight\\s+deadline", "short\\s+deadline", "short\\s+notice", "in\\s+no\\s+time", "right\\s+away", "immediately",
      "shortly", "soon", "rush", "quick", "fast",
    ],
    reason: "“{term}” gives no date, so the deadline cannot be planned.",
    question: "By what exact date must this be finished? You wrote {term}.",
  },
  {
    key: "budget", priority: 2,
    words: [
      "budget[- ]friendly", "low[- ]cost", "low\\s+budget", "tight\\s+budget", "flexible\\s+budget", "not\\s+too\\s+expensive",
      "competitive\\s+price", "best\\s+price", "inexpensive", "economical", "affordable", "reasonable", "negotiable", "cheap",
    ],
    reason: "“{term}” gives no amount to plan against.",
    question: "What is your budget, as a number or a range? You wrote {term}.",
  },
  {
    key: "quality", priority: 2,
    words: [
      "state[- ]of[- ]the[- ]art", "cutting[- ]edge", "high[- ]quality", "high[- ]performance", "future[- ]proof", "world[- ]class",
      "top[- ]notch", "scalable", "robust", "secure", "reliable", "flexible", "customi[sz]able", "powerful", "advanced", "smart",
      "optimi[sz]ed", "efficient", "innovative",
    ],
    reason: "“{term}” is a quality goal with no way to check it.",
    question: "What do you mean by {term}? For example, how many users, how fast, or what level of security do you expect?",
  },
  {
    key: "scope", priority: 2,
    words: [
      "a\\s+few", "a\\s+handful\\s+of", "a\\s+lot\\s+of", "lots\\s+of", "several", "numerous", "multiple", "various", "many",
      "some", "and\\s+so\\s+on", "and\\s+more", "or\\s+something", "as\\s+needed", "as\\s+required", "whatever", "everything", "etc",
    ],
    reason: "“{term}” does not give an exact number or list.",
    question: "You wrote {term}. Please give exact numbers or a list.",
  },
  {
    key: "reference", priority: 2,
    words: [
      "(?:similar\\s+to|just\\s+like|something\\s+like|exactly\\s+like|like)\\s+(?:uber|airbnb|amazon|facebook|instagram|netflix|zomato|swiggy|flipkart|whatsapp|youtube|tiktok|shopify|olx|linkedin|twitter|pinterest|spotify|google|apple|paytm|myntra|bookmyshow)",
    ],
    reason: "“{term}” points to a big product without saying which parts to copy.",
    question: "You wrote {term}. Which parts should be similar: the features, the look, or both?",
  },
];

/** Verb after “simple/easy to …” decides which decision the wording leaves open. */
export const TO_VERB_KEYS: { verbs: RegExp; key: string; priority: 1 | 2 | 3; question: string }[] = [
  {
    verbs: /^(update|edit|manage|maintain|change|modify|add|customi[sz]e)$/i, key: "maintenance", priority: 3,
    question: "You wrote {term}. Who will update the content after launch, how often, and what kind of changes (text, images, products)?",
  },
  {
    verbs: /^(use|navigate|learn|understand|read|operate|follow|find|order|book)$/i, key: "usability", priority: 3,
    question: "You wrote {term}. Who will use it, and what must they be able to do quickly?",
  },
];

export interface Decision {
  key: string;
  title: string; // used in the brief: “Deadline: To be confirmed”
  priority: 1 | 2 | 3; // 1 blocks the start, 2 affects cost or time, 3 is good to settle
  question: string;
  why: string;
  section: string;
  types: ProjectType[];
}

const ALL: ProjectType[] = ["website", "app", "design", "writing", "video", "other"];

export const SECTIONS = [
  "Deliverables",
  "Pages",
  "Features",
  "Constraints and technical details",
  "Look and feel",
  "Dates and deadline",
  "Budget",
  "Responsibilities and materials",
  "Acceptance and changes",
] as const;
export type Section = (typeof SECTIONS)[number];

/** Decisions that usually matter. The gap analyser compares the request against this list. */
export const DECISIONS: Decision[] = [
  { key: "deliverable", title: "What is to be delivered", priority: 1, types: ALL, section: "Deliverables",
    question: "What exactly should be delivered (for example a website, an app or a logo)?",
    why: "The request does not name a deliverable." },
  { key: "pagelist", title: "Complete list of pages", priority: 1, types: ["website"], section: "Pages",
    question: "Which pages do you need, and roughly how many?",
    why: "Without the page list the size of the work cannot be estimated." },
  { key: "featurelist", title: "Complete list of must-have features", priority: 1, types: ["app"], section: "Features",
    question: "Which features are must-have for the first version, and which can wait?",
    why: "A short feature list keeps the first version achievable." },
  { key: "appplatform", title: "Target platforms", priority: 1, types: ["app"], section: "Constraints and technical details",
    question: "Which platforms should it run on (Android, iPhone, web)?",
    why: "Each platform is a separate piece of work." },
  { key: "accounts", title: "User accounts and login", priority: 2, types: ["app"], section: "Features",
    question: "Do users need to sign up or log in?",
    why: "Accounts add security, data storage and support work." },
  { key: "content", title: "Who provides the text content", priority: 1, types: ["website", "app"], section: "Responsibilities and materials",
    question: "Who will write the text for the pages, and will it be ready before work starts?",
    why: "Waiting for content is the most common cause of delay." },
  { key: "media", title: "Who provides photos, logo and other materials", priority: 2, types: ["website", "app", "design"], section: "Responsibilities and materials",
    question: "Who will provide the photos, logo and other materials?",
    why: "The builder needs to know what will be supplied and what must be created." },
  { key: "materials", title: "Who provides the script, footage, voice-over and music", priority: 1, types: ["video"], section: "Responsibilities and materials",
    question: "Who will provide the script, footage, voice-over and music?",
    why: "These decide how much of the work is editing and how much is production." },
  { key: "design", title: "Look and feel (logo, colours, examples)", priority: 2, types: ["website", "app", "design"], section: "Look and feel",
    question: "Do you have a logo, brand colours or examples of designs you like and dislike?",
    why: "Design input prevents several rounds of redesign." },
  { key: "hosting", title: "Domain and hosting", priority: 2, types: ["website"], section: "Responsibilities and materials",
    question: "Do you already have a domain name and hosting, or should those be arranged as well?",
    why: "Domain and hosting affect cost and the launch plan." },
  { key: "maintenance", title: "Who updates it after launch", priority: 3, types: ["website", "app"], section: "Responsibilities and materials",
    question: "Who will update the content after launch, and how often?",
    why: "This decides whether an admin area or training is needed." },
  { key: "platform", title: "Preferred platform or technology", priority: 3, types: ["website", "app"], section: "Constraints and technical details",
    question: "Do you need a specific platform or technology (for example WordPress or Shopify)?",
    why: "A fixed platform limits the options and can change the price." },
  { key: "formats", title: "File formats and sizes", priority: 1, types: ["design"], section: "Constraints and technical details",
    question: "Which file formats and sizes do you need, and where will it be used (print, web, social media)?",
    why: "Formats and sizes change how the work is produced." },
  { key: "concepts", title: "Number of initial concepts", priority: 2, types: ["design"], section: "Acceptance and changes",
    question: "How many initial concepts or options do you expect?",
    why: "The number of concepts is a large part of the effort." },
  { key: "length", title: "Length", priority: 1, types: ["writing", "video"], section: "Constraints and technical details",
    question: "How long should it be (for example words, pages or minutes)?",
    why: "Length is the main driver of effort." },
  { key: "tone", title: "Audience and tone", priority: 2, types: ["writing"], section: "Constraints and technical details",
    question: "Who is it for, and what tone should it have?",
    why: "Audience and tone decide the whole style." },
  { key: "vplatform", title: "Where it will be published and in what format", priority: 2, types: ["video"], section: "Constraints and technical details",
    question: "Where will it be published (YouTube, Instagram, TV) and in what format?",
    why: "Platform decides the shape, length and resolution." },
  { key: "deadline", title: "Deadline", priority: 1, types: ALL, section: "Dates and deadline",
    question: "By what date must it be finished?",
    why: "A date is needed to plan the work and to judge whether it is possible." },
  { key: "budget", title: "Budget", priority: 2, types: ALL, section: "Budget",
    question: "What is the budget, as a number or a range?",
    why: "The budget decides what can be built." },
  { key: "revisions", title: "Number of revisions", priority: 2, types: ALL, section: "Acceptance and changes",
    question: "How many rounds of changes are included?",
    why: "Unlimited changes are a common cause of disputes." },
  { key: "done", title: "Definition of done", priority: 1, types: ALL, section: "Acceptance and changes",
    question: "How will we agree that the work is finished: who approves it, and against what?",
    why: "Without a definition of done, the work can never be finished." },
];

export interface Sample { id: string; title: string; text: string }

export const SAMPLES: Sample[] = [
  { id: "vague", title: "One-line request", text: "Build a modern website quickly" },
  {
    id: "bakery", title: "Bakery website",
    text: "I need a modern website for my bakery, ASAP. It should have a menu page and a contact form, and be simple to update. I'll send the photos.",
  },
  {
    id: "store", title: "Online store",
    text: "We need an online store for our handmade candles. 5 pages: home, shop, about, contact and FAQ. Customers should be able to pay online with Razorpay. We will provide product photos and descriptions. Launch by 20 January 2027. Budget is ₹40,000. Two rounds of revisions included.",
  },
  {
    id: "app", title: "Gym app",
    text: "I want a mobile app for my gym where members can book classes and see the timetable. Maybe add payments later if budget allows. It must work on Android and iPhone. Needs to look sleek.",
  },
];
