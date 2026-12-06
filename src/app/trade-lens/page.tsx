import type { Metadata } from "next";
import { TradeLens } from "./trade-lens";

export const metadata: Metadata = {
  title: "GEM Trade Lens | What would the follower actually earn?",
  description: "Explore how entry delays, fees and market declines can change the outcome of a copied trade. No sign-in or wallet required.",
  alternates: { canonical: "/trade-lens" },
  openGraph: {
    title: "GEM Trade Lens",
    description: "Same trade idea. Two different outcomes. Compare illustrative trader and follower results.",
    url: "/trade-lens",
    type: "website",
  },
};

export default function TradeLensPage() {
  return <TradeLens />;
}
