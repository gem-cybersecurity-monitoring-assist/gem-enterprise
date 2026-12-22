import { redirect } from "next/navigation";

// Scheduling conversations and viewings are arranged through the ATR contact
// intake, so this route sends visitors there instead of duplicating a form.
export default function ATRSchedulingPage() {
  redirect("/atr/contact");
}
