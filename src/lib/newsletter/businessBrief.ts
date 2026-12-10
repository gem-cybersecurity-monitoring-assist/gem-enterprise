export const BRIEF_ORIGIN = "https://www.gemcybersecurityassist.com";
export const BRIEF_PATH = "/intel/news/business-brief/issue-01";
export const BRIEF_SUBJECT = "GEM Business Brief: Three checks before access or money changes hands";
export const BRIEF_PREHEADER = "Review account access, verify new bank details, and check who is requesting a property deposit.";

export const BRIEF_STORIES = [
  {
    "slug": "access",
    "category": "Cybersecurity",
    "title": "Who still has access?",
    "summary": "Check which former staff, vendors, and shared accounts can still reach business tools.",
    "steps": [
      "List the accounts that can view applications, invoices, or customer records.",
      "Assign an owner to review access after staff departures and vendor handoffs.",
      "Remove access that is no longer needed and document who approved the change."
    ],
    "image": "/intel/business-brief/access.jpg",
    "alt": "Office staff working together at a computer",
    "credit": "fauxels",
    "source": "https://www.pexels.com/photo/people-working-3184650/"
  },
  {
    "slug": "payment",
    "category": "Finance & operations",
    "title": "Verify a new bank account before paying",
    "summary": "If payment instructions change, confirm them using a number you already trust.",
    "steps": [
      "Pause before updating payment details, even if the request looks familiar.",
      "Call the vendor on a number already on file; don’t use the number in the change request.",
      "Record who confirmed and approved the change before releasing payment."
    ],
    "image": "/intel/business-brief/payment.jpg",
    "alt": "Hands at a desk using a laptop and payment card",
    "credit": "REINER SCT",
    "source": "https://www.pexels.com/photo/a-person-holding-and-using-online-payment-10330116/"
  },
  {
    "slug": "property",
    "category": "Property risk",
    "title": "Before a deposit leaves your account",
    "summary": "Verify the property and the person requesting payment. Get the deposit terms in writing.",
    "steps": [
      "Confirm that the address and listing match through a source independent of the person asking for payment.",
      "Check who is authorized to receive the deposit and how you can reach them independently.",
      "Get the amount, refund terms, and payment method in writing before committing."
    ],
    "image": "/intel/business-brief/property.jpg",
    "alt": "Residential door handle with keys in the lock",
    "credit": "Alena Darmel",
    "source": "https://www.pexels.com/photo/keys-inserted-in-the-lock-of-a-door-7641991/"
  }
] as const;

export function briefStoryAnchor(slug: (typeof BRIEF_STORIES)[number]["slug"]) {
  return `story-${slug}`;
}

export function briefStoryUrl(slug: (typeof BRIEF_STORIES)[number]["slug"]) {
  return `${BRIEF_ORIGIN}${BRIEF_PATH}#${briefStoryAnchor(slug)}`;
}
