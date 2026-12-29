import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
beforeEach(() => vi.stubGlobal("React", React));
afterEach(() => vi.unstubAllGlobals());
import NewsletterSignupForm from "../app/newsletter/catalog/TopicSignupForm";
it("renders legacy form when feature is omitted", () => {
 const html=renderToStaticMarkup(React.createElement(NewsletterSignupForm, {}));
 expect(html).toContain("GEM Security Intelligence Updates");
 expect(html).not.toContain('name="newsletter-topic"');
});
it("renders only the two released, initially unchecked topics", () => {
 const html=renderToStaticMarkup(React.createElement(NewsletterSignupForm, {topicsEnabled:true,offeredTopics:["navigator","business-security"]}));
 const boxes=[...html.matchAll(/<input[^>]*name="newsletter-topic"[^>]*>/g)].map(x=>x[0]);
 expect(boxes.length).toBe(2);
 expect(boxes.every(x=>!x.includes("checked"))).toBeTruthy();
 expect(html).toContain("I agree to receive GEM Today emails only for the topics I selected.");
});

it("renders only a Catalog-specific unchecked consent when reached from an agency link", () => {
 const html=renderToStaticMarkup(React.createElement(NewsletterSignupForm, {topicsEnabled:true,catalogSource:"agency-referral"}));
 expect(html).toContain("I agree to receive Catalog Preflight emails from GEM");
 expect(html).not.toContain('name="newsletter-topic"');
 const boxes=[...html.matchAll(/<input[^>]*type="checkbox"[^>]*>/g)].map(x=>x[0]);
 expect(boxes).toHaveLength(1);
 expect(boxes[0]).not.toContain("checked");
});
