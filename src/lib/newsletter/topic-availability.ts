import { parseGeneralNewsletterAvailability, type NewsletterTopic } from "./topics";

function isTopicSignupReady(): boolean {
  return process.env.GEM_TODAY_TOPIC_SIGNUP_ENABLED === "1" &&
    process.env.GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED === "1" &&
    Boolean(process.env.GEM_TODAY_CONFIRMATION_RESEND_API_KEY?.trim()) &&
    (process.env.NEWSLETTER_PRIVACY_SALT?.trim().length ?? 0) >= 32;
}

export function isCatalogNewsletterPageOpen(): boolean {
  return isTopicSignupReady() && process.env.GEM_CATALOG_NEWSLETTER_ENABLED === "1";
}

export function getOpenGeneralNewsletterTopics(): NewsletterTopic[] {
  if (process.env.GEM_TODAY_TOPIC_SIGNUP_ENABLED !== "1" ||
      process.env.GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED !== "1" ||
      process.env.GEM_CATALOG_NEWSLETTER_EXCLUSIVE === "1") return [];
  return parseGeneralNewsletterAvailability(process.env.GEM_TODAY_GENERAL_OPEN_TOPICS);
}

export function getVisibleGeneralNewsletterTopics(): NewsletterTopic[] {
  return isTopicSignupReady() ? getOpenGeneralNewsletterTopics() : [];
}
