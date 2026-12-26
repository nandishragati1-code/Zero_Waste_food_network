import { DonorTrustRecord, NetworkMetrics, SurplusCategory, SurplusListing } from '../types/network';

export const HERO_IMAGE_URL = '/src/assets/images/hero_surplus_handoff_1798109616101.jpg';
export const COMMUNITY_KITCHEN_IMAGE_URL = '/src/assets/images/ngo_community_kitchen_1798109620215.jpg';

export const CATEGORY_IMAGES: Record<SurplusCategory, { url: string; alt: string }> = {
  bakery: {
    url: '/src/assets/images/listing_bakery_sourdough_1798109616310.jpg',
    alt: 'Artisan sourdough loaves and morning pastries packed in wooden bakery crates',
  },
  produce: {
    url: '/src/assets/images/listing_organic_produce_1798109616494.jpg',
    alt: 'Fresh organic tomatoes, leafy greens, and root vegetables in wooden market crates',
  },
  prepared: {
    url: '/src/assets/images/listing_prepared_meals_1798109616920.jpg',
    alt: 'Sealed catering trays of roasted vegetables and grain bowls in a commercial kitchen',
  },
};

export const INITIAL_METRICS: NetworkMetrics = {
  baseRescuedKg: 0,
  baseDonors: 0,
  baseNgos: 0,
  avgMatchMinutes: 0,
};

export const INITIAL_DONOR_TRUST: Record<string, DonorTrustRecord> = {};

export const INITIAL_LISTINGS: SurplusListing[] = [];

export const ALLERGEN_OPTIONS = [
  'Wheat / Gluten',
  'Dairy',
  'Eggs',
  'Tree Nuts',
  'Soy',
  'Sesame',
];

export const REPORT_REASONS = [
  'Empty location / no-show',
  'Spoiled or unsafe food',
  'Wrong quantity / misleading',
  'Fake or reused photo',
];

export const INFO_DOCS = {
  'donor-guidelines': {
    title: 'Donor Guidelines',
    subtitle: 'Simple standards for safe, predictable food handoffs',
    sections: [
      {
        heading: '01. Live verified photo required',
        body: 'Capture food directly with the live camera before posting. Each photo is stamped with time and GPS coordinates, checked for duplicates, and screened for food authenticity.',
      },
      {
        heading: '02. Keep food in safe temperature zones',
        body: 'Dry bakery goods may remain at ambient temperature. Produce and dairy must stay chilled at or below 4°C, and prepared meals should be held hot (65°C+) or rapidly chilled before pickup.',
      },
      {
        heading: '03. Set accurate loading-bay notes',
        body: 'Include parking instructions, door access details, and an on-site contact phone number so volunteer drivers can complete pickups in under five minutes.',
      },
      {
        heading: '04. PIN-verified handoff & impact logs',
        body: 'NGOs confirm each pickup using a 4-digit handoff PIN and log actual weight received. Verified completions raise your donor trust rating.',
      },
    ],
  },
  'ngo-verification': {
    title: 'NGO Partner Verification',
    subtitle: 'How community kitchens and shelters join the pickup network',
    sections: [
      {
        heading: '01. Eligible organizations',
        body: 'Registered 501(c)(3) nonprofits, mutual aid food pantries, family shelters, faith-based soup kitchens, and verified municipal meal programs qualify.',
      },
      {
        heading: '02. Documentation review',
        body: 'Share your charity registration number, primary distribution address, and estimated weekly meal volume. Most partner applications are reviewed within 48 hours.',
      },
      {
        heading: '03. Reliable pickup commitments',
        body: 'Once reserved, crates are held exclusively for your team during the posted window. If your vehicle is delayed, release the reservation early so another kitchen can claim it.',
      },
      {
        heading: '04. Report issues immediately',
        body: 'Use the one-tap Report button on any listing if food is missing, spoiled, or misrepresented. Repeated flags automatically pause the post for moderator review.',
      },
    ],
  },
  'food-safety': {
    title: 'Food Safety Standards',
    subtitle: 'Handoff protocols protecting donors, volunteers, and diners',
    sections: [
      {
        heading: '01. Good Samaritan protection',
        body: 'All network donations follow applicable Good Samaritan food donation principles, covering wholesome surplus donated in good faith to vetted nonprofit partners.',
      },
      {
        heading: '02. Four-point handoff checklist & PIN',
        body: 'Each digital pickup pass includes temperature verification, intact container seals, weight confirmation, and a 4-digit PIN handoff.',
      },
      {
        heading: '03. Allergen transparency',
        body: 'Donors declare common allergens directly on each listing so community cooks can plan safe menus for every guest.',
      },
      {
        heading: '04. Automatic post expiry',
        body: 'Unclaimed listings automatically expire once their pickup window closes so kitchens never dispatch for stale food.',
      },
    ],
  },
};
